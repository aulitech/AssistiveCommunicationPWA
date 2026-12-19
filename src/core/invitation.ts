// Remote help's invitations: what the user's Peri and the helper's page say to
// `/api/helper`, and how each end checks it — see docs/decisions/remote-help.md.
//
// **This module imports nothing, for the reason `core/envelope.ts` imports
// nothing**: the Netlify function takes it, and anything it imported would be
// carried into that Lambda — the phrase table, the last time it happened.

/** How long an invitation works for, unanswered. */
export const INVITE_TTL_MS = 10 * 60 * 1000

/**
 * The letters and digits a code is made of: 32 of them, none that look alike,
 * so a code read out over a phone is a code typed right.
 */
export const CODE_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'
/** Ten of them: 50 bits, guessed at no faster than the function answers, for ten minutes. */
export const CODE_LENGTH = 10

/** A name as long as either end will show. */
export const NAME_MAX = 64
/** The longest offer or answer either end will carry: a session description, with every candidate in it. */
export const SDP_MAX = 20_000

/** The page a helper opens: `/helper#<code>`, the code after the `#` so it is never sent to a server. */
export const HELPER_PATH = '/helper'

/** A code as typed or pasted — its letters and digits, lower case — or null if it cannot be one. */
export function cleanCode(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const clean = value.toLowerCase().replace(/[^a-z0-9]/g, '')
  if (clean.length !== CODE_LENGTH) return null
  return [...clean].every(c => CODE_ALPHABET.includes(c)) ? clean : null
}

/**
 * **What goes in front of the link** when it is copied: a short, polite word
 * from the user, so what arrives in somebody's messages says who is asking and
 * why before it asks them to open anything.
 */
export function invitationGreeting(name: string): string {
  const hello = name ? `Hello, it’s ${name}.` : 'Hello.'
  return `${hello} Would you help me with Peri, the app I talk with? Open this link to join me. It works once, for ten minutes:`
}

/** The link a helper opens. */
export function helperLink(origin: string, code: string): string {
  return `${origin}${HELPER_PATH}#${code}`
}

/** A name as either end shows it: no control characters, trimmed, or null when too long. */
export function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null
  // eslint-disable-next-line no-control-regex
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, '').trim()
  return clean.length <= NAME_MAX ? clean : null
}

/** One half of a WebRTC connection, as it travels: `{ type, sdp }`. */
export interface Description {
  type: 'offer' | 'answer'
  sdp: string
}

/** A session description of the kind asked for, or null. */
export function readDescription(value: unknown, type: Description['type']): Description | null {
  if (typeof value !== 'object' || value === null) return null
  const d = value as Record<string, unknown>
  if (d.type !== type || typeof d.sdp !== 'string' || !d.sdp || d.sdp.length > SDP_MAX) return null
  return { type, sdp: d.sdp }
}

/** The way through between two browsers, as `RTCPeerConnection` takes it. */
export interface IceServer {
  urls: string | string[]
  username?: string
  credential?: string
}

/**
 * Without a relay: STUN finds each browser's address and carries nothing, and
 * the two connect directly or not at all.
 */
export const STUN_ONLY: IceServer[] = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }]

/** Where an invitation has got to, as a helper's page is told. */
export type InvitationState = 'waiting' | 'seen' | 'declined' | 'gone'
