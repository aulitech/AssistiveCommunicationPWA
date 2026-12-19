// Part of `core/store.ts` — see there for what the store is, and AGENTS.md for
// the rules each part keeps.
//
// **The people remote help's invitation can be sent to**: a name, and an email
// address or a phone number or both — see docs/decisions/remote-help.md. Kept
// on this device alone, as the tabs hidden from the bar are: somebody else's
// address is not a thing to put in a backup file that may be handed on, and
// nothing Synchronize sends carries it.

import { HELPERS_KEY, writeKey } from './keys'
import { storageKey } from './owner'

export interface SavedHelper {
  name: string
  email: string
  phone: string
}

/** The most helpers kept: more than a row of tiles can be read by gaze. */
export const MAX_HELPERS = 12
/** As long as remote help lets a name be. */
const NAME_MAX = 64
const ADDRESS_MAX = 254

const field = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''

/** An email address an invitation can be sent to, or nothing. */
export const cleanEmail = (value: unknown) => {
  const email = field(value, ADDRESS_MAX).replace(/\s/g, '')
  return /^[^@\s?&#/:]+@[^@\s?&#/:]+\.[^@\s?&#/:]+$/.test(email) ? email : ''
}

/** A phone number a text can be sent to — its digits, with a leading + — or nothing. */
export const cleanPhone = (value: unknown) => {
  const raw = field(value, 40)
  const digits = raw.replace(/[^\d]/g, '')
  if (digits.length < 3 || digits.length > 15) return ''
  return (raw.startsWith('+') ? '+' : '') + digits
}

/** One helper as kept, or null if it has no name or nowhere to send to. */
export function cleanHelper(value: unknown): SavedHelper | null {
  if (typeof value !== 'object' || value === null) return null
  const h = value as Record<string, unknown>
  const name = field(h.name, NAME_MAX)
  const email = cleanEmail(h.email)
  const phone = cleanPhone(h.phone)
  return name && (email || phone) ? { name, email, phone } : null
}

/** Every helper kept, each name once. Anything not a list of helpers is nobody. */
export function loadHelpers(): SavedHelper[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey(HELPERS_KEY)) ?? '[]')
    if (!Array.isArray(raw)) return []
    const seen = new Set<string>()
    return raw
      .map(cleanHelper)
      .filter((h): h is SavedHelper => !!h && !seen.has(h.name.toLowerCase()) && !!seen.add(h.name.toLowerCase()))
      .slice(0, MAX_HELPERS)
  } catch {
    return []
  }
}

export function saveHelpers(helpers: readonly SavedHelper[]) {
  writeKey(storageKey(HELPERS_KEY), JSON.stringify(helpers.slice(0, MAX_HELPERS)))
}
