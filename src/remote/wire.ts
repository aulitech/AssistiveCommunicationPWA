// What the two pages of a remote help session say to each other, over the data
// channel between them — see docs/decisions/remote-help.md.
//
// **Everything arriving is checked before anything is done with it.** The page
// at the other end is somebody else's browser, and a message that is not one
// of these, exactly, is dropped: a helper's page that sends a pointer far off
// the screen, a key a hundred characters long or a text the size of a book is
// one that has been changed, and the user's Peri does nothing for it.

export type MediaKind = 'mic' | 'camera' | 'screen'
export const MEDIA_KINDS: MediaKind[] = ['mic', 'camera', 'screen']

/** Who has control of the user's Peri: the user, to begin with and whenever they take it back. */
export type Holder = 'user' | 'helper'

/** The largest message either end sends or takes. */
export const MESSAGE_MAX = 64 * 1024
/** The most text a helper sends in one go — a paste. */
export const TEXT_MAX = 4000
/** The furthest one scroll moves, in pixels. */
export const SCROLL_MAX = 4000

export type Message =
  // Either way.
  | { t: 'ping' }
  | { t: 'bye' }
  | { t: 'sdp'; description: RTCSessionDescriptionInit }
  | { t: 'candidate'; candidate: RTCIceCandidateInit }
  /** What this side has on, and the stream each kind travels in, so the other knows which is which. */
  | { t: 'media'; on: Record<MediaKind, boolean>; ids: Record<MediaKind, string> }
  // The user's Peri to the helper's page.
  /**
   * Who has control, the turn it is (`term`, counted up each time it moves),
   * whether the helper's clicks can land — only while what is shared is Peri's
   * own tab — and whether their ask is waiting on the user.
   */
  | { t: 'state'; holder: Holder; term: number; controllable: boolean; asking: boolean }
  // The helper's page to the user's Peri.
  | { t: 'ask' }
  | { t: 'give' }
  /** Where the helper is pointing, as a fraction of what is shared, and whether they clicked there. */
  | { t: 'pointer'; term: number; x: number; y: number; click: boolean }
  | { t: 'key'; term: number; key: string; shift: boolean; ctrl: boolean; alt: boolean; meta: boolean }
  | { t: 'text'; term: number; text: string }
  | { t: 'scroll'; term: number; x: number; y: number; dy: number }

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isFraction = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1
const isTerm = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0
const isBool = (v: unknown): v is boolean => typeof v === 'boolean'

/** A message, or null for anything that is not one exactly. */
export function readMessage(raw: unknown): Message | null {
  if (typeof raw !== 'string' || raw.length > MESSAGE_MAX) return null
  let m: unknown
  try {
    m = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isObject(m)) return null
  switch (m.t) {
    case 'ping':
    case 'bye':
    case 'ask':
    case 'give':
      return { t: m.t }
    case 'sdp': {
      const d = m.description
      if (!isObject(d) || (d.type !== 'offer' && d.type !== 'answer') || typeof d.sdp !== 'string') return null
      return { t: 'sdp', description: { type: d.type, sdp: d.sdp } }
    }
    case 'candidate': {
      const c = m.candidate
      if (!isObject(c) || typeof c.candidate !== 'string') return null
      return {
        t: 'candidate',
        candidate: {
          candidate: c.candidate,
          sdpMid: typeof c.sdpMid === 'string' ? c.sdpMid : null,
          sdpMLineIndex: typeof c.sdpMLineIndex === 'number' ? c.sdpMLineIndex : null,
          usernameFragment: typeof c.usernameFragment === 'string' ? c.usernameFragment : null,
        },
      }
    }
    case 'media': {
      if (!isObject(m.on) || !isObject(m.ids)) return null
      const on = m.on
      const ids = m.ids
      if (!MEDIA_KINDS.every(k => isBool(on[k]) && typeof ids[k] === 'string' && (ids[k] as string).length < 100))
        return null
      return {
        t: 'media',
        on: { mic: on.mic as boolean, camera: on.camera as boolean, screen: on.screen as boolean },
        ids: { mic: ids.mic as string, camera: ids.camera as string, screen: ids.screen as string },
      }
    }
    case 'state':
      if ((m.holder !== 'user' && m.holder !== 'helper') || !isTerm(m.term)) return null
      if (!isBool(m.controllable) || !isBool(m.asking)) return null
      return { t: 'state', holder: m.holder, term: m.term, controllable: m.controllable, asking: m.asking }
    case 'pointer':
      if (!isTerm(m.term) || !isFraction(m.x) || !isFraction(m.y) || !isBool(m.click)) return null
      return { t: 'pointer', term: m.term, x: m.x, y: m.y, click: m.click }
    case 'key':
      if (!isTerm(m.term) || typeof m.key !== 'string' || m.key.length === 0 || m.key.length > 20) return null
      if (![m.shift, m.ctrl, m.alt, m.meta].every(isBool)) return null
      return {
        t: 'key',
        term: m.term,
        key: m.key,
        shift: m.shift as boolean,
        ctrl: m.ctrl as boolean,
        alt: m.alt as boolean,
        meta: m.meta as boolean,
      }
    case 'text':
      if (!isTerm(m.term) || typeof m.text !== 'string' || m.text.length > TEXT_MAX) return null
      return { t: 'text', term: m.term, text: m.text }
    case 'scroll':
      if (!isTerm(m.term) || !isFraction(m.x) || !isFraction(m.y)) return null
      if (typeof m.dy !== 'number' || !Number.isFinite(m.dy) || Math.abs(m.dy) > SCROLL_MAX) return null
      return { t: 'scroll', term: m.term, x: m.x, y: m.y, dy: m.dy }
    default:
      return null
  }
}
