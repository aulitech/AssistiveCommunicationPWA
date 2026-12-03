// Google's tokens, for reading the user's own calendar.
//
// **It keeps nothing.** It holds the app's Google client secret, which no page
// can hold, and does two things with it: turns the code Google hands back at
// sign-in into tokens, and turns a refresh token into a new hour-long access
// token. What it is sent and what it answers pass straight through — nothing is
// written down, and nothing reaches the log but which of the two failed.
//
// It exists because a dwell cannot renew a token in the page. Google's browser
// sign-in gives an hour of access and renewing it opens a popup, and a popup
// opened by a dwell is one the browser blocks: a timer firing is not a gesture.
// A refresh token renews without one, and Google issues those only to a server
// holding the secret. So the refresh token lives on the user's device, beside
// the board, and comes here for a fresh access token when the last has run out.
//
// **What that leaves open, stated plainly**: anyone holding one of this app's
// refresh tokens can turn it into an access token here, as they could with the
// secret itself. A refresh token is read off a device, not out of this function,
// and the user takes it back by disconnecting the calendar in Settings or at
// myaccount.google.com/permissions.
//
// **`.ts`, not `.mts`** — see `sync.ts`, which learned that the hard way.

const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
/** The most anything legitimate sends: a code or a token, and an address. */
const MAX_BODY_BYTES = 4096
/** Where Google sends somebody back after sign-in — see `GOOGLE_RETURN` in `signin/auth.ts`. */
const RETURN_PATH = '/auth/google'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })

/** What Google said, cut to what a device needs and nothing that identifies anybody. */
interface Answer {
  access_token?: unknown
  expires_in?: unknown
  refresh_token?: unknown
  scope?: unknown
  error?: unknown
}

/**
 * A return address Google would accept for this app: ours, ending where the
 * sign-in page expects to be sent back. Google checks it against the addresses
 * registered for the client anyway — this only refuses something that is not
 * even shaped like one before the secret goes anywhere with it.
 */
function returnAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    if (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) return null
    if (url.pathname !== RETURN_PATH || url.search || url.hash) return null
    return url.href
  } catch {
    return null
  }
}

const field = (value: unknown) =>
  typeof value === 'string' && value.length > 0 && value.length < 2048 ? value : null

export default async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405)

  const clientId = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID
  const secret = process.env.GOOGLE_CLIENT_SECRET
  if (!clientId || !secret) return json({ error: 'not-configured' }, 503)

  const text = await req.text()
  if (text.length > MAX_BODY_BYTES) return json({ error: 'too-large' }, 413)
  let body: Record<string, unknown>
  try {
    const parsed: unknown = JSON.parse(text)
    if (!parsed || typeof parsed !== 'object') throw new Error()
    body = parsed as Record<string, unknown>
  } catch {
    return json({ error: 'body' }, 400)
  }

  const code = field(body.code)
  const refresh = field(body.refresh_token)
  const form = new URLSearchParams({ client_id: clientId, client_secret: secret })
  if (code) {
    const redirect = returnAddress(body.redirect_uri)
    if (!redirect) return json({ error: 'redirect' }, 400)
    form.set('grant_type', 'authorization_code')
    form.set('code', code)
    form.set('redirect_uri', redirect)
  } else if (refresh) {
    form.set('grant_type', 'refresh_token')
    form.set('refresh_token', refresh)
  } else {
    return json({ error: 'body' }, 400)
  }

  let answer: Answer
  let status: number
  try {
    const response = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: form,
    })
    status = response.status
    answer = (await response.json()) as Answer
  } catch {
    console.error('google-token: Google could not be reached')
    return json({ error: 'unreachable' }, 502)
  }

  if (status !== 200 || typeof answer.access_token !== 'string') {
    // Google's own error code — `invalid_grant` for a token somebody took back —
    // and never anything it was sent.
    const error = typeof answer.error === 'string' ? answer.error : 'refused'
    console.error(`google-token: Google refused the ${code ? 'code' : 'refresh'} (${error})`)
    return json({ error }, status === 200 ? 502 : status >= 500 ? 502 : 400)
  }

  return json({
    access_token: answer.access_token,
    expires_in: typeof answer.expires_in === 'number' ? answer.expires_in : 3600,
    scope: typeof answer.scope === 'string' ? answer.scope : '',
    ...(typeof answer.refresh_token === 'string' ? { refresh_token: answer.refresh_token } : {}),
  })
}
