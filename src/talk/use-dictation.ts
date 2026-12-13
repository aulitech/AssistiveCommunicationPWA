// The microphone: what is heard, typed at the caret.
//
// There was a box of its own for this once — a question line above the
// message, with its own clear and undo, its own caret and its own mode, and
// the board put into edit mode while it was open. All of it was a second place
// for words to be. Now the microphone is one more way of writing into the box
// somebody is already writing in, as Peri's own keyboard is: on, it types what
// it hears wherever the caret is; off, it stops. The words are then the
// message's like any other — corrected by hand, said by Speak, or asked about
// by the control after Speak (`talk/use-listen.ts`).
//
// **On until it is turned off.** A recogniser stops by itself at a long enough
// silence, and somebody dictating has not stopped because the room went quiet
// for a moment, so a session that ends while the microphone is on is followed
// by another. Each new one types at the caret as it then is.
//
// **Deaf while Peri speaks.** A microphone left open would write Peri's own
// voice into the box it was just said from. It stops as anything is said and
// starts again as it ends, if it is still on.
//
// **The words are revised as they come**, the recogniser guessing and then
// settling, so each session owns one stretch of the field and writes it again
// as the guess changes — `replaceRange`. If that stretch has been changed by
// hand meanwhile, what the session hears next goes in at the caret instead,
// and nothing it wrote already is written twice.

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { canListen, listen, NOTHING_HEARD } from '../listen/recognition'
import { isSpeaking, subscribeSpeaking } from '../voice/speech'
import { isTextField, replaceRange, type TextField } from '../ui/typing'

/**
 * Sessions that end this quickly having heard nothing, this many times
 * running, are a recogniser that cannot listen rather than a quiet room — and
 * starting it again for ever would be a loop with a microphone in it.
 */
const QUICK_END_MS = 1000
const QUICK_ENDS = 3

/** The stretch of a field the session now listening has written. */
interface Stretch {
  field: TextField
  from: number
  /** What it wrote there, to tell whether anybody has changed it since. */
  written: string
  /** How much of the session's words came before this stretch, and went somewhere else. */
  skip: number
}

/** Whether `text` begins a sentence after `before` — the start of the box, or after a full stop. */
const startsSentence = (before: string) => /(^|[.!?]\s*)$/.test(before.trimEnd()) || before.trim() === ''

/**
 * The words as they go in after `before`: a space between them and the word
 * before, and a capital where they start a sentence.
 */
function fit(before: string, words: string): string {
  if (!words) return ''
  const spaced = before && !/\s$/.test(before) ? ` ${words}` : words
  return startsSentence(before) ? spaced.replace(/\p{L}/u, c => c.toUpperCase()) : spaced
}

export function useDictation({
  boxRef,
  language,
  onProblem,
}: {
  /** The message box, where the words go when no field has the caret. */
  boxRef: RefObject<HTMLTextAreaElement | null>
  /** What the board is spoken as, which is what the microphone listens for. */
  language: string
  /** Why the microphone stopped, when it stopped for a reason — for the toast. */
  onProblem: (problem: string) => void
}) {
  const [on, setOn] = useState(false)
  /** Whether sound is actually coming in — later than `on`, and gone while Peri speaks. */
  const [hearing, setHearing] = useState(false)
  const onRef = useRef(false)
  const stopRef = useRef<(() => void) | null>(null)
  const stretchRef = useRef<Stretch | null>(null)
  const quickEnds = useRef(0)
  // Read when a session starts rather than closed over, so the language can
  // change without the microphone having to be turned off and on again.
  const languageRef = useRef(language)
  const problemRef = useRef(onProblem)
  useEffect(() => {
    languageRef.current = language
    problemRef.current = onProblem
  }, [language, onProblem])

  /** The field the caret is in, or the message box. */
  const target = useCallback((): TextField | null => {
    const at = document.activeElement
    if (isTextField(at)) return at
    return boxRef.current
  }, [boxRef])

  /** The session's words so far, written into its stretch — or a new one at the caret. */
  const write = useCallback(
    (said: string) => {
      let stretch = stretchRef.current
      const intact =
        stretch !== null &&
        document.contains(stretch.field) &&
        stretch.field.value.slice(stretch.from, stretch.from + stretch.written.length) === stretch.written
      if (!intact) {
        const field = target()
        if (!field) return
        const from = Math.min(field.selectionStart ?? field.value.length, field.selectionEnd ?? field.value.length)
        const to = Math.max(field.selectionStart ?? field.value.length, field.selectionEnd ?? field.value.length)
        // Whatever this session wrote before went somewhere that has since been
        // changed; it is not written again here.
        const skip = stretch ? stretch.skip + stretch.written.trim().length : 0
        if (from !== to) replaceRange(field, from, to, '', from)
        stretch = { field, from, written: '', skip }
      }
      const s = stretch!
      const words = fit(s.field.value.slice(0, s.from), said.slice(s.skip).trimStart())
      replaceRange(s.field, s.from, s.from + s.written.length, words, s.from + words.length)
      stretchRef.current = { ...s, written: words }
    },
    [target],
  )

  /** The session listening now, which every callback checks it still is. */
  const sessionRef = useRef<object | null>(null)

  const stopSession = useCallback(() => {
    const stop = stopRef.current
    sessionRef.current = null
    stopRef.current = null
    stretchRef.current = null
    setHearing(false)
    stop?.()
  }, [])

  /**
   * The next session is started from the end of the last one, through a ref:
   * a callback cannot name itself before it is declared.
   */
  const startRef = useRef<() => void>(() => {})

  const start = useCallback(() => {
    if (sessionRef.current || !onRef.current || isSpeaking()) return
    const began = Date.now()
    let heardAny = false
    const mine = {}
    sessionRef.current = mine
    stretchRef.current = null
    const stop = listen(languageRef.current, {
      onHeard: said => {
        if (sessionRef.current !== mine) return
        heardAny = true
        quickEnds.current = 0
        write(said)
      },
      onSound: sound => {
        if (sessionRef.current === mine) setHearing(sound)
      },
      onDone: error => {
        // Ended by `stopSession` — turned off, or Peri began speaking — which
        // has said everything there is to say already.
        if (sessionRef.current !== mine) return
        sessionRef.current = null
        stopRef.current = null
        stretchRef.current = null
        setHearing(false)
        if (!onRef.current) return
        if (error && error !== NOTHING_HEARD) {
          onRef.current = false
          setOn(false)
          problemRef.current(error)
          return
        }
        quickEnds.current = !heardAny && Date.now() - began < QUICK_END_MS ? quickEnds.current + 1 : 0
        if (quickEnds.current >= QUICK_ENDS) {
          quickEnds.current = 0
          onRef.current = false
          setOn(false)
          problemRef.current('The microphone stopped')
          return
        }
        startRef.current()
      },
    })
    // `listen` can finish before it returns — a browser that will not make a
    // recogniser — and the session is then over already.
    if (sessionRef.current === mine) stopRef.current = stop
  }, [write])

  useEffect(() => {
    startRef.current = start
  }, [start])

  const turnOff = useCallback(() => {
    onRef.current = false
    setOn(false)
    stopSession()
  }, [stopSession])

  const toggle = useCallback(() => {
    if (onRef.current) return turnOff()
    onRef.current = true
    quickEnds.current = 0
    setOn(true)
    start()
  }, [start, turnOff])

  // Deaf while anything is said, and listening again once it ends.
  useEffect(
    () =>
      subscribeSpeaking(speaking => {
        if (speaking) stopSession()
        else start()
      }),
    [start, stopSession],
  )

  // Nothing may be left listening once this screen is gone. A microphone held
  // open by a component nobody can see is the worst version of this feature.
  useEffect(() => turnOff, [turnOff])

  return {
    /** Whether the microphone is on — lit on its control. */
    on,
    hearing,
    toggle,
    /** Off, from anywhere — resting, the screen going. */
    turnOff,
    /** Whether this browser can listen at all. The control is not drawn if not. */
    available: canListen(),
  }
}

export type Dictation = ReturnType<typeof useDictation>
