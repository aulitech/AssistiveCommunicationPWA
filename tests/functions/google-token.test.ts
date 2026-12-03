// The function that holds the app's Google secret: a sign-in code exchanged, a
// refresh token renewed, and nothing kept or logged. Google stood in for by a
// stubbed `fetch`, so what is asserted is exactly what the secret is sent with
// and exactly what comes back out.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'

const { default: handler } = await import('../../netlify/functions/google-token.ts')

const post = (body: unknown) =>
  handler(
    new Request('https://peri.test/api/google-token', {
      method: 'POST',
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  )

/** Google, answering with `answer` and keeping what it was sent. */
function google(answer: Record<string, unknown>, status = 200) {
  const fetcher = vi.fn(
    async (_url: string, _init?: RequestInit) =>
      new Response(JSON.stringify(answer), { status, headers: { 'content-type': 'application/json' } }),
  )
  vi.stubGlobal('fetch', fetcher)
  const form = () => new URLSearchParams(String(fetcher.mock.calls[0][1]!.body))
  return { fetcher, form }
}

const RETURN = 'https://peri.auli.tech/auth/google'

beforeEach(() => {
  vi.stubEnv('GOOGLE_CLIENT_SECRET', 'the-secret')
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'the-client')
})

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('a sign-in code', () => {
  it('is exchanged with the secret, and only the tokens come back', async () => {
    const { fetcher, form } = google({
      access_token: 'access',
      expires_in: 3599,
      refresh_token: 'refresh',
      scope: 'openid https://www.googleapis.com/auth/calendar.readonly',
      id_token: 'who-they-are',
      token_type: 'Bearer',
    })
    const res = await post({ code: 'the-code', redirect_uri: RETURN })
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toEqual({
      access_token: 'access',
      expires_in: 3599,
      refresh_token: 'refresh',
      scope: 'openid https://www.googleapis.com/auth/calendar.readonly',
    })
    expect(fetcher.mock.calls[0][0]).toBe('https://oauth2.googleapis.com/token')
    expect(Object.fromEntries(form())).toEqual({
      client_id: 'the-client',
      client_secret: 'the-secret',
      grant_type: 'authorization_code',
      code: 'the-code',
      redirect_uri: RETURN,
    })
  })

  // Google checks the address against the client's own list anyway; this only
  // keeps the secret from going anywhere with something not even shaped like one.
  it.each([
    ['another path', 'https://peri.auli.tech/somewhere'],
    ['plain http off this machine', 'http://peri.auli.tech/auth/google'],
    ['a query on it', `${RETURN}?next=/`],
    ['nothing', undefined],
  ])('is refused with %s as the return address, before Google is asked', async (_, redirect) => {
    const { fetcher } = google({})
    const res = await post({ code: 'c', redirect_uri: redirect })
    expect(res.status).toBe(400)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('takes the development server as a return address', async () => {
    google({ access_token: 'a', expires_in: 1 })
    expect((await post({ code: 'c', redirect_uri: 'http://localhost:5173/auth/google' })).status).toBe(200)
  })
})

describe('a refresh token', () => {
  it('is renewed into an access token, and no new refresh token is made up', async () => {
    const { form } = google({ access_token: 'fresh', expires_in: 3599, scope: 'calendar' })
    const res = await post({ refresh_token: 'refresh' })
    expect(await res.json()).toEqual({ access_token: 'fresh', expires_in: 3599, scope: 'calendar' })
    expect(form().get('grant_type')).toBe('refresh_token')
    expect(form().get('refresh_token')).toBe('refresh')
  })

  // `invalid_grant` is how a device learns somebody took the access back, and
  // forgets its token rather than asking with it before every answer.
  it("passes on Google's refusal by its code, and logs none of what it was sent", async () => {
    google({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }, 400)
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    const res = await post({ refresh_token: 'refresh-secret' })
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid_grant' })
    const logged = errors.mock.calls.flat().join(' ')
    expect(logged).toContain('invalid_grant')
    for (const secret of ['refresh-secret', 'the-secret']) expect(logged).not.toContain(secret)
  })
})

describe('what it refuses', () => {
  it('is unavailable without the secret, and says so rather than asking Google', async () => {
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '')
    const { fetcher } = google({})
    const res = await post({ refresh_token: 'r' })
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ error: 'not-configured' })
    expect(fetcher).not.toHaveBeenCalled()
  })

  it.each([
    ['a GET', () => handler(new Request('https://peri.test/api/google-token')), 405],
    ['a body that is not JSON', () => post('code=c'), 400],
    ['neither a code nor a token', () => post({ access_token: 'a' }), 400],
    ['a body past 4KB', () => post({ refresh_token: 'r'.repeat(5000) }), 413],
  ])('refuses %s', async (_, send, status) => {
    const { fetcher } = google({})
    expect((await send()).status).toBe(status)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('answers 502 where Google cannot be reached', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline')
      }),
    )
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect((await post({ refresh_token: 'r' })).status).toBe(502)
  })
})
