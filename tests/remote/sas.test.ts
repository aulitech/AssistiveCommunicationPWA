// The code both screens show before a helper is let in: worked out from the two
// ends' own keys, so a server that swapped either half would change it.

import { describe, it, expect } from 'vitest'
import { fingerprints, matchingCode } from '../../src/remote/sas'

const sdp = (...prints: string[]) =>
  ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', ...prints.map(p => `a=fingerprint:sha-256 ${p}`), ''].join('\r\n')

const A = 'AA:BB:CC:01'
const B = 'DD:EE:FF:02'
const C = '11:22:33:03'

describe('the matching code', () => {
  it('reads every fingerprint in a description', () => {
    expect(fingerprints(sdp(A, 'aa:bb:cc:01'))).toEqual(['sha-256 AA:BB:CC:01', 'sha-256 AA:BB:CC:01'])
    expect(fingerprints('v=0\r\n')).toEqual([])
  })

  it('is six digits, and the same at either end', async () => {
    const code = await matchingCode(sdp(A), sdp(B))
    expect(code).toMatch(/^\d{3} \d{3}$/)
    expect(await matchingCode(sdp(A), sdp(B))).toBe(code)
    // Each side works it out with its own half first.
    expect(await matchingCode(sdp(B), sdp(A))).toBe(code)
  })

  it('changes when either half is not the one sent', async () => {
    const code = await matchingCode(sdp(A), sdp(B))
    expect(await matchingCode(sdp(C), sdp(B))).not.toBe(code)
    expect(await matchingCode(sdp(A), sdp(C))).not.toBe(code)
  })

  it('is nothing where a half has no fingerprint', async () => {
    expect(await matchingCode(sdp(), sdp(B))).toBeNull()
    expect(await matchingCode(sdp(A), sdp())).toBeNull()
  })
})
