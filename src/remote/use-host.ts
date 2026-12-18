// **Remote help, on the user's Peri** — see docs/decisions/remote-help.md.
//
// The user invites: an invitation is asked for, this page's half of the
// connection is left with it, and a link comes back to send to whoever is
// going to help. When the helper answers, the user sees the name they typed
// and the code both screens show, and lets them in or not. From then on the
// two pages talk directly.
//
// **The user has control, to begin with and whenever they take it back.** A
// helper asks for it; the user gives it, by a dwell like everything else; the
// user takes it back with one dwell at any time, and the helper may give it
// back. Each change of hands is a new turn (`term`), and anything the helper's
// page sent in an earlier turn is refused — so nothing the helper did just
// before control came back is done after it.
//
// Under control the helper can do anything the user can, speaking included:
// that was the decision, and the bar across the top says, the whole time,
// who has control and how to take it back.

import { useCallback, useEffect, useRef, useState } from 'react'
import { helperLink, type Description } from '../core/invitation'
import * as client from './client'
import { matchingCode } from './sas'
import { CANNOT_CONNECT, Session, canConnect, gathered } from './session'
import { hideCursor, offerCaptureHandle, sharesThisTab } from './control'
import { answerHelper, type Turn } from './turn'
import type { Holder, MediaKind, Message } from './wire'

/** Asking the site whether the helper has answered, this often. */
const POLL_MS = 1500
/** For the connection to open once the helper is let in. */
const CONNECT_MS = 30_000
/** Whether what is shared is still this tab, looked at this often while it is shared. */
const HANDLE_MS = 2000

export type HostPhase =
  | { phase: 'idle' }
  | { phase: 'inviting' }
  | { phase: 'invited'; link: string; expires: number }
  /** The helper has answered: the name they typed, and the code both screens show. */
  | { phase: 'asked'; helper: string; matching: string }
  | { phase: 'connecting'; helper: string }
  | { phase: 'connected'; helper: string; matching: string }

export interface Host {
  state: HostPhase
  /** Who has control. */
  holder: Holder
  /** The helper has asked for control, and the user has not answered. */
  asking: boolean
  /** Whether the helper's clicks can land: what is shared is this tab. */
  controllable: boolean
  /** What this side has on. */
  mine: Record<MediaKind, boolean>
  /** What the helper has on, to play. */
  theirs: { mic: MediaStream | null; camera: MediaStream | null }
  invite(): void
  cancel(): void
  allow(): void
  decline(): void
  end(): void
  toggle(kind: MediaKind): void
  /** Control to the helper — their ask answered, or offered unasked. */
  give(): void
  takeBack(): void
  /** Their ask answered no. */
  refuse(): void
}

interface Invitation {
  pc: RTCPeerConnection
  session: Session
  code: string
  secret: string
  offer: Description
  answer: Description | null
  poller: ReturnType<typeof setInterval> | null
  ender: ReturnType<typeof setTimeout> | null
}

const NONE = { mic: false, camera: false, screen: false }

export function useHost({ user, onNote }: { user: string; onNote: (sentence: string) => void }): Host {
  const [state, setState] = useState<HostPhase>({ phase: 'idle' })
  const [holder, setHolder] = useState<Holder>('user')
  const [asking, setAsking] = useState(false)
  const [controllable, setControllable] = useState(false)
  const [media, setMedia] = useState<{ mine: Host['mine']; theirs: Host['theirs'] }>({
    mine: NONE,
    theirs: { mic: null, camera: null },
  })

  const invitation = useRef<Invitation | null>(null)
  const session = useRef<Session | null>(null)
  // Read by the session's handlers, which outlive any one render.
  const turn = useRef<Turn>({ holder: 'user', term: 0, asking: false, controllable: false, helper: '' })
  /** The code shown when the helper was let in, kept for the bar. */
  const matchingNow = useRef('')
  /** Moved on by every reset, so an invitation still being made knows it was cancelled meanwhile. */
  const generation = useRef(0)
  const noteRef = useRef(onNote)
  useEffect(() => {
    noteRef.current = onNote
  }, [onNote])

  /** Tells the helper's page where things stand, and this page's own state. */
  const tell = useCallback(() => {
    const t = turn.current
    setHolder(t.holder)
    setAsking(t.asking)
    setControllable(t.controllable)
    if (t.holder !== 'helper') hideCursor()
    session.current?.send({
      t: 'state',
      holder: t.holder,
      term: t.term,
      controllable: t.controllable,
      asking: t.asking,
    })
  }, [])

  const stopPolling = (inv: Invitation | null) => {
    if (inv?.poller) clearInterval(inv.poller)
    if (inv?.ender) clearTimeout(inv.ender)
    if (inv) inv.poller = inv.ender = null
  }

  /** Back to nothing, saying why where there is a reason. */
  const reset = useCallback((reason?: string) => {
    generation.current += 1
    stopPolling(invitation.current)
    invitation.current = null
    session.current = null
    turn.current = { holder: 'user', term: turn.current.term + 1, asking: false, controllable: false, helper: '' }
    hideCursor()
    setHolder('user')
    setAsking(false)
    setControllable(false)
    setMedia({ mine: NONE, theirs: { mic: null, camera: null } })
    setState({ phase: 'idle' })
    if (reason) noteRef.current(reason)
  }, [])

  /** What the helper's page sends, done here if it is theirs to do — see `turn.ts`. */
  const onMessage = useCallback(
    (m: Message) => {
      const t = turn.current
      const answered = answerHelper(t, m)
      if (answered) tell()
      if (answered === 'gave-back') noteRef.current(`${t.helper} gave control back`)
    },
    [tell],
  )

  /** What is on at either end, for the screen. */
  const snapshot = useCallback((s: Session | null) => {
    setMedia(
      s && !s.closed
        ? {
            mine: { mic: s.isOn('mic'), camera: s.isOn('camera'), screen: s.isOn('screen') },
            theirs: { mic: s.remote('mic'), camera: s.remote('camera') },
          }
        : { mine: NONE, theirs: { mic: null, camera: null } },
    )
  }, [])

  /** Whether what is shared is this tab, told to the helper when it changes. */
  const checkHandle = useCallback(() => {
    const now = sharesThisTab(session.current?.screenTrack() ?? null)
    if (now !== turn.current.controllable) {
      turn.current.controllable = now
      tell()
    }
  }, [tell])

  const invite = useCallback(async () => {
    if (invitation.current || session.current) return
    // Nothing asked of the server for a connection this browser cannot make.
    if (!canConnect()) return reset(CANNOT_CONNECT)
    setState({ phase: 'inviting' })
    offerCaptureHandle()
    const mine = generation.current
    const made = await client.invite(user)
    if (generation.current !== mine) {
      // Cancelled while it was being made: the half the server has goes too.
      if (made.ok) void client.settle('cancel', made.code, made.secret)
      return
    }
    if (!made.ok) return reset(made.error)
    const pc = new RTCPeerConnection({ iceServers: made.iceServers })
    const sessionNow = new Session(pc, {
      polite: false,
      handlers: {
        onOpen: () => {
          if (session.current !== sessionNow) return
          stopPolling(invitation.current)
          const inv = invitation.current
          invitation.current = null
          setState(s =>
            s.phase === 'connecting'
              ? { phase: 'connected', helper: s.helper, matching: inv ? matchingNow.current : '' }
              : s,
          )
          tell()
        },
        onMessage: m => {
          if (session.current === sessionNow) onMessage(m)
        },
        onMedia: () => {
          if (session.current !== sessionNow) return
          snapshot(sessionNow)
          checkHandle()
        },
        onClose: reason => {
          if (session.current === sessionNow) reset(reason)
        },
      },
    })
    const channel = pc.createDataChannel('peri', { ordered: true })
    sessionNow.attach(channel)
    session.current = sessionNow
    try {
      await pc.setLocalDescription(await pc.createOffer())
      await gathered(pc)
    } catch {
      sessionNow.close('', false)
      return reset('Could not make an invitation. Try again.')
    }
    const offer = { type: 'offer' as const, sdp: pc.localDescription?.sdp ?? '' }
    const left = await client.offer(made.code, made.secret, offer)
    if (session.current !== sessionNow) {
      sessionNow.close('', false)
      void client.settle('cancel', made.code, made.secret)
      return
    }
    if (!left.ok) {
      sessionNow.close('', false)
      return reset(left.error)
    }
    const inv: Invitation = {
      pc,
      session: sessionNow,
      code: made.code,
      secret: made.secret,
      offer,
      answer: null,
      poller: null,
      ender: null,
    }
    invitation.current = inv
    setState({ phase: 'invited', link: helperLink(location.origin, made.code), expires: made.expires })
    inv.ender = setTimeout(
      () => {
        if (invitation.current !== inv || inv.answer) return
        sessionNow.close('', false)
        reset('The invitation ended unanswered')
      },
      Math.max(0, made.expires - Date.now()),
    )
    inv.poller = setInterval(async () => {
      if (invitation.current !== inv || inv.answer) return
      const waited = await client.wait(inv.code, inv.secret)
      if (invitation.current !== inv || inv.answer || !waited.ok) return
      if (waited.waiting) return
      stopPolling(inv)
      inv.answer = waited.answer
      const matching = await matchingCode(inv.offer.sdp, waited.answer.sdp)
      if (invitation.current !== inv) return
      if (!matching) {
        void client.settle('decline', inv.code, inv.secret)
        sessionNow.close('', false)
        return reset('Somebody answered with a connection that could not be checked, so they were not let in')
      }
      matchingNow.current = matching
      turn.current.helper = waited.helper
      setState({ phase: 'asked', helper: waited.helper, matching })
    }, POLL_MS)
  }, [user, reset, tell, onMessage, checkHandle, snapshot])

  const allow = useCallback(async () => {
    const inv = invitation.current
    if (!inv?.answer) return
    const helper = turn.current.helper
    setState({ phase: 'connecting', helper })
    void client.settle('allow', inv.code, inv.secret)
    try {
      await inv.pc.setRemoteDescription(inv.answer)
    } catch {
      inv.session.close('', false)
      return reset(`Could not connect to ${helper}. Send a new invitation.`)
    }
    inv.ender = setTimeout(() => {
      if (session.current === inv.session && !inv.session.open) {
        inv.session.close('', false)
        reset(`Could not connect to ${helper}. Send a new invitation.`)
      }
    }, CONNECT_MS)
  }, [reset])

  const decline = useCallback(() => {
    const inv = invitation.current
    if (!inv) return
    void client.settle('decline', inv.code, inv.secret)
    inv.session.close('', false)
    reset(`${turn.current.helper || 'They'} were not let in`)
  }, [reset])

  const cancel = useCallback(() => {
    const inv = invitation.current
    if (inv) {
      void client.settle('cancel', inv.code, inv.secret)
      inv.session.close('', false)
    } else session.current?.close('', false)
    reset('The invitation was cancelled')
  }, [reset])

  const end = useCallback(() => {
    session.current?.close('You ended the session.')
  }, [])

  const toggle = useCallback(
    async (kind: MediaKind) => {
      const s = session.current
      if (!s?.open) return
      const problem = await s.toggle(kind)
      if (problem) noteRef.current(problem)
      checkHandle()
    },
    [checkHandle],
  )

  const give = useCallback(() => {
    const t = turn.current
    if (!session.current?.open || t.holder === 'helper') return
    t.holder = 'helper'
    t.term++
    t.asking = false
    tell()
  }, [tell])

  const takeBack = useCallback(() => {
    const t = turn.current
    if (t.holder !== 'helper') return
    t.holder = 'user'
    t.term++
    tell()
  }, [tell])

  const refuse = useCallback(() => {
    turn.current.asking = false
    tell()
  }, [tell])

  // Whether what is shared is this tab can change without any track changing —
  // the browser's own control for sharing a different tab instead.
  const connected = state.phase === 'connected'
  useEffect(() => {
    if (!connected) return
    const timer = setInterval(checkHandle, HANDLE_MS)
    return () => clearInterval(timer)
  }, [connected, checkHandle])

  // Nothing may be left open once this screen is gone.
  useEffect(
    () => () => {
      const inv = invitation.current
      if (inv) void client.settle('cancel', inv.code, inv.secret)
      session.current?.close('', true)
      hideCursor()
    },
    [],
  )

  return {
    state,
    holder,
    asking,
    controllable,
    mine: media.mine,
    theirs: media.theirs,
    invite,
    cancel,
    allow,
    decline,
    end,
    toggle,
    give,
    takeBack,
    refuse,
  }
}
