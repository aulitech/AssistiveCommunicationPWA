// **Whose turn it is** — the rule everything about control rests on. A helper
// acts only while they hold control, only in the turn they were given it, and
// points and clicks only while Peri's own tab is what is shared.

import { describe, it, expect, vi, beforeEach } from 'vitest'
import { answerHelper, type Hands, type Turn } from '../../src/remote/turn'
import type { Message } from '../../src/remote/wire'

let hands: { [K in keyof Hands]: ReturnType<typeof vi.fn> }
const turn = (over: Partial<Turn> = {}): Turn => ({
  holder: 'helper',
  term: 4,
  asking: false,
  controllable: true,
  helper: 'Kim',
  ...over,
})
const answer = (t: Turn, m: Message) => answerHelper(t, m, hands as unknown as Hands)
const click = (term = 4): Message => ({ t: 'pointer', term, x: 0.5, y: 0.5, click: true })
const key = (term = 4): Message => ({
  t: 'key',
  term,
  key: 'a',
  shift: false,
  ctrl: false,
  alt: false,
  meta: false,
})

beforeEach(() => {
  hands = { pressKey: vi.fn(), typeText: vi.fn(), scrollAt: vi.fn(), showCursor: vi.fn(), clickAt: vi.fn() }
})

describe('a helper with control', () => {
  it('points, clicks, scrolls and types', () => {
    const t = turn()
    answer(t, click())
    answer(t, { t: 'pointer', term: 4, x: 0.2, y: 0.3, click: false })
    answer(t, { t: 'scroll', term: 4, x: 0.5, y: 0.5, dy: 100 })
    answer(t, key())
    answer(t, { t: 'text', term: 4, text: 'hello' })
    expect(hands.clickAt).toHaveBeenCalledTimes(1)
    expect(hands.showCursor).toHaveBeenCalledTimes(2)
    expect(hands.scrollAt).toHaveBeenCalledWith(0.5, 0.5, 100)
    expect(hands.pressKey).toHaveBeenCalledTimes(1)
    expect(hands.typeText).toHaveBeenCalledWith('hello')
  })

  it('does nothing without it', () => {
    const t = turn({ holder: 'user' })
    for (const m of [click(), key(), { t: 'text', term: 4, text: 'x' } as Message]) answer(t, m)
    answer(t, { t: 'scroll', term: 4, x: 0.5, y: 0.5, dy: 100 })
    expect(Object.values(hands).every(h => h.mock.calls.length === 0)).toBe(true)
  })

  /** A click already on its way when the user took control back must not land after they have. */
  it('does nothing with what was sent in a turn that has ended', () => {
    const t = turn({ term: 5 })
    answer(t, click(4))
    answer(t, key(4))
    expect(hands.clickAt).not.toHaveBeenCalled()
    expect(hands.pressKey).not.toHaveBeenCalled()
  })

  it('types but does not point while Peri’s own tab is not what is shared', () => {
    const t = turn({ controllable: false })
    answer(t, click())
    answer(t, { t: 'scroll', term: 4, x: 0.5, y: 0.5, dy: 100 })
    answer(t, key())
    expect(hands.clickAt).not.toHaveBeenCalled()
    expect(hands.showCursor).not.toHaveBeenCalled()
    expect(hands.scrollAt).not.toHaveBeenCalled()
    expect(hands.pressKey).toHaveBeenCalledTimes(1)
  })
})

describe('asking and giving back', () => {
  it('asks once, and only without control', () => {
    const t = turn({ holder: 'user' })
    expect(answer(t, { t: 'ask' })).toBe('tell')
    expect(t.asking).toBe(true)
    expect(answer(t, { t: 'ask' })).toBeNull()
    expect(answer(turn(), { t: 'ask' })).toBeNull()
  })

  it('gives control back, moving the turn on, and not what it does not hold', () => {
    const t = turn()
    expect(answer(t, { t: 'give' })).toBe('gave-back')
    expect(t).toMatchObject({ holder: 'user', term: 5 })
    expect(answer(t, { t: 'give' })).toBeNull()
    expect(t.term).toBe(5)
    answer(t, click(5))
    expect(hands.clickAt).not.toHaveBeenCalled()
  })

  it('cannot take control by saying so', () => {
    const t = turn({ holder: 'user' })
    answer(t, { t: 'state', holder: 'helper', term: 4, controllable: true, asking: false })
    expect(t.holder).toBe('user')
  })
})
