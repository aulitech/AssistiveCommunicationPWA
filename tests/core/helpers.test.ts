// The helpers remote help's invitation can be sent to: what is kept, held to a
// shape that cannot add a header or a second recipient to the address Mail or
// Messages is opened with, and kept under the board that is open.

import { describe, it, expect, beforeEach } from 'vitest'
import {
  cleanEmail,
  cleanHelper,
  cleanPhone,
  loadHelpers,
  MAX_HELPERS,
  saveHelpers,
  storageKey,
} from '../../src/core/store'
import { RESETTABLE_KEYS } from '../../src/core/store/keys'
import { emailLink, textLink } from '../../src/remote/send'

describe('a helper', () => {
  it('needs a name and somewhere to send to', () => {
    expect(cleanHelper({ name: ' Kim ', email: 'kim@example.com', phone: '' })).toEqual({
      name: 'Kim',
      email: 'kim@example.com',
      phone: '',
    })
    expect(cleanHelper({ name: 'Kim', email: '', phone: '' })).toBeNull()
    expect(cleanHelper({ name: '', email: 'kim@example.com' })).toBeNull()
    expect(cleanHelper('Kim')).toBeNull()
  })

  // Anything here goes straight into a mailto: address. A ? or an & would
  // start a query of its own — a cc, a different body — and a comma a second
  // recipient.
  it('has an email address that can carry nothing else in with it', () => {
    expect(cleanEmail('kim@example.com')).toBe('kim@example.com')
    for (const bad of [
      'kim@example.com?cc=eve@example.com',
      'kim@example.com&bcc=eve@example.com',
      'kim@example.com,eve@example.com',
      'kim',
      '@example.com',
      'kim@localhost',
      'javascript:alert(1)//@x.com',
    ]) {
      expect(cleanEmail(bad), bad).not.toMatch(/[?&]|,/)
    }
    expect(cleanEmail('kim@example.com?cc=eve@example.com')).toBe('')
    expect(cleanEmail('kim@localhost')).toBe('')
  })

  it('has a phone number as its digits, with a leading plus kept', () => {
    expect(cleanPhone('+1 (555) 123-4567')).toBe('+15551234567')
    expect(cleanPhone('555 123 4567')).toBe('5551234567')
    expect(cleanPhone('12')).toBe('')
    expect(cleanPhone('call me')).toBe('')
  })
})

describe('the helpers kept', () => {
  beforeEach(() => localStorage.clear())

  it('are kept and read back, each name once and no more than a row holds', () => {
    const many = Array.from({ length: MAX_HELPERS + 3 }, (_, i) => ({
      name: `H${i}`,
      email: `h${i}@x.org`,
      phone: '',
    }))
    saveHelpers(many)
    expect(loadHelpers()).toHaveLength(MAX_HELPERS)
    localStorage.setItem(
      storageKey('peri_helpers'),
      JSON.stringify([
        { name: 'Kim', email: 'kim@x.org' },
        { name: 'kim', phone: '5551234' },
        'junk',
        { name: 'Bo' },
      ]),
    )
    expect(loadHelpers()).toEqual([{ name: 'Kim', email: 'kim@x.org', phone: '' }])
  })

  it('are nobody when what is kept is not a list', () => {
    localStorage.setItem(storageKey('peri_helpers'), '{"not":"a list"}')
    expect(loadHelpers()).toEqual([])
    localStorage.setItem(storageKey('peri_helpers'), 'not json')
    expect(loadHelpers()).toEqual([])
  })

  it('go with a factory reset', () => {
    expect(RESETTABLE_KEYS).toContain('peri_helpers')
  })
})

describe('the addresses Mail and Messages are opened with', () => {
  it('carry the invitation whole, whatever is in it', () => {
    const text = 'Hello, it’s Sam & co. Open this: https://p.example/helper#abc?x=1'
    const mail = emailLink('kim@example.com', text)
    expect(mail.startsWith('mailto:kim@example.com?subject=')).toBe(true)
    expect(new URLSearchParams(mail.split('?').slice(1).join('?')).get('body')).toBe(text)
    expect(textLink('+15551234567', text)).toBe(`sms:+15551234567?&body=${encodeURIComponent(text)}`)
  })
})
