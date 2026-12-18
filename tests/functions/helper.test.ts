// Remote help's invitations, driven the way Netlify drives the function — a
// `Request` in, a `Response` out — over a map rather than Netlify Blobs. Like
// `/api/sync`, this answers anybody at all, so what is checked is mostly what
// it refuses.

import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  handlerWith,
  helperAction,
  INVITES_PER_HOUR,
  sweep,
  type HelperStore,
} from '../../netlify/functions/helper'
import { INVITE_TTL_MS, STUN_ONLY, cleanCode } from '../../src/core/invitation'

const OFFER = { type: 'offer', sdp: 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\n' }
const ANSWER = { type: 'answer', sdp: 'v=0\r\no=- 3 4 IN IP4 127.0.0.1\r\n' }

let kept: Map<string, { value: unknown; etag: string }>
let version: number
const store: HelperStore = {
  get: async key => (kept.get(key) as never) ?? null,
  set: async (key, value, condition = {}) => {
    const was = kept.get(key)
    if (condition.onlyIfNew && was) return false
    if (condition.onlyIfMatch && was?.etag !== condition.onlyIfMatch) return false
    kept.set(key, { value, etag: String(++version) })
    return true
  },
  delete: async key => void kept.delete(key),
  keys: async () => [...kept.keys()],
}

const RELAY = [{ urls: 'turn:relay.test:3478', username: 'u', credential: 'c' }]
let relay: () => Promise<typeof RELAY | null>
let ip: string

const call = async (body: unknown) => {
  const res = await handlerWith(store, () => relay())(
    new Request('https://peri.test/api/helper', { method: 'POST', body: JSON.stringify(body) }),
    { ip },
  )
  return { status: res.status, body: (await res.json()) as Record<string, unknown> }
}

/** An invitation with its offer, as the user's Peri makes one. */
async function invited(user = 'Sam') {
  const made = await call({ action: 'invite', user })
  const { code, secret } = made.body as { code: string; secret: string }
  await call({ action: 'offer', code, secret, offer: OFFER })
  return { code, secret }
}

beforeEach(() => {
  kept = new Map()
  version = 0
  relay = async () => null
  ip = '192.0.2.1'
})

describe('an invitation', () => {
  it('is a code a person can read out, a secret, and when it ends', async () => {
    const { status, body } = await call({ action: 'invite', user: 'Sam' })
    expect(status).toBe(200)
    expect(cleanCode(body.code)).toBe(body.code)
    expect(typeof body.secret).toBe('string')
    expect(body.expires).toBeGreaterThan(Date.now() + INVITE_TTL_MS - 5000)
  })

  it('carries the relay where one is set up, and STUN alone where not', async () => {
    expect((await call({ action: 'invite', user: '' })).body).toMatchObject({
      iceServers: STUN_ONLY,
      relay: false,
    })
    relay = async () => RELAY
    expect((await call({ action: 'invite', user: '' })).body).toMatchObject({ iceServers: RELAY, relay: true })
  })

  it('keeps nothing of the secret but its digest', async () => {
    const { body } = await call({ action: 'invite', user: 'Sam' })
    expect(JSON.stringify([...kept.values()])).not.toContain(body.secret as string)
  })

  /**
   * **Each one can mint relay credentials**, so one address may ask for only
   * so many an hour — the site's bill being what the relay costs.
   */
  it('is refused past the hour’s limit from one address, and not from another', async () => {
    for (let i = 0; i < INVITES_PER_HOUR; i++)
      expect((await call({ action: 'invite', user: '' })).status).toBe(200)
    const refused = await call({ action: 'invite', user: '' })
    expect(refused.status).toBe(429)
    expect(refused.body.error).toMatch(/too many/i)
    ip = '192.0.2.2'
    expect((await call({ action: 'invite', user: '' })).status).toBe(200)
  })

  it('keeps no address, only a digest of one', async () => {
    await call({ action: 'invite', user: '' })
    expect(JSON.stringify([...kept.keys()])).not.toContain(ip)
  })

  it('refuses a name too long to show', async () => {
    expect((await call({ action: 'invite', user: 'x'.repeat(65) })).status).toBe(400)
  })
})

describe('the helper', () => {
  it('reads the offer and whom they are helping', async () => {
    const { code } = await invited('Sam')
    const { body } = await call({ action: 'look', code })
    expect(body).toMatchObject({ user: 'Sam', offer: OFFER, iceServers: STUN_ONLY })
  })

  it('is asked to wait while the offer is still being made', async () => {
    const { body } = await call({ action: 'invite', user: 'Sam' })
    expect((await call({ action: 'look', code: body.code })).body).toEqual({ waiting: true })
  })

  it('reads a code as typed, with spaces and capitals', async () => {
    const { code } = await invited()
    const typed = `${code.slice(0, 5).toUpperCase()} ${code.slice(5)}`
    expect((await call({ action: 'look', code: typed })).status).toBe(200)
  })

  it('finds nothing at a code nobody made', async () => {
    const res = await call({ action: 'look', code: 'abcdefghjk' })
    expect(res.status).toBe(404)
    expect(res.body.error).toMatch(/ask for a new link/i)
  })

  it('finds nothing once it has ended', async () => {
    const { code } = await invited()
    const late = await helperAction(
      { action: 'look', code },
      { store, now: Date.now() + INVITE_TTL_MS + 1 },
    ).catch((e: { status: number }) => e.status)
    expect(late).toBe(404)
  })

  it('answers once: a second answer is refused', async () => {
    const { code } = await invited()
    expect((await call({ action: 'answer', code, answer: ANSWER, name: 'Alex' })).status).toBe(200)
    expect((await call({ action: 'answer', code, answer: ANSWER, name: 'Mallory' })).status).toBe(409)
    expect((await call({ action: 'look', code })).status).toBe(409)
  })

  /** A link forwarded to two people, both answering at once: one is let in, and it is the one the user sees. */
  it('answers once when two answer at the same moment', async () => {
    const { code, secret } = await invited()
    const both = await Promise.all(
      ['Alex', 'Mallory'].map(name => call({ action: 'answer', code, answer: ANSWER, name })),
    )
    expect(both.map(r => r.status).sort()).toEqual([200, 409])
    const won = both[0].status === 200 ? 'Alex' : 'Mallory'
    expect((await call({ action: 'wait', code, secret })).body).toMatchObject({ helper: won })
  })

  it('has to say who they are', async () => {
    const { code } = await invited()
    expect((await call({ action: 'answer', code, answer: ANSWER, name: '  ' })).status).toBe(400)
  })

  it('cannot answer with something that is not an answer', async () => {
    const { code } = await invited()
    expect((await call({ action: 'answer', code, answer: OFFER, name: 'Alex' })).status).toBe(400)
    expect(
      (await call({ action: 'answer', code, answer: { type: 'answer', sdp: 'x'.repeat(20_001) }, name: 'A' }))
        .status,
    ).toBe(400)
  })
})

describe('the user’s Peri', () => {
  it('waits, then hears the answer and the name the helper typed', async () => {
    const { code, secret } = await invited()
    expect((await call({ action: 'wait', code, secret })).body).toMatchObject({ waiting: true })
    await call({ action: 'answer', code, answer: ANSWER, name: 'Alex' })
    expect((await call({ action: 'wait', code, secret })).body).toEqual({ answer: ANSWER, helper: 'Alex' })
  })

  it('alone can wait on it, offer for it, let the helper in, decline or cancel', async () => {
    const { code } = await invited()
    for (const action of ['wait', 'offer', 'allow', 'decline', 'cancel']) {
      const res = await call({ action, code, secret: 'not-the-secret', offer: OFFER })
      expect(res.status, action).toBe(403)
    }
  })

  it('cannot put a second offer under one code', async () => {
    const { code, secret } = await invited()
    expect((await call({ action: 'offer', code, secret, offer: OFFER })).status).toBe(409)
  })
})

describe('what the helper hears of it', () => {
  it('waiting, then seen once the user has the answer, then gone once let in', async () => {
    const { code, secret } = await invited()
    await call({ action: 'answer', code, answer: ANSWER, name: 'Alex' })
    expect((await call({ action: 'status', code })).body).toEqual({ state: 'waiting' })
    await call({ action: 'wait', code, secret })
    expect((await call({ action: 'status', code })).body).toEqual({ state: 'seen' })
    await call({ action: 'allow', code, secret })
    expect((await call({ action: 'status', code })).body).toEqual({ state: 'gone' })
  })

  it('declined, with nothing of either half kept', async () => {
    const { code, secret } = await invited()
    await call({ action: 'answer', code, answer: ANSWER, name: 'Alex' })
    await call({ action: 'decline', code, secret })
    expect((await call({ action: 'status', code })).body).toEqual({ state: 'declined' })
    expect(JSON.stringify([...kept.values()])).not.toContain(OFFER.sdp)
    expect(JSON.stringify([...kept.values()])).not.toContain(ANSWER.sdp)
  })

  it('gone once cancelled', async () => {
    const { code, secret } = await invited()
    await call({ action: 'cancel', code, secret })
    expect((await call({ action: 'status', code })).body).toEqual({ state: 'gone' })
  })
})

describe('the function', () => {
  it('takes a POST of JSON and nothing else', async () => {
    const handler = handlerWith(store, async () => null)
    expect((await handler(new Request('https://peri.test/api/helper'))).status).toBe(405)
    const bad = await handler(new Request('https://peri.test/api/helper', { method: 'POST', body: '{' }))
    expect(bad.status).toBe(400)
    expect((await call({ action: 'nonsense' })).status).toBe(400)
  })

  it('puts nothing of what it was sent in the log', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const broken: HelperStore = { ...store, get: async () => Promise.reject(new TypeError(OFFER.sdp)) }
    const res = await handlerWith(
      broken,
      async () => null,
    )(
      new Request('https://peri.test/api/helper', {
        method: 'POST',
        body: JSON.stringify({ action: 'look', code: 'abcdefghjk' }),
      }),
    )
    expect(res.status).toBe(500)
    expect(JSON.stringify(error.mock.calls)).not.toContain(OFFER.sdp)
  })
})

/**
 * **"Ten minutes at most" is about what is kept**, not only what is answered —
 * the privacy policy says so. Swept every few minutes by `helper-sweep.ts`.
 */
describe('the sweep', () => {
  it('takes an ended invitation and a spent hour’s count, and leaves what is current', async () => {
    const { code } = await invited()
    const later = await invited('Kim')
    const now = Date.now()
    // The first one has ended; the second one and the count have not.
    const first = kept.get(`invitation/${code}`)!
    kept.set(`invitation/${code}`, { ...first, value: { ...(first.value as object), expires: now - 1 } })
    await sweep(store, now)
    expect(kept.has(`invitation/${code}`)).toBe(false)
    expect(kept.has(`invitation/${later.code}`)).toBe(true)
    expect([...kept.keys()].some(k => k.startsWith('rate/'))).toBe(true)
    await sweep(store, now + 60 * 60 * 1000 + 1)
    expect([...kept.keys()]).toEqual([])
  })

  it('carries on past what it cannot read', async () => {
    const { code } = await invited()
    kept.set('invitation/aaaaaaaaaa', { value: null, etag: '0' })
    await sweep(store, Date.now() + 60 * 60 * 1000 + 1)
    expect(kept.has(`invitation/${code}`)).toBe(false)
    expect(kept.size).toBe(0)
  })
})
