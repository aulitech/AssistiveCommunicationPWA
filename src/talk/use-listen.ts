// Suggested answers: the other half of the conversation, answered.
//
// What somebody says to the person using Peri arrives in the message box like
// any other words — typed, pasted, or heard by the microphone at the caret
// (`talk/use-dictation.ts`). **The control after Speak asks about what the box
// holds**, and the answers land on the board as cells under a tab of their own.
// It asks only when it is rested on: nothing is sent because words arrived.
//
// **Two services, and each one failing costs only itself.** The microphone is
// the browser's; the suggested reply is the user's own Anthropic key. A refused
// microphone leaves the box as it was. A failed suggestion leaves the box and
// the board exactly as they were. Neither can stop somebody saying something.
//
// **A suggestion is never spoken.** The answers land on the board as cells to
// choose between; choosing one puts it in the message box in place of the
// question, and another chosen replaces it in turn — and it is said only when
// the person dwells on Speak, like any other message. See `listen/suggest.ts`
// for the whole of that argument.

import { useCallback, useEffect, useRef, useState } from 'react'
import { WAITING_MS } from '../listen/apology'
import { boardForReply, suggestReply } from '../listen/suggest'
import { type CalendarChange } from '../listen/calendar'
import {
  addReplyTurn,
  loadAnswers,
  loadReplyContext,
  REPLY_CONTEXT_MS,
  saveAnswers,
  saveReplyContext,
} from '../core/store'
import { type Phrase } from '../core/phrases'
import { suggestionPhrases } from './suggestions'

/**
 * What the control says, in a toast, when Anthropic turns the key away — a key
 * that will not work until it is changed, so the control goes until it is.
 */
export const KEY_REFUSED = 'Anthropic did not accept your API key. Check it in Settings, under Suggested answers.'

/** No answers, as one array: a fresh `[]` each render would re-run everything that watches them. */
const NONE: Phrase[] = []

export function useListen({
  language,
  replyKey,
  replyModel,
  phrases,
  onProblem,
  onWaiting,
}: {
  /** What the board is spoken as, which is also what the microphone listens for. */
  language: string
  /**
   * The key behind a suggested reply, passed in rather than read here so that
   * setting one up in Settings takes effect without a reload — the screen above
   * already holds it, because synchronizing sends it.
   */
  replyKey: string
  /** Which model writes the reply — see `REPLY_MODELS`. */
  replyModel: string
  /**
   * Every phrase on the board, which a reply prefers to be one of.
   *
   * **In the board's own order, never the order it is shown in.** The shown
   * order follows use, so it changes every time a phrase is said — which would
   * rebuild the cached board on nearly every question — and how often each one
   * is used is the one record Peri keeps that goes nowhere at all.
   */
  phrases: Phrase[]
  /** What went wrong, for the toast — the box and the board are left as they were. */
  onProblem: (problem: string) => void
  /**
   * A reply has been three seconds coming, which is a long silence with
   * somebody standing in front of you — see `listen/apology.ts`. Called once a
   * question, and only where the question is still the one being answered.
   *
   * **The screen says it rather than this hook**, which is the same division
   * every other sound in this app follows: nothing under `listen/` reaches the
   * synthesiser, and what is said aloud is the screen's business.
   */
  onWaiting?: () => void
}) {
  /**
   * Whether answers are on their way. The board shows a waiting line where they
   * will land, and none of the last ones meanwhile — see `suggestions` below.
   */
  const [asking, setAsking] = useState(false)
  /**
   * The most recent answers, as cells for the board.
   *
   * **Kept until newer ones replace them**, and nothing else takes them away —
   * not the box being emptied, not the question in it changing. Answers to a
   * question no longer on screen might be taken for answers to the one that is;
   * but clearing them cost the answers themselves, gone the moment the next
   * person spoke, when somebody may well have wanted to go back to one.
   * The screen shows none of them while newer ones are being asked for, which
   * is the moment that risk is real — see `offered` below.
   *
   * **And kept across Peri being closed and opened again**, under the day's
   * rules — see `loadAnswers`. Read once, here, as the screen opens, and only
   * with a key: answers belong to the key that paid for them, and go with it.
   */
  const [restored] = useState(() => (replyKey ? loadAnswers() : null))
  const [suggestions, setSuggestions] = useState<Phrase[]>(() =>
    restored ? suggestionPhrases(restored.replies, 0) : NONE,
  )
  /** When the answers on the board arrived, which is what their day is counted from. */
  const answeredAtRef = useRef(restored?.at ?? 0)
  /**
   * **The appointment each answer carries**, by its id — see `CHANGE_BRIEF` in
   * `listen/suggest.ts`. Only with the answers they came with: answers read back
   * after Peri is reopened are words alone, an appointment offered yesterday
   * being one nobody should be able to make by accident today.
   */
  const changesRef = useRef(new Map<string, CalendarChange>())
  /**
   * The appointments on answers that were chosen, against the words they were
   * chosen as — made when those words are said (`takeChanges`), and not
   * before. A ref, for the reason `askedForRef` is one.
   */
  const pendingRef = useRef<{ words: string; change: CalendarChange }[]>([])

  /**
   * A key Anthropic turned away when it was asked with, which is a key that will
   * not work until it is changed. Held against the key rather than as a flag, so
   * that setting another one — here, or on another device and synchronized —
   * lifts it without anything having to remember to.
   */
  const [refusedKey, setRefusedKey] = useState('')
  /** No key it can use, so nothing is offered — see `KEY_REFUSED`. */
  const locked = !replyKey || refusedKey === replyKey
  /**
   * Bumped by anything that makes an answer stale — asking again, the key
   * going. An answer that comes back for a question the user has moved on from
   * is dropped rather than written over what replaced it.
   */
  const askedRef = useRef(0)
  /**
   * The question the answers on screen were asked about.
   *
   * A ref rather than state, because what reads it is `chose`, and `chose`
   * reaches every memoised cell on the board — a callback that changed identity
   * with each question would re-render a couple of thousand of them for a value
   * none of them draws.
   */
  const askedForRef = useRef(restored?.question ?? '')

  /**
   * Answers to what the box holds, onto the board — asked by a rest on the
   * control after Speak, and by nothing else. A model reads a question in the
   * language it was asked in as well as in any other, so it goes as it is.
   */
  const ask = useCallback(
    async (asked: string) => {
      if (!asked || locked) return
      askedRef.current++
      const mine = askedRef.current
      // The answers already on the board stay put until these come back — see
      // `offered` for why they are not shown in the meantime — so a request that
      // fails leaves the most recent answers the most recent answers.
      setAsking(true)

      // Read at the moment of asking rather than held in state: a reply can be
      // several seconds out, and the day's window has to be the one that is true
      // when the question goes rather than when it was written.
      // The board is written out here rather than kept written out: most boards
      // never ask for a reply at all, and one that does asks once a question.
      // The board fills the silence while this is out — once, and only while
      // this is still the question being answered.
      const waited = setTimeout(() => {
        if (mine === askedRef.current) onWaiting?.()
      }, WAITING_MS)
      const result = await suggestReply(asked, language, replyModel, loadReplyContext(), boardForReply(phrases))
      clearTimeout(waited)
      if (mine !== askedRef.current) return
      setAsking(false)
      if (result.status === 'error' && result.refused) {
        // Nothing asking does will work until the key changes, so the control
        // goes and says why.
        setRefusedKey(replyKey)
        onProblem(KEY_REFUSED)
        return
      }
      if (result.status !== 'ok') return onProblem(result.error)

      // Named only now, alongside the answers that belong to it: a failed
      // request leaves the last answers on the board, and a choice among those
      // has to be written down against the question they answered.
      askedForRef.current = asked
      answeredAtRef.current = Date.now()
      const offered = suggestionPhrases(result.replies, mine, result.changes)
      changesRef.current = new Map(
        offered.flatMap((phrase, i) => (result.changes[i] ? [[phrase.id, result.changes[i]] as const] : [])),
      )
      setSuggestions(offered)
    },
    [language, replyModel, phrases, replyKey, locked, onProblem, onWaiting],
  )

  /**
   * One of the answers taken, which is the only thing worth remembering about
   * the exchange.
   *
   * **The one they chose, rather than the one the model put first.** Twenty
   * answers are not an exchange; what was said is. A question nobody answered
   * off the board leaves nothing behind at all, which is the honest record —
   * the old single reply was written down whether or not anybody said it, so a
   * conversation could carry on from words nobody had spoken.
   */
  const chose = useCallback((said: string, id?: string): CalendarChange | undefined => {
    // Read back rather than closed over, for the reason the sent list is: two
    // can land without a render in between.
    saveReplyContext(addReplyTurn(loadReplyContext(), askedForRef.current, said))
    const change = id === undefined ? undefined : changesRef.current.get(id)
    if (change)
      pendingRef.current = [...pendingRef.current.filter(p => p.change !== change), { words: said, change }]
    return change
  }, [])

  /**
   * **The appointments to make now these words are being said**: each on an
   * answer that was chosen and is still in them as it was chosen. Taken, so
   * saying it again makes nothing twice; an answer reworded before it was said
   * is not the answer that carried the change, and makes nothing at all.
   */
  const takeChanges = useCallback((words: string): CalendarChange[] => {
    const flat = (text: string) => text.replace(/\s+/g, ' ').trim()
    const said = flat(words)
    const due = pendingRef.current.filter(p => said.includes(flat(p.words)))
    pendingRef.current = pendingRef.current.filter(p => !due.includes(p))
    return due.map(p => p.change)
  }, [])

  /** One answer taken off the board in edit mode, where the bin forgets it. */
  const forgetSuggestion = useCallback((id: string) => {
    setSuggestions(list => list.filter(p => p.id !== id))
  }, [])

  /** All of them, with the rest of the day's conversation — see `forgetReplyContext`. */
  const forgetAnswers = useCallback(() => {
    changesRef.current = new Map()
    pendingRef.current = []
    setSuggestions(NONE)
  }, [])

  // Written down whenever they change — arriving, one binned, all forgotten —
  // as the words they were written in, against the question they answered.
  useEffect(() => {
    saveAnswers(
      suggestions.length
        ? { at: answeredAtRef.current, question: askedForRef.current, replies: suggestions.map(p => p.source) }
        : null,
    )
  }, [suggestions])

  // **Forgotten after the day, even on a board nobody reloads.** Reading them
  // back applies the day on the way in, but a tablet on a wheelchair mount can
  // stay open for a week, and "forgotten after a day" has to be true of the
  // screen as well as of what is stored.
  useEffect(() => {
    if (!suggestions.length) return
    const timer = setTimeout(forgetAnswers, answeredAtRef.current + REPLY_CONTEXT_MS - Date.now())
    return () => clearTimeout(timer)
  }, [suggestions, forgetAnswers])

  // And taken away with the key they belong to, however it went — removed in
  // Settings, or on another device and synchronized here. Storage is emptied
  // where the key is; this is the board catching up, during the render that
  // sees the key gone rather than in an effect after it, so there is no frame
  // in which answers stand on a board with no key behind them.
  const [keyedFor, setKeyedFor] = useState(replyKey)
  if (keyedFor !== replyKey) {
    setKeyedFor(replyKey)
    if (!replyKey) {
      setSuggestions(NONE)
      setAsking(false)
    }
  }
  // And whatever was being asked is let go: there is nothing to pay for it.
  useEffect(() => {
    if (!replyKey) askedRef.current++
  }, [replyKey])

  return {
    asking,
    /**
     * The answers on offer, as cells for the board: the most recent there are,
     * and **none while newer ones are being asked for**. Those seconds are the
     * one moment answers to the last question could be taken for answers to
     * this one, and the board shows the line saying new ones are coming instead
     * — which it could not do over twenty cells. Held back rather than thrown
     * away, so a request that fails puts them straight back.
     */
    suggestions: asking ? NONE : suggestions,
    chose,
    takeChanges,
    forgetSuggestion,
    forgetAnswers,
    /** Answers to these words — the control after Speak. */
    suggest: ask,
    /** Whether a key it can use has been set up: the control is drawn only then. */
    canSuggest: !locked,
  }
}

export type Listener = ReturnType<typeof useListen>
