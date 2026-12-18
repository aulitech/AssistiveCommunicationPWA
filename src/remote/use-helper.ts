// **Remote help, on the helper's page** — `/helper#<code>`, see
// docs/decisions/remote-help.md. The invitation is read as the page opens, so
// it can say whom the helper is about to help; the helper says who they are,
// and their half of the connection goes back with their name. Then they wait
// to be let in, with the code both screens show in front of them to read out.
//
// Once in: the user's screen and camera to watch, their microphone to hear,
// this side's own microphone and camera, and control when the user gives it —
// the pointer, keys and scrolling sent over, each with the turn it was sent in.

import { useCallback, useEffect, useRef, useState } from 'react'
import { cleanCode, type Description, type IceServer } from '../core/invitation'
import * as client from './client'
import { matchingCode } from './sas'
import { canConnect, CANNOT_CONNECT, gathered, Session } from './session'
import type { Holder, MediaKind, Message } from './wire'

const POLL_MS = 1500
const CONNECT_MS = 30_000
/** An invitation made a moment before its offer: asked again this often, this many times. */
const LOOK_AGAIN_MS = 1000
const LOOKS = 10

export type HelperPhase =
  | { phase: 'looking' }
  /** The invitation, read: whom they would be helping. */
  | { phase: 'ready'; user: string }
  | { phase: 'joining'; user: string }
  /** Answered, and waiting on the user — `seen` once the user's Peri has the answer. */
  | { phase: 'waiting'; user: string; matching: string; seen: boolean }
  | { phase: 'connected'; user: string; matching: string }
  | { phase: 'ended'; reason: string }

export interface HelperView {
  state: HelperPhase
  holder: Holder
  /** Whether a click here lands there: what the user shares is Peri's own tab. */
  controllable: boolean
  asking: boolean
  mine: Record<'mic' | 'camera', boolean>
  ownCamera: MediaStream | null
  theirs: Record<MediaKind, MediaStream | null>
  join(name: string): void
  ask(): void
  give(): void
  end(): void
  toggle(kind: 'mic' | 'camera'): void
  pointer(x: number, y: number, click: boolean): void
  key(e: { key: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean }): void
  text(text: string): void
  scroll(x: number, y: number, dy: number): void
}

const NO_THEIRS = { mic: null, camera: null, screen: null }

export function useHelper({ hash, onNote }: { hash: string; onNote: (sentence: string) => void }): HelperView {
  const code = cleanCode(hash.replace(/^#/, ''))
  const [state, setState] = useState<HelperPhase>(() =>
    !code
      ? { phase: 'ended', reason: 'This link is not a whole invitation. Ask for a new one.' }
      : canConnect()
        ? { phase: 'looking' }
        : { phase: 'ended', reason: CANNOT_CONNECT },
  )
  const [turn, setTurn] = useState({ holder: 'user' as Holder, term: 0, controllable: false, asking: false })
  const [media, setMedia] = useState({
    mine: { mic: false, camera: false },
    ownCamera: null as MediaStream | null,
    theirs: NO_THEIRS as Record<MediaKind, MediaStream | null>,
  })
  const looked = useRef<{ offer: Description; iceServers: IceServer[]; user: string } | null>(null)
  const session = useRef<Session | null>(null)
  const termRef = useRef(0)

  // The invitation, read as the page opens.
  useEffect(() => {
    if (!code || !canConnect()) return
    let gone = false
    void (async () => {
      for (let i = 0; i < LOOKS && !gone; i++) {
        const found = await client.look(code)
        if (gone) return
        if (!found.ok) return setState({ phase: 'ended', reason: found.error })
        if (!found.waiting) {
          looked.current = { offer: found.offer, iceServers: found.iceServers, user: found.user }
          return setState({ phase: 'ready', user: found.user })
        }
        await new Promise(resolve => setTimeout(resolve, LOOK_AGAIN_MS))
      }
      if (!gone) setState({ phase: 'ended', reason: 'The invitation is not ready. Ask for a new link.' })
    })()
    return () => {
      gone = true
    }
  }, [code])

  const snapshot = useCallback((s: Session) => {
    setMedia({
      mine: { mic: s.isOn('mic'), camera: s.isOn('camera') },
      ownCamera: s.ownCamera(),
      theirs: s.closed
        ? NO_THEIRS
        : { mic: s.remote('mic'), camera: s.remote('camera'), screen: s.remote('screen') },
    })
  }, [])

  const join = useCallback(
    async (name: string) => {
      const found = looked.current
      if (!found || !code || session.current) return
      const user = found.user
      setState({ phase: 'joining', user })
      const pc = new RTCPeerConnection({ iceServers: found.iceServers })
      let matching = ''
      let poller: ReturnType<typeof setInterval> | null = null
      let timer: ReturnType<typeof setTimeout> | null = null
      const stop = () => {
        if (poller) clearInterval(poller)
        if (timer) clearTimeout(timer)
        poller = timer = null
      }
      const s = new Session(pc, {
        polite: true,
        handlers: {
          onOpen: () => {
            stop()
            setState({ phase: 'connected', user, matching })
          },
          onMessage: (m: Message) => {
            if (m.t !== 'state') return
            termRef.current = m.term
            setTurn({ holder: m.holder, term: m.term, controllable: m.controllable, asking: m.asking })
          },
          onMedia: () => snapshot(s),
          onClose: reason => {
            stop()
            snapshot(s)
            setState({ phase: 'ended', reason })
          },
        },
      })
      session.current = s
      pc.addEventListener('datachannel', e => s.attach(e.channel))
      let answer: Description
      try {
        await pc.setRemoteDescription(found.offer)
        await pc.setLocalDescription(await pc.createAnswer())
        await gathered(pc)
        answer = { type: 'answer', sdp: pc.localDescription?.sdp ?? '' }
      } catch {
        s.close('', false)
        return setState({ phase: 'ended', reason: 'This browser could not make a connection.' })
      }
      const sent = await client.answer(code, answer, name)
      if (!sent.ok) {
        s.close('', false)
        return setState({ phase: 'ended', reason: sent.error })
      }
      matching = (await matchingCode(found.offer.sdp, answer.sdp)) ?? ''
      setState({ phase: 'waiting', user, matching, seen: false })
      let goneAt = 0
      poller = setInterval(async () => {
        if (s.open || s.closed) return stop()
        const heard = await client.status(code)
        if (!heard.ok || s.open || s.closed) return
        if (heard.state === 'declined') {
          s.close('', false)
          stop()
          return setState({ phase: 'ended', reason: `${user || 'They'} did not let you in.` })
        }
        if (heard.state === 'seen') setState(st => (st.phase === 'waiting' ? { ...st, seen: true } : st))
        // Let in, or cancelled: a let-in connects within moments.
        if (heard.state === 'gone' && !goneAt) {
          goneAt = Date.now()
          timer = setTimeout(() => {
            if (!s.open) {
              s.close('', false)
              setState({ phase: 'ended', reason: 'The invitation ended before the two of you connected.' })
            }
          }, CONNECT_MS)
        }
      }, POLL_MS)
    },
    [code, snapshot],
  )

  const send = (message: Message) => session.current?.send(message)

  const pointer = useCallback((x: number, y: number, click: boolean) => {
    session.current?.send({ t: 'pointer', term: termRef.current, x, y, click })
  }, [])

  const key = useCallback(
    (e: { key: string; shiftKey: boolean; ctrlKey: boolean; altKey: boolean; metaKey: boolean }) => {
      session.current?.send({
        t: 'key',
        term: termRef.current,
        key: e.key,
        shift: e.shiftKey,
        ctrl: e.ctrlKey,
        alt: e.altKey,
        meta: e.metaKey,
      })
    },
    [],
  )

  const text = useCallback((value: string) => {
    session.current?.send({ t: 'text', term: termRef.current, text: value })
  }, [])

  const scroll = useCallback((x: number, y: number, dy: number) => {
    session.current?.send({ t: 'scroll', term: termRef.current, x, y, dy })
  }, [])

  const noteRef = useRef(onNote)
  useEffect(() => {
    noteRef.current = onNote
  }, [onNote])
  const toggle = useCallback(async (kind: 'mic' | 'camera') => {
    const problem = await session.current?.toggle(kind)
    if (problem) noteRef.current(problem)
  }, [])

  // Nothing left open once the page goes.
  useEffect(() => () => session.current?.close('', true), [])

  return {
    state,
    holder: turn.holder,
    controllable: turn.controllable,
    asking: turn.asking,
    mine: media.mine,
    ownCamera: media.ownCamera,
    theirs: media.theirs,
    join: name => void join(name),
    ask: () => send({ t: 'ask' }),
    give: () => send({ t: 'give' }),
    end: () => session.current?.close('You ended the session.'),
    toggle: kind => void toggle(kind),
    pointer,
    key,
    text,
    scroll,
  }
}
