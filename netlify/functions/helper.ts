// Remote help's invitations: what the site keeps while two browsers find each
// other — see docs/decisions/remote-help.md.
//
// The user's Peri asks for an invitation and is given a code, a secret only it
// holds, and the ways through between two browsers (a TURN relay's credentials
// where one is set up). It leaves its half of a WebRTC connection (the offer)
// under the code. The helper opens the link, reads the offer, and leaves the
// other half (the answer) with the name they typed. The user's Peri reads that
// back and lets them in, or not. From then on the two browsers talk directly,
// encrypted end to end: **nothing of the session passes through here** — not
// the board, not a word said, not a picture.
//
// An invitation works once, for `INVITE_TTL_MS`, and only the first answer is
// taken: a conditional write. It is deleted once the user lets the helper in
// or cancels it, and kept a little once declined, so the helper hears so.
//
// **The helper's name is what they typed, and nothing here vouches for it.**
// What does is the code both screens show once the two halves meet, worked out
// from the two ends' own keys (`remote/sas.ts`): the user, or someone with
// them, checks it matches before letting anybody in. A server that swapped
// either half would change it.
//
// **What that leaves open, stated plainly**: anybody may ask for an invitation,
// and each one carries relay credentials — so each address on the internet may
// ask for `INVITES_PER_HOUR` an hour and no more. The relay passes encrypted
// packets it cannot read; what the limit protects is the site's bill.
//
// **`.ts`, not `.mts`** — see `sync.ts`, which learned that the hard way.

import { getStore } from '@netlify/blobs'
import {
  CODE_ALPHABET,
  CODE_LENGTH,
  INVITE_TTL_MS,
  NAME_MAX,
  STUN_ONLY,
  cleanCode,
  cleanName,
  readDescription,
  type Description,
  type IceServer,
  type InvitationState,
} from '../../src/core/invitation'

const STORE = 'peri-helper'
const MAX_BODY_BYTES = 64 * 1024
/** A declined invitation is kept this long, for the helper to hear it was. */
const DECLINED_TTL_MS = 2 * 60 * 1000
/** New invitations from one address, in an hour. */
export const INVITES_PER_HOUR = 10
const HOUR_MS = 60 * 60 * 1000
/** Relay credentials last longer than any session. */
const RELAY_TTL_S = 4 * 60 * 60
/** Ended invitations and counts looked at for clearing out, per new invitation. */
const CLEAR_MAX = 25

/** What is kept under a code. */
export interface Invitation {
  kind: 'invitation'
  /** The user's name, for the helper's page to say whom they are helping. */
  user: string
  /** SHA-256 of the secret, base64url: what proves a call is the user's Peri. */
  secret: string
  expires: number
  iceServers: IceServer[]
  relay: boolean
  offer: Description | null
  answer: Description | null
  /** The name the helper typed. */
  helper: string | null
  seen: boolean
  declined: boolean
}

interface Rate {
  kind: 'rate'
  count: number
  since: number
}

type Kept = Invitation | Rate

/**
 * Where it is all kept: Netlify Blobs on the site, a map in the tests and on
 * the development server. `set` with a condition answers whether it wrote.
 */
export interface HelperStore {
  get(key: string): Promise<{ value: Kept; etag: string } | null>
  set(key: string, value: Kept, condition?: { onlyIfNew?: boolean; onlyIfMatch?: string }): Promise<boolean>
  delete(key: string): Promise<void>
  keys(): Promise<string[]>
}

/** What a call can go wrong with: a status, and a sentence either page may show. */
class Refused extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

const GONE = 'This invitation has ended, or there never was one. Ask for a new link.'
const ANSWERED = 'Someone has already answered this invitation. Ask for a new link.'

const bytes = (text: string) => new TextEncoder().encode(text)
const base64url = (data: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(data)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

async function digest(text: string): Promise<string> {
  return base64url(await crypto.subtle.digest('SHA-256', bytes(text)))
}

function random(length: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(length))
}

function newCode(): string {
  return [...random(CODE_LENGTH)].map(b => CODE_ALPHABET[b & 31]).join('')
}

/** Equal, in a time that does not say how much of it was. */
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

const invitationKey = (code: string) => `invitation/${code}`

async function find(store: HelperStore, code: unknown, now: number) {
  const clean = cleanCode(code)
  const found = clean ? await store.get(invitationKey(clean)) : null
  if (!clean || !found || found.value.kind !== 'invitation' || found.value.expires <= now) {
    throw new Refused(404, GONE)
  }
  return { code: clean, value: found.value, etag: found.etag }
}

async function ownerOnly(value: Invitation, secret: unknown) {
  if (typeof secret !== 'string' || !sameText(await digest(secret), value.secret)) {
    throw new Refused(403, 'Only the Peri that made this invitation can do that.')
  }
}

/** Throws away invitations that have ended, a few at a time, as new ones are made. */
/**
 * **Takes away everything whose time is up**: an invitation once it has ended,
 * and an address's count once its hour has. Run a little on every new
 * invitation, and in full every few minutes by `helper-sweep.ts` — so that "ten
 * minutes at most", which the privacy policy says, is true of what is kept and
 * not only of what is answered.
 */
export async function sweep(store: HelperStore, now: number, max = Infinity) {
  try {
    let looked = 0
    for (const key of await store.keys()) {
      if (looked >= max) break
      if (!key.startsWith('invitation/') && !key.startsWith('rate/')) continue
      looked += 1
      const found = await store.get(key)
      const value = found?.value
      const over =
        !value ||
        (value.kind === 'invitation' && value.expires <= now) ||
        (value.kind === 'rate' && now - value.since >= HOUR_MS)
      if (over) await store.delete(key)
    }
  } catch {
    // Housekeeping: an ended invitation is refused whether or not it is still kept.
  }
}

/** Counts an invitation against the address asking, and refuses one past the hour's limit. */
async function counted(store: HelperStore, ip: string, now: number) {
  const key = `rate/${await digest(`peri-helper:${ip}`)}`
  const found = await store.get(key)
  const rate = found?.value.kind === 'rate' && now - found.value.since < HOUR_MS ? found.value : null
  if (rate && rate.count >= INVITES_PER_HOUR) {
    throw new Refused(429, 'Too many invitations from here this hour. Try again later.')
  }
  await store.set(key, { kind: 'rate', count: (rate?.count ?? 0) + 1, since: rate?.since ?? now })
}

/**
 * One call: `body.action`, then what it needs.
 *
 *   invite  { user }                   the user's: -> { code, secret, expires, iceServers, relay }
 *   offer   { code, secret, offer }    the user's: -> { ok }
 *   look    { code }                   the helper's: -> { user, expires, offer, iceServers } | { waiting }
 *   answer  { code, answer, name }     the helper's: -> { ok }; 409 once answered
 *   wait    { code, secret }           the user's: -> { answer, helper } | { waiting }
 *   allow   { code, secret }           the user's, having let the helper in: -> { ok }
 *   decline { code, secret }           the user's: -> { ok }
 *   cancel  { code, secret }           the user's: -> { ok }
 *   status  { code }                   the helper's: -> { state }
 *
 * `relay()` gives short-lived ICE servers with a TURN relay, or null where
 * none is set up.
 */
export async function helperAction(
  body: Record<string, unknown>,
  {
    store,
    relay = async () => null,
    ip = '',
    now = Date.now(),
  }: { store: HelperStore; relay?: () => Promise<IceServer[] | null>; ip?: string; now?: number },
): Promise<Record<string, unknown>> {
  switch (body.action) {
    case 'invite': {
      const user = cleanName(body.user)
      if (user === null) throw new Refused(400, `A name is at most ${NAME_MAX} characters.`)
      await counted(store, ip, now)
      await sweep(store, now, CLEAR_MAX)
      const relayed = await relay().catch(() => null)
      const secret = base64url(random(24))
      const record: Invitation = {
        kind: 'invitation',
        user,
        secret: await digest(secret),
        expires: now + INVITE_TTL_MS,
        iceServers: relayed ?? STUN_ONLY,
        relay: relayed !== null,
        offer: null,
        answer: null,
        helper: null,
        seen: false,
        declined: false,
      }
      for (let tries = 0; tries < 5; tries++) {
        const code = newCode()
        if (await store.set(invitationKey(code), record, { onlyIfNew: true })) {
          return { code, secret, expires: record.expires, iceServers: record.iceServers, relay: record.relay }
        }
      }
      throw new Refused(503, 'Could not make an invitation. Try again.')
    }
    case 'offer': {
      const offer = readDescription(body.offer, 'offer')
      if (!offer) throw new Refused(400, 'Not a WebRTC offer.')
      const { code, value, etag } = await find(store, body.code, now)
      await ownerOnly(value, body.secret)
      if (value.offer) throw new Refused(409, 'This invitation already has its offer.')
      if (!(await store.set(invitationKey(code), { ...value, offer }, { onlyIfMatch: etag }))) {
        throw new Refused(409, 'This invitation changed meanwhile. Try again.')
      }
      return { ok: true }
    }
    case 'look': {
      const { value } = await find(store, body.code, now)
      if (value.answer || value.declined) throw new Refused(409, ANSWERED)
      // Made a moment before its offer: the helper's page asks again.
      if (!value.offer) return { waiting: true }
      return { user: value.user, expires: value.expires, offer: value.offer, iceServers: value.iceServers }
    }
    case 'answer': {
      const answer = readDescription(body.answer, 'answer')
      if (!answer) throw new Refused(400, 'Not a WebRTC answer.')
      const name = cleanName(body.name)
      if (!name) throw new Refused(400, `Say who you are, in at most ${NAME_MAX} characters.`)
      const { code, value, etag } = await find(store, body.code, now)
      if (
        !value.offer ||
        value.answer ||
        value.declined ||
        !(await store.set(invitationKey(code), { ...value, answer, helper: name }, { onlyIfMatch: etag }))
      ) {
        throw new Refused(409, ANSWERED)
      }
      return { ok: true }
    }
    case 'wait': {
      const { code, value, etag } = await find(store, body.code, now)
      await ownerOnly(value, body.secret)
      if (!value.answer) return { waiting: true, expires: value.expires }
      // For the helper's status: the user has it, and is deciding.
      if (!value.seen) await store.set(invitationKey(code), { ...value, seen: true }, { onlyIfMatch: etag })
      return { answer: value.answer, helper: value.helper }
    }
    case 'allow':
    case 'decline':
    case 'cancel': {
      const { code, value } = await find(store, body.code, now)
      await ownerOnly(value, body.secret)
      if (body.action === 'decline' && value.answer) {
        const expires = Math.min(value.expires, now + DECLINED_TTL_MS)
        await store.set(invitationKey(code), {
          ...value,
          offer: null,
          answer: null,
          iceServers: [],
          declined: true,
          expires,
        })
      } else {
        await store.delete(invitationKey(code))
      }
      return { ok: true }
    }
    case 'status': {
      const clean = cleanCode(body.code)
      const found = clean ? await store.get(invitationKey(clean)) : null
      const value = found?.value
      // Gone: let in (allowing deletes it), cancelled, or ended.
      const state: InvitationState =
        !value || value.kind !== 'invitation' || value.expires <= now
          ? 'gone'
          : value.declined
            ? 'declined'
            : value.seen
              ? 'seen'
              : 'waiting'
      return { state }
    }
    default:
      throw new Refused(400, 'Unknown action.')
  }
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })

/**
 * Cloudflare's TURN relay, where `CLOUDFLARE_TURN_KEY_ID` and
 * `CLOUDFLARE_TURN_KEY_API_TOKEN` are set (Cloudflare dashboard › Realtime ›
 * TURN Server): the way through when two browsers cannot reach each other.
 */
export async function cloudflareRelay(): Promise<IceServer[] | null> {
  const id = process.env.CLOUDFLARE_TURN_KEY_ID
  const token = process.env.CLOUDFLARE_TURN_KEY_API_TOKEN
  if (!id || !token) return null
  const res = await fetch(
    `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`,
    {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ttl: RELAY_TTL_S }),
    },
  )
  if (!res.ok) {
    // The status alone: what was sent holds the token.
    console.error('helper: Cloudflare TURN answered', res.status)
    return null
  }
  const { iceServers } = (await res.json()) as { iceServers?: unknown }
  return Array.isArray(iceServers) ? (iceServers as IceServer[]) : null
}

/** Netlify Blobs, strongly consistent, so an answer written is the one read. */
export function blobStore(): HelperStore {
  const store = () => getStore({ name: STORE, consistency: 'strong' })
  return {
    async get(key) {
      const found = await store().getWithMetadata(key, { type: 'json' })
      return found ? { value: found.data as Kept, etag: found.etag ?? '' } : null
    },
    async set(key, value, condition = {}) {
      const options = condition.onlyIfNew
        ? { onlyIfNew: true as const }
        : condition.onlyIfMatch
          ? { onlyIfMatch: condition.onlyIfMatch }
          : {}
      const result = await store().setJSON(key, value, options)
      return result?.modified !== false
    },
    async delete(key) {
      await store().delete(key)
    },
    async keys() {
      const { blobs } = await store().list()
      return blobs.map(b => b.key)
    },
  }
}

/** The handler over a store and a relay — the site's, a test's, or the development server's. */
export function handlerWith(store: HelperStore, relay: () => Promise<IceServer[] | null>) {
  return async (req: Request, context?: { ip?: string }): Promise<Response> => {
    if (req.method !== 'POST') return json({ error: 'POST only.' }, 405)
    const text = await req.text()
    if (bytes(text).length > MAX_BODY_BYTES) return json({ error: 'Too large.' }, 413)
    let body: unknown
    try {
      body = JSON.parse(text)
    } catch {
      return json({ error: 'Not JSON.' }, 400)
    }
    if (typeof body !== 'object' || body === null) return json({ error: 'Not an object.' }, 400)
    try {
      return json(await helperAction(body as Record<string, unknown>, { store, relay, ip: context?.ip ?? '' }))
    } catch (err) {
      if (err instanceof Refused) return json({ error: err.message }, err.status)
      // The kind of failure and nothing of what was sent: an offer holds addresses.
      console.error('helper:', err instanceof Error ? err.name : 'failure')
      return json({ error: 'Something went wrong. Try again.' }, 500)
    }
  }
}

export default handlerWith(blobStore(), cloudflareRelay)
