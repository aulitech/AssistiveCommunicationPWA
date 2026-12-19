// What is copied to invite a helper, and whether this browser can share its
// screen for them — the two small rules remote help's panel and bar stand on.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { invitationGreeting } from '../../src/core/invitation'
import { canShareScreen } from '../../src/remote/session'

describe('the invitation', () => {
  it('says who is asking and why, politely and briefly, before the link', () => {
    const said = invitationGreeting('Sam')
    expect(said).toBe(
      'Hello, it’s Sam. Would you help me with Peri, the app I talk with? Open this link to join me. It works once, for ten minutes:',
    )
    expect(said.length).toBeLessThan(160)
  })

  it('is unsigned with no name to sign it', () => {
    expect(invitationGreeting('')).toMatch(/^Hello\. Would you help me/)
  })
})

describe('sharing the screen', () => {
  const DESKTOP =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36'
  const ANDROID =
    'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36'
  // jsdom has no mediaDevices at all: given one with screen capture, for a test alone.
  const withCapture = () =>
    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getDisplayMedia: () => Promise.reject(new Error('not here')) },
      configurable: true,
    })
  afterEach(() => {
    vi.restoreAllMocks()
    delete (navigator as { mediaDevices?: unknown }).mediaDevices
  })

  it('is offered where the browser can capture the screen', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(DESKTOP)
    withCapture()
    expect(canShareScreen()).toBe(true)
  })

  it('is not, where it cannot', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(DESKTOP)
    expect(canShareScreen()).toBe(false)
  })

  // Android's browsers have no screen capture, or one that fails, whatever
  // they say they have.
  it('is not, on Android, even where the browser says it can', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ANDROID)
    withCapture()
    expect(canShareScreen()).toBe(false)
  })
})
