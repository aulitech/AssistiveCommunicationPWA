// **Whose turn it is**, and what a message from the helper's page may do in it
// — see docs/decisions/remote-help.md. The one rule everything about control
// rests on, apart from the hook that holds it so it can be tested on its own.
//
// The user has control to begin with and whenever they take it back. Each time
// control changes hands the turn moves on (`term`), and anything the helper
// sent in a turn that has ended is dropped: a click already on its way when the
// user took control back must not land after they have.

import { clickAt, pressKey, scrollAt, showCursor, typeText } from './control'
import type { Holder, Message } from './wire'

export interface Turn {
  holder: Holder
  /** Moved on every time control changes hands. */
  term: number
  /** The helper has asked for control, and the user has not answered. */
  asking: boolean
  /** What is shared is Peri's own tab, so a point on it is a point here. */
  controllable: boolean
  /** The name the helper gave. */
  helper: string
}

/** What a message can do on this page — the real ones, or a test's. */
export interface Hands {
  pressKey: typeof pressKey
  typeText: typeof typeText
  scrollAt: typeof scrollAt
  showCursor: typeof showCursor
  clickAt: typeof clickAt
}

const PAGE: Hands = { pressKey, typeText, scrollAt, showCursor, clickAt }

/**
 * Does what a message from the helper may do, changing `turn` where it moves.
 * Answers `'tell'` when the helper's page has to hear where things stand now,
 * `'gave-back'` when they gave control back, and null otherwise.
 */
export function answerHelper(turn: Turn, m: Message, hands: Hands = PAGE): 'tell' | 'gave-back' | null {
  switch (m.t) {
    case 'ask':
      if (turn.holder === 'helper' || turn.asking) return null
      turn.asking = true
      return 'tell'
    case 'give':
      if (turn.holder !== 'helper') return null
      turn.holder = 'user'
      turn.term++
      return 'gave-back'
    case 'pointer':
    case 'key':
    case 'text':
    case 'scroll':
      // Not theirs, or sent in a turn that has ended.
      if (turn.holder !== 'helper' || m.term !== turn.term) return null
      if (m.t === 'key') hands.pressKey(m)
      else if (m.t === 'text') hands.typeText(m.text)
      // A point means a point here only while Peri's own tab is what is shared.
      else if (!turn.controllable) return null
      else if (m.t === 'scroll') hands.scrollAt(m.x, m.y, m.dy)
      else {
        hands.showCursor(m.x, m.y, turn.helper)
        if (m.click) hands.clickAt(m.x, m.y)
      }
      return null
    default:
      return null
  }
}
