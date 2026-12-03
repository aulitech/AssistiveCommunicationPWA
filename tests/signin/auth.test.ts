import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// The module reads import.meta.env at import time, so each configuration needs
// a fresh import with the environment already stubbed.
async function loadAuth(env: Record<string, string | undefined>) {
  vi.resetModules()
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value as string)
  return import('../../src/signin/auth')
}

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  vi.unstubAllEnvs()
  document.querySelectorAll('script').forEach(s => s.remove())
})

describe('configuration', () => {
  it('reports nothing configured when no variables are set', async () => {
    const auth = await loadAuth({
      VITE_GOOGLE_CLIENT_ID: '',
      VITE_APPLE_CLIENT_ID: '',
      VITE_FACEBOOK_APP_ID: '',
    })
    expect(auth.configuredProviders()).toEqual([])
    expect(auth.isConfigured('google')).toBe(false)
  })

  it('reports only the providers that have a credential', async () => {
    const auth = await loadAuth({
      VITE_GOOGLE_CLIENT_ID: 'abc.apps.googleusercontent.com',
      VITE_APPLE_CLIENT_ID: '',
      VITE_FACEBOOK_APP_ID: '123456',
    })
    expect(auth.configuredProviders()).toEqual(['google', 'facebook'])
  })

  it('treats a whitespace-only value as unset', async () => {
    const auth = await loadAuth({ VITE_GOOGLE_CLIENT_ID: '   ' })
    expect(auth.isConfigured('google')).toBe(false)
  })

  it('explains itself when an unconfigured provider is used anyway', async () => {
    const auth = await loadAuth({ VITE_GOOGLE_CLIENT_ID: '' })
    await expect(auth.signInWithGoogle()).rejects.toThrow(/not configured/i)
  })
})

describe('SignInCancelled', () => {
  it('is distinguishable from a real failure', async () => {
    const auth = await loadAuth({})
    const cancelled = new auth.SignInCancelled('google')
    expect(cancelled).toBeInstanceOf(Error)
    expect(cancelled.name).toBe('SignInCancelled')
  })
})

// jsdom does not run scripts, so resolve the loader by firing load ourselves.
const autoLoadScripts = () => {
  const observer = new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node instanceof HTMLScriptElement) node.dispatchEvent(new Event('load'))
      }
    }
  })
  observer.observe(document.head, { childList: true })
  return () => observer.disconnect()
}

/**
 * **Google by a redirect and back**, asking for read-only access to the
 * calendar beside who somebody is — the only flow Google gives a refresh token
 * on (`access_type=offline`), with its consent screen every time
 * (`prompt=consent`) so each device that signs in is given one of its own.
 */
describe('Google', () => {
  const CALENDAR = 'https://www.googleapis.com/auth/calendar.events'
  const CONTACTS = 'https://www.googleapis.com/auth/contacts.readonly'

  /** Google sending somebody back, as the page would open on it. */
  const backFromGoogle = (query: string) => window.history.pushState(null, '', `/auth/google?${query}`)

  /** The function and Google's profile, answering as they would. */
  const services = (
    tokens: Record<string, unknown>,
    profile = { sub: '42', name: 'Ada Lovelace', email: 'ada@example.com', picture: 'p.png' },
  ) =>
    vi.fn(async (url: string) =>
      url === '/api/google-token'
        ? new Response(JSON.stringify(tokens), { status: 200, headers: { 'content-type': 'application/json' } })
        : new Response(JSON.stringify(profile), { status: 200, headers: { 'content-type': 'application/json' } }),
    )

  afterEach(() => {
    window.history.replaceState(null, '', '/')
    sessionStorage.clear()
  })

  it('goes to Google asking for the calendar and the contacts, offline and with its consent screen', async () => {
    const auth = await loadAuth({ VITE_GOOGLE_CLIENT_ID: 'abc' })
    const address = new URL(auth.googleAuthAddress())
    expect(address.origin + address.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth')
    const params = address.searchParams
    expect(params.get('client_id')).toBe('abc')
    expect(params.get('response_type')).toBe('code')
    expect(params.get('redirect_uri')).toBe(`${window.location.origin}/auth/google`)
    expect(params.get('scope')!.split(' ')).toEqual(['openid', 'email', 'profile', CALENDAR, CONTACTS])
    expect(params.get('access_type')).toBe('offline')
    expect(params.get('prompt')).toBe('consent')
    // The round trip's own check, kept in this tab for when it comes back.
    expect(params.get('state')).toMatch(/^[0-9a-f]{32}$/)
    expect(sessionStorage.getItem('peri_google_state')).toBe(params.get('state'))
  })

  it('finishes on the way back: the profile, and the calendar Google said yes to', async () => {
    const auth = await loadAuth({ VITE_GOOGLE_CLIENT_ID: 'abc' })
    const state = new URL(auth.googleAuthAddress()).searchParams.get('state')
    const fetcher = services({
      access_token: 'access',
      expires_in: 3599,
      scope: `openid email profile ${CALENDAR}`,
      refresh_token: 'refresh',
    })
    vi.stubGlobal('fetch', fetcher)
    backFromGoogle(`code=the-code&state=${state}`)
    expect(auth.isGoogleReturn()).toBe(true)

    const done = await auth.finishGoogleSignIn()
    expect(done.user).toEqual({
      provider: 'google',
      sub: '42',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      avatar: 'p.png',
    })
    expect(done.calendar?.refreshToken).toBe('refresh')
    // The code went to the function with the address it was issued for.
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/google-token')
    expect(JSON.parse(String(init.body))).toEqual({
      code: 'the-code',
      redirect_uri: `${window.location.origin}/auth/google`,
    })
    // The code is gone from the address, so a reload cannot try it again.
    expect(window.location.pathname + window.location.search).toBe('/')
  })

  it.each([
    [
      'the calendar was unticked',
      { access_token: 'a', expires_in: 3599, scope: 'openid email profile', refresh_token: 'r' },
    ],
    ['no refresh token came', { access_token: 'a', expires_in: 3599, scope: `openid ${CALENDAR}` }],
  ])('signs in without the calendar where %s', async (_, tokens) => {
    const auth = await loadAuth({ VITE_GOOGLE_CLIENT_ID: 'abc' })
    const state = new URL(auth.googleAuthAddress()).searchParams.get('state')
    vi.stubGlobal('fetch', services(tokens))
    backFromGoogle(`code=c&state=${state}`)
    const done = await auth.finishGoogleSignIn()
    expect(done.user.sub).toBe('42')
    expect(done.calendar).toBeNull()
  })

  it("treats saying no on Google's screen as a cancellation, not a failure", async () => {
    const auth = await loadAuth({ VITE_GOOGLE_CLIENT_ID: 'abc' })
    const state = new URL(auth.googleAuthAddress()).searchParams.get('state')
    backFromGoogle(`error=access_denied&state=${state}`)
    await expect(auth.finishGoogleSignIn()).rejects.toBeInstanceOf(auth.SignInCancelled)
  })

  // The check that the trip back is the one this tab started: a code arriving
  // with no state, or somebody else's, is not exchanged at all.
  it.each([
    ['another trip', (state: string) => `code=c&state=${state}x`],
    ['no check at all', () => 'code=c'],
  ])('refuses a return from %s, and sends the code nowhere', async (_, query) => {
    const auth = await loadAuth({ VITE_GOOGLE_CLIENT_ID: 'abc' })
    const state = new URL(auth.googleAuthAddress()).searchParams.get('state')!
    const fetcher = services({})
    vi.stubGlobal('fetch', fetcher)
    backFromGoogle(query(state))
    await expect(auth.finishGoogleSignIn()).rejects.toThrow(/could not be finished/i)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('says so where the server cannot exchange the code', async () => {
    const auth = await loadAuth({ VITE_GOOGLE_CLIENT_ID: 'abc' })
    const state = new URL(auth.googleAuthAddress()).searchParams.get('state')
    // The function missing: the catch-all answers with the app's own page.
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } }),
      ),
    )
    backFromGoogle(`code=c&state=${state}`)
    await expect(auth.finishGoogleSignIn()).rejects.toThrow(/not set up on this server/i)
  })

  it('reports a profile fetch that fails', async () => {
    const auth = await loadAuth({ VITE_GOOGLE_CLIENT_ID: 'abc' })
    const state = new URL(auth.googleAuthAddress()).searchParams.get('state')
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url === '/api/google-token'
          ? new Response(JSON.stringify({ access_token: 'a', expires_in: 1, scope: '' }), {
              status: 200,
              headers: { 'content-type': 'application/json' },
            })
          : new Response('{}', { status: 500 }),
      ),
    )
    backFromGoogle(`code=c&state=${state}`)
    await expect(auth.finishGoogleSignIn()).rejects.toThrow(/profile/i)
  })

  // A code is good for one exchange, and React runs an effect twice in
  // development: the second ask is the first answer, not a second exchange.
  it('finishes once a page, however many times it is asked', async () => {
    const auth = await loadAuth({ VITE_GOOGLE_CLIENT_ID: 'abc' })
    const state = new URL(auth.googleAuthAddress()).searchParams.get('state')
    const fetcher = services({ access_token: 'a', expires_in: 3599, scope: 'openid' })
    vi.stubGlobal('fetch', fetcher)
    backFromGoogle(`code=c&state=${state}`)
    const [first, second] = await Promise.all([auth.finishGoogleSignIn(), auth.finishGoogleSignIn()])
    expect(second).toBe(first)
    expect(fetcher.mock.calls.filter(([url]) => url === '/api/google-token')).toHaveLength(1)
  })
})

describe('script loading', () => {
  // Regression guard: the loader used to resolve the moment a tag with the
  // right id existed, so a second attempt during the first load continued with
  // the SDK still undefined.
  it('waits for an in-flight load rather than resolving early', async () => {
    const auth = await loadAuth({ VITE_APPLE_CLIENT_ID: 'abc' })

    const first = auth.signInWithApple()
    const second = auth.signInWithApple()
    // Neither may settle while the script is still loading.
    const settled = await Promise.race([
      Promise.allSettled([first, second]).then(() => 'settled'),
      new Promise(r => setTimeout(() => r('still waiting'), 50)),
    ])
    expect(settled).toBe('still waiting')

    // Only one tag is added for the two attempts.
    expect(document.querySelectorAll('#apple-auth')).toHaveLength(1)

    document.getElementById('apple-auth')!.dispatchEvent(new Event('load'))
    await expect(first).rejects.toThrow()
    await expect(second).rejects.toThrow()
  })
})

describe('Apple', () => {
  const token = (claims: object) => `header.${btoa(JSON.stringify(claims)).replace(/=+$/, '')}.signature`
  /** Apple's script, answering as this account — with a name only if this is its first time. */
  const stubApple = (sub: string, name?: { firstName: string; lastName: string }) =>
    vi.stubGlobal('AppleID', {
      auth: {
        init: () => {},
        signIn: async () => ({
          authorization: { id_token: token({ sub, email: `${sub}@icloud.com` }) },
          user: name ? { name } : undefined,
        }),
      },
    })

  // Apple sends a name only on an account's very first sign-in, so it is kept.
  // Kept under one name for everybody, it was the name the next Apple account
  // signed in on the device was greeted by.
  it('keeps a name for the account it belongs to, and only that one', async () => {
    const stop = autoLoadScripts()
    const auth = await loadAuth({ VITE_APPLE_CLIENT_ID: 'com.example.peri' })

    stubApple('a1', { firstName: 'Ada', lastName: 'Lovelace' })
    expect((await auth.signInWithApple()).name).toBe('Ada Lovelace')
    stubApple('b2')
    expect((await auth.signInWithApple()).name, 'a second account was greeted as the first').toBe('b2@icloud.com')
    stubApple('a1')
    expect((await auth.signInWithApple()).name).toBe('Ada Lovelace')
    stop()
  })

  // Whose it was is not known, so it goes rather than being handed to whoever
  // signs in with Apple next.
  it('hands nobody the name an earlier release kept', async () => {
    localStorage.setItem('apple_user_name', 'Somebody Else')
    const stop = autoLoadScripts()
    const auth = await loadAuth({ VITE_APPLE_CLIENT_ID: 'com.example.peri' })

    stubApple('c3')
    expect((await auth.signInWithApple()).name).toBe('c3@icloud.com')
    expect(localStorage.getItem('apple_user_name')).toBeNull()
    stop()
  })
})
