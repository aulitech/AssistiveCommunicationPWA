// What a helper with control does on the user's page. jsdom lays nothing out,
// so where a point lands is stood in for: `elementFromPoint` answers whatever
// the test says is there.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { clickAt, pressKey, typeText } from '../../src/remote/control'

let under: Element | null
const original = document.elementFromPoint

beforeEach(() => {
  document.body.innerHTML = ''
  under = null
  document.elementFromPoint = () => under
})
afterEach(() => {
  document.elementFromPoint = original
})

const key = (k: string, mods: Partial<Record<'shift' | 'ctrl' | 'alt' | 'meta', boolean>> = {}) =>
  pressKey({ t: 'key', term: 1, key: k, shift: false, ctrl: false, alt: false, meta: false, ...mods })

describe('a click from the helper', () => {
  it('works the control it lands in, from anything inside it', () => {
    document.body.innerHTML = '<div role="button" id="b"><span id="inner">Speak</span></div>'
    const clicked = vi.fn()
    document.getElementById('b')!.addEventListener('click', clicked)
    under = document.getElementById('inner')
    expect(clickAt(0.5, 0.5)).toBe(true)
    expect(clicked).toHaveBeenCalledTimes(1)
  })

  /**
   * **The user's own session controls are never the helper's**: taking control
   * back and ending the session have to stay out of their reach.
   */
  it('does nothing on the user’s own bar', () => {
    document.body.innerHTML = '<div data-remote-own><div role="button" id="b">Take control back</div></div>'
    const clicked = vi.fn()
    document.getElementById('b')!.addEventListener('click', clicked)
    under = document.getElementById('b')
    expect(clickAt(0.1, 0.1)).toBe(false)
    expect(clicked).not.toHaveBeenCalled()
  })

  it('puts the caret in a box it lands in', () => {
    document.body.innerHTML = '<textarea id="box">hello</textarea>'
    under = document.getElementById('box')
    clickAt(0.5, 0.5)
    expect(document.activeElement).toBe(under)
  })

  it('does nothing where there is nothing', () => {
    expect(clickAt(0.5, 0.5)).toBe(false)
  })
})

describe('keys from the helper', () => {
  let box: HTMLTextAreaElement
  beforeEach(() => {
    document.body.innerHTML = '<textarea id="box"></textarea>'
    box = document.getElementById('box') as HTMLTextAreaElement
    box.focus()
  })

  it('type into whatever has the caret, and edit it', () => {
    key('h')
    key('i')
    expect(box.value).toBe('hi')
    key('Backspace')
    expect(box.value).toBe('h')
    key('ArrowLeft')
    key('o')
    expect(box.value).toBe('oh')
    key('Delete')
    expect(box.value).toBe('o')
    typeText(' there')
    expect(box.value).toBe('o there')
  })

  it('take no shortcut but selecting everything', () => {
    box.value = 'words'
    box.setSelectionRange(5, 5)
    key('x', { ctrl: true })
    key('w', { meta: true })
    expect(box.value).toBe('words')
    key('a', { meta: true })
    expect([box.selectionStart, box.selectionEnd]).toEqual([0, 5])
  })

  it('send Enter and Escape on to whatever listens for them', () => {
    const heard = vi.fn((e: KeyboardEvent) => e.key)
    window.addEventListener('keydown', heard)
    key('Enter')
    key('Escape')
    window.removeEventListener('keydown', heard)
    expect(heard.mock.results.map(r => r.value)).toEqual(['Enter', 'Escape'])
  })

  it('type nothing with nothing to type into', () => {
    box.blur()
    key('a')
    typeText('words')
    expect(box.value).toBe('')
  })
})
