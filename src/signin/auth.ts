// Sign-in with Google, Apple and Facebook.
//
// Credentials come from environment variables — see .env.example and
// docs/oauth-setup.md. A provider with no credential is reported as
// unconfigured rather than offered and then failing.
//
// Scope note: nothing here authenticates anyone to a server — it personalises
// this device with a name, email and picture. Do not treat a signed-in user as
// having proven anything. **The one token kept is Google's for the calendar and
// the contacts**, asked for at sign-in so suggested answers can use them: a
// refresh token kept on
// this device, renewed through `/api/google-token` — see `listen/calendar.ts`.
// Every other token is discarded once the profile is read.

import { writeKey } from '../core/store'
import { CALENDAR_SCOPE, CONTACTS_SCOPE, grantsGoogle, googleTokens, type GoogleTokens } from '../listen/calendar'

export interface OAuthUser {
  name: string
  email: string
  avatar?: string
  provider: 'google' | 'apple' | 'facebook'
  sub: string // provider-scoped user ID
}

export type Provider = OAuthUser['provider']

/** Raised when the person closes the popup or declines. Not an error to report loudly. */
export class SignInCancelled extends Error {
  constructor(provider: Provider) {
    super(`${provider} sign-in was cancelled`)
    this.name = 'SignInCancelled'
  }
}

const CLIENT_IDS: Record<Provider, string | undefined> = {
  google: import.meta.env.VITE_GOOGLE_CLIENT_ID,
  apple: import.meta.env.VITE_APPLE_CLIENT_ID,
  facebook: import.meta.env.VITE_FACEBOOK_APP_ID,
}

export function isConfigured(provider: Provider): boolean {
  return Boolean(CLIENT_IDS[provider]?.trim())
}

export function configuredProviders(): Provider[] {
  return (Object.keys(CLIENT_IDS) as Provider[]).filter(isConfigured)
}

function clientId(provider: Provider): string {
  const id = CLIENT_IDS[provider]?.trim()
  if (!id) {
    throw new Error(
      `${provider} sign-in is not configured. Set the matching VITE_… variable — see docs/oauth-setup.md.`,
    )
  }
  return id
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function decodeJwt(token: string): Record<string, string> {
  try {
    let payload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    payload += '='.repeat((4 - (payload.length % 4)) % 4)
    // atob yields bytes, not characters — decode as UTF-8 so non-ASCII names
    // ("José", "О́льга") survive instead of arriving as mojibake.
    const bytes = Uint8Array.from(atob(payload), c => c.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    throw new Error('Invalid JWT')
  }
}

// One promise per script. The previous version resolved as soon as a tag with
// the right id existed, so a second sign-in attempt during the first load
// continued with the SDK still undefined.
const scripts = new Map<string, Promise<void>>()

function loadScript(src: string, id: string): Promise<void> {
  const pending = scripts.get(id)
  if (pending) return pending

  const promise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(id) as HTMLScriptElement | null
    if (existing) {
      // Added outside this module; wait for it rather than assuming it is ready.
      existing.addEventListener('load', () => resolve())
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)))
      return
    }
    const s = document.createElement('script')
    s.id = id
    s.src = src
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => {
      scripts.delete(id) // allow a retry after a network failure
      reject(new Error(`Failed to load ${src}`))
    }
    document.head.appendChild(s)
  })

  scripts.set(id, promise)
  return promise
}

// ── Google ────────────────────────────────────────────────────────────────────
// **A redirect to Google and back, rather than a popup.** Google is asked at
// sign-in for the calendar's events and for reading their contacts, as well as
// who somebody is, so suggested answers can look up their plans and the people
// in them, and carry an appointment — see `listen/calendar.ts`. Keeping
// that access past the hour a page is given needs a refresh token, and Google
// issues one only through this flow (`access_type=offline`), with the consent
// screen each time (`prompt=consent`), so every device that signs in is given
// its own. A popup could not ask for either. And a redirect is a page changing
// rather than a window opening, which no browser blocks however it was started.
//
// The code Google sends back is exchanged by `/api/google-token`, which holds
// the app's secret; the person's own name, email and picture are then read with
// the access token, as before. Google's screen lets somebody untick the
// calendar or the contacts, and what is left is kept as what was granted.

/** Where Google sends somebody back — registered with the client as a redirect URI. */
export const GOOGLE_RETURN = '/auth/google'
const GOOGLE_AUTH = 'https://accounts.google.com/o/oauth2/v2/auth'
/** The round trip's own check, kept in this tab only and only for the trip. */
const GOOGLE_STATE = 'peri_google_state'

const returnAddress = () => `${window.location.origin}${GOOGLE_RETURN}`

export async function signInWithGoogle(): Promise<OAuthUser> {
  window.location.assign(googleAuthAddress())
  // The page is leaving for Google; what comes back is `finishGoogleSignIn`.
  return new Promise(() => {})
}

/**
 * Where signing in with Google goes: Google's own screen, asking for who
 * somebody is, for their calendar's events and for reading their contacts, with a fresh check
 * for the round trip kept in this tab.
 */
export function googleAuthAddress(): string {
  const id = clientId('google')
  const state = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('')
  try {
    sessionStorage.setItem(GOOGLE_STATE, state)
  } catch {
    // A tab that keeps nothing cannot check the trip, and is told so on return.
  }
  const params = new URLSearchParams({
    client_id: id,
    redirect_uri: returnAddress(),
    response_type: 'code',
    scope: `openid email profile ${CALENDAR_SCOPE} ${CONTACTS_SCOPE}`,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    state,
  })
  return `${GOOGLE_AUTH}?${params}`
}

/** Whether this page is Google sending somebody back from signing in. */
export const isGoogleReturn = () => window.location.pathname === GOOGLE_RETURN

export interface GoogleSignIn {
  user: OAuthUser
  /** Access to the calendar or the contacts, where Google was told yes to either. */
  calendar: { refreshToken: string; tokens: GoogleTokens } | null
}

const COULD_NOT_FINISH = 'Google sign-in could not be finished. Try again.'

let finishing: { code: string; done: Promise<GoogleSignIn> } | null = null

/**
 * The second half of signing in with Google, on the page Google sent somebody
 * back to. **Once for each code**, however many times it is asked — React runs
 * an effect twice in development, and the code is good for one exchange. The
 * address it came on is put back to the app's own before anything else happens,
 * so asking again finds no code and is given the first answer, and a reload
 * cannot try it again.
 */
export function finishGoogleSignIn(): Promise<GoogleSignIn> {
  const code = new URL(window.location.href).searchParams.get('code') ?? ''
  if (!finishing || (code && code !== finishing.code)) finishing = { code, done: finish() }
  return finishing.done
}

async function finish(): Promise<GoogleSignIn> {
  const params = new URL(window.location.href).searchParams
  let expected: string | null
  try {
    expected = sessionStorage.getItem(GOOGLE_STATE)
    sessionStorage.removeItem(GOOGLE_STATE)
  } catch {
    expected = null
  }
  window.history.replaceState(null, '', '/')

  // Declining on Google's screen is a decision, not a failure.
  if (params.get('error')) throw new SignInCancelled('google')
  const code = params.get('code')
  if (!code || !expected || params.get('state') !== expected) throw new Error(COULD_NOT_FINISH)

  const exchanged = await googleTokens({ code, redirect_uri: returnAddress() })
  if (!exchanged.ok)
    throw new Error(
      exchanged.error === 'missing' || exchanged.error === 'not-configured'
        ? 'Google sign-in is not set up on this server yet.'
        : COULD_NOT_FINISH,
    )
  const { tokens } = exchanged

  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  })
  if (!res.ok) throw new Error('Could not read your Google profile')
  const claims = (await res.json()) as Record<string, string>

  return {
    user: {
      provider: 'google',
      sub: claims.sub,
      name: claims.name || claims.email || 'Google user',
      email: claims.email ?? '',
      avatar: claims.picture,
    },
    calendar:
      tokens.refresh_token && grantsGoogle(tokens.scope) ? { refreshToken: tokens.refresh_token, tokens } : null,
  }
}

// ── Apple ─────────────────────────────────────────────────────────────────────
// Popup mode. Needs a Services ID whose Return URL is exactly this origin.

declare global {
  interface Window {
    AppleID?: {
      auth: {
        init(config: { clientId: string; scope: string; redirectURI: string; usePopup: boolean }): void
        signIn(): Promise<{
          authorization: { id_token: string; code: string }
          user?: { name?: { firstName?: string; lastName?: string }; email?: string }
        }>
      }
    }
  }
}

const APPLE_NAME_KEY = 'apple_user_name'

export async function signInWithApple(): Promise<OAuthUser> {
  const id = clientId('apple')
  await loadScript(
    'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js',
    'apple-auth',
  )
  if (!window.AppleID) throw new Error('Apple sign-in failed to load')

  window.AppleID.auth.init({
    clientId: id,
    scope: 'name email',
    redirectURI: window.location.origin,
    usePopup: true,
  })

  let response
  try {
    response = await window.AppleID.auth.signIn()
  } catch (err) {
    const code = (err as { error?: string })?.error
    if (code === 'popup_closed_by_user' || code === 'user_cancelled_authorize') {
      throw new SignInCancelled('apple')
    }
    throw new Error('Apple sign-in failed. Check that this site is listed as a Return URL.', { cause: err })
  }

  const claims = decodeJwt(response.authorization.id_token)

  // Apple sends the name only on the very first authorisation, so keep it —
  // against the account it belongs to. Kept under one name for everybody, it
  // was the name the next Apple account on this device was greeted by. That one
  // could be anybody's, so it goes rather than being handed to whoever is next.
  const first = response.user?.name?.firstName ?? ''
  const last = response.user?.name?.lastName ?? ''
  const fresh = `${first} ${last}`.trim()
  const nameKey = `${APPLE_NAME_KEY}:${claims.sub}`
  localStorage.removeItem(APPLE_NAME_KEY)
  if (fresh) writeKey(nameKey, fresh)
  const name = fresh || localStorage.getItem(nameKey) || claims.email || 'Apple user'

  return {
    provider: 'apple',
    sub: claims.sub,
    name,
    email: response.user?.email ?? claims.email ?? '',
  }
}

// ── Facebook ──────────────────────────────────────────────────────────────────

interface FacebookAuth {
  accessToken: string
}

declare global {
  interface Window {
    FB?: {
      init(config: { appId: string; version: string; cookie: boolean; xfbml: boolean }): void
      login(cb: (r: { status?: string; authResponse?: FacebookAuth }) => void, opts: { scope: string }): void
      api(path: string, params: object, cb: (data: Record<string, string> | { error: unknown }) => void): void
    }
    fbAsyncInit?: () => void
  }
}

const FACEBOOK_VERSION = 'v21.0'

async function loadFacebookSdk(appId: string): Promise<NonNullable<Window['FB']>> {
  // If the SDK is already up, do not wait on fbAsyncInit — it fires once per
  // page load, so waiting on it a second time hangs forever.
  if (window.FB) return window.FB

  const ready = new Promise<void>(resolve => {
    window.fbAsyncInit = () => {
      window.FB!.init({ appId, version: FACEBOOK_VERSION, cookie: true, xfbml: false })
      resolve()
    }
  })

  await loadScript('https://connect.facebook.net/en_US/sdk.js', 'fb-sdk')
  await ready
  if (!window.FB) throw new Error('Facebook sign-in failed to load')
  return window.FB
}

export async function signInWithFacebook(): Promise<OAuthUser> {
  const appId = clientId('facebook')
  const FB = await loadFacebookSdk(appId)

  const auth = await new Promise<FacebookAuth>((resolve, reject) => {
    FB.login(
      response => {
        if (response.authResponse) resolve(response.authResponse)
        else reject(new SignInCancelled('facebook'))
      },
      { scope: 'public_profile,email' },
    )
  })

  const me = await new Promise<Record<string, string>>((resolve, reject) => {
    FB.api('/me', { fields: 'id,name,email,picture.type(large)', access_token: auth.accessToken }, data => {
      if (data && 'error' in data) reject(new Error('Could not read your Facebook profile'))
      else resolve(data as Record<string, string>)
    })
  })

  return {
    provider: 'facebook',
    sub: me.id,
    name: me.name || 'Facebook user',
    // Facebook only returns an email if the account has a confirmed one and the
    // person granted the permission; both are commonly missing.
    email: me.email ?? '',
    avatar: (me as unknown as { picture?: { data?: { url?: string } } }).picture?.data?.url,
  }
}

export const SIGN_IN: Record<Provider, () => Promise<OAuthUser>> = {
  google: signInWithGoogle,
  apple: signInWithApple,
  facebook: signInWithFacebook,
}
