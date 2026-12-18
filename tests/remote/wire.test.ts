// What the helper's page may send down the data channel. **Everything arriving
// is somebody else's**, so it is read strictly: a message the wrong shape is
// nothing at all, never a click somewhere it did not mean.

import { describe, it, expect } from 'vitest'
import { MESSAGE_MAX, TEXT_MAX, readMessage } from '../../src/remote/wire'

const read = (m: unknown) => readMessage(JSON.stringify(m))

describe('a message from the other end', () => {
  it('reads each kind it knows', () => {
    expect(read({ t: 'ping' })).toEqual({ t: 'ping' })
    expect(read({ t: 'ask', extra: 'dropped' })).toEqual({ t: 'ask' })
    expect(read({ t: 'pointer', term: 3, x: 0.5, y: 1, click: true })).toEqual({
      t: 'pointer',
      term: 3,
      x: 0.5,
      y: 1,
      click: true,
    })
    expect(
      read({ t: 'key', term: 1, key: 'a', shift: false, ctrl: false, alt: false, meta: false }),
    ).toMatchObject({
      key: 'a',
    })
    expect(read({ t: 'scroll', term: 1, x: 0, y: 0, dy: -120 })).toMatchObject({ dy: -120 })
    expect(read({ t: 'state', holder: 'helper', term: 2, controllable: true, asking: false })).toMatchObject({
      holder: 'helper',
    })
  })

  it('is nothing at all when it is not the shape it says', () => {
    expect(readMessage('{not json')).toBeNull()
    expect(readMessage(42)).toBeNull()
    expect(read(null)).toBeNull()
    expect(read({ t: 'click-everything' })).toBeNull()
    // A point off the picture is no point.
    expect(read({ t: 'pointer', term: 1, x: 1.2, y: 0.5, click: true })).toBeNull()
    expect(read({ t: 'pointer', term: 1, x: -0.1, y: 0.5, click: true })).toBeNull()
    expect(read({ t: 'pointer', term: 1, x: 0.5, y: 0.5, click: 'yes' })).toBeNull()
    // A turn that is not a whole number cannot be checked against the one that is.
    expect(read({ t: 'pointer', term: 1.5, x: 0.5, y: 0.5, click: true })).toBeNull()
    expect(read({ t: 'pointer', x: 0.5, y: 0.5, click: true })).toBeNull()
    expect(read({ t: 'key', term: 1, key: '', shift: false, ctrl: false, alt: false, meta: false })).toBeNull()
    expect(
      read({ t: 'key', term: 1, key: 'a'.repeat(21), shift: false, ctrl: false, alt: false, meta: false }),
    ).toBeNull()
    expect(read({ t: 'key', term: 1, key: 'a', shift: false })).toBeNull()
    expect(read({ t: 'scroll', term: 1, x: 0, y: 0, dy: Infinity })).toBeNull()
    expect(read({ t: 'scroll', term: 1, x: 0, y: 0, dy: 1e6 })).toBeNull()
    expect(read({ t: 'state', holder: 'nobody', term: 1, controllable: true, asking: false })).toBeNull()
    expect(read({ t: 'sdp', description: { type: 'pranswer', sdp: '' } })).toBeNull()
  })

  it('refuses more than it would ever need', () => {
    expect(read({ t: 'text', term: 1, text: 'x'.repeat(TEXT_MAX) })).toMatchObject({ t: 'text' })
    expect(read({ t: 'text', term: 1, text: 'x'.repeat(TEXT_MAX + 1) })).toBeNull()
    expect(readMessage(' '.repeat(MESSAGE_MAX + 1))).toBeNull()
  })
})
