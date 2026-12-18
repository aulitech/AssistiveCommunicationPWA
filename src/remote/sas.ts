// **The code both screens show**, so the user knows the helper they are
// letting in is the one they invited — see docs/decisions/remote-help.md.
//
// The helper's name is whatever they typed, and the site in between could
// swap either half of the connection for one of its own. What it cannot do is
// swap them without changing this: each half carries the fingerprint of the
// key its browser will encrypt with, and the code is worked out from the two
// together. Same code on both screens, same two browsers at the ends.

/** The key fingerprints in a session description, as `algorithm value`. */
export function fingerprints(sdp: string): string[] {
  return [...sdp.matchAll(/^a=fingerprint:(\S+)\s+(\S+)\s*$/gm)].map(
    m => `${m[1].toLowerCase()} ${m[2].toUpperCase()}`,
  )
}

/**
 * Six digits from the two halves' fingerprints, as `123 456` — the same
 * whichever end works it out, since the two are taken in sorted order. Null
 * when either half has none, which is not a connection worth letting in.
 */
export async function matchingCode(offerSdp: string, answerSdp: string): Promise<string | null> {
  const a = fingerprints(offerSdp)
  const b = fingerprints(answerSdp)
  if (a.length === 0 || b.length === 0) return null
  const joined = [[...new Set(a)].sort().join(','), [...new Set(b)].sort().join(',')].sort().join('|')
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(joined)))
  const number = ((hash[0] << 16) | (hash[1] << 8) | hash[2]) % 1_000_000
  const digits = String(number).padStart(6, '0')
  return `${digits.slice(0, 3)} ${digits.slice(3)}`
}
