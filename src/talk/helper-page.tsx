// **The helper's page**, opened from the link a user sends — `/helper#<code>`,
// see docs/decisions/remote-help.md and `remote/use-helper.ts`.
//
// It needs no account and no board: it says whom the helper is about to help,
// asks their name, and waits while the user decides.
// Once in, the user's shared screen fills it, with their camera beside it, and
// this side's own microphone and camera and the ask for control under it.
// **With control, the picture is Peri**: a click on it is a click there, the
// wheel scrolls there, and keys typed while it has the focus type there.

import { useCallback, useEffect, useRef, useState } from 'react'
import { DwellInput, PanelButton } from '../ui/controls'
import { useDwellControl } from '../ui/dwell'
import { useSettings } from '../ui/settings'
import { cx, dwellVar } from '../ui/style'
import { AppLogoIcon, CameraIcon, ControlIcon, EndSessionIcon, MicIcon } from '../ui/icons'
import { NAME_MAX } from '../core/invitation'
import { useHelper, type HelperView } from '../remote/use-helper'

/** Pointer moves sent at most this often: the marker on the user's screen needs no more. */
const MOVE_MS = 33

function Toggle({
  label,
  icon,
  on,
  kind = 'plain',
  disabled,
  onActivate,
}: {
  label: string
  icon: React.ReactNode
  on?: boolean
  kind?: 'plain' | 'primary' | 'danger'
  disabled?: boolean
  onActivate: () => void
}) {
  const { settings } = useSettings()
  const { active, props } = useDwellControl(settings.actionDwellMs, onActivate, { disabled })
  return (
    <div
      className={cx(
        'panel-btn',
        'remote-btn',
        kind,
        on && 'is-on',
        active && 'dwelling',
        disabled && 'is-disabled',
      )}
      style={dwellVar(settings.actionDwellMs)}
      role="button"
      aria-label={label}
      aria-pressed={on}
      {...props}
    >
      <div className="dwell-bar" key={active ? 'a' : 'i'} />
      <span className="remote-btn-icon">{icon}</span>
      <span className="remote-btn-label">{label}</span>
    </div>
  )
}

/** A stream into a media element, played as it arrives. */
function useStream<T extends HTMLMediaElement>(stream: MediaStream | null) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || el.srcObject === stream) return
    el.srcObject = stream
    if (stream) void el.play().catch(() => {})
  }, [stream])
  return ref
}

/**
 * Where on the picture a point is, as a fraction of the picture itself — not
 * of the element, which letterboxes it — or null off the picture.
 */
function pointOn(video: HTMLVideoElement, clientX: number, clientY: number): { x: number; y: number } | null {
  const box = video.getBoundingClientRect()
  const vw = video.videoWidth
  const vh = video.videoHeight
  if (!vw || !vh || !box.width || !box.height) return null
  const scale = Math.min(box.width / vw, box.height / vh)
  const width = vw * scale
  const height = vh * scale
  const left = box.left + (box.width - width) / 2
  const top = box.top + (box.height - height) / 2
  const x = (clientX - left) / width
  const y = (clientY - top) / height
  return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null
}

/** The user's screen, or their camera where nothing is shared — and, with control, Peri itself. */
function Stage({ view }: { view: HelperView }) {
  const shown = view.theirs.screen ?? view.theirs.camera
  const video = useStream<HTMLVideoElement>(shown)
  // Keys go to the caret in Peri whatever is shared; a point is a point there only on Peri's own tab.
  const typing = view.holder === 'helper'
  const working = typing && view.controllable && view.theirs.screen !== null
  const lastMove = useRef(0)

  const at = (e: { clientX: number; clientY: number }) =>
    video.current ? pointOn(video.current, e.clientX, e.clientY) : null

  // The wheel is the one that has to say it is not passive, to keep this page from scrolling too.
  useEffect(() => {
    const el = video.current
    if (!el || !working) return
    const onWheel = (e: WheelEvent) => {
      const p = video.current ? pointOn(video.current, e.clientX, e.clientY) : null
      if (!p) return
      e.preventDefault()
      view.scroll(p.x, p.y, Math.max(-4000, Math.min(4000, e.deltaY)))
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [working, view, video])

  return (
    <div
      className={cx('helper-stage', working && 'is-working')}
      // Focusable, so keys typed while it has the focus go to Peri.
      tabIndex={typing ? 0 : -1}
      onKeyDown={e => {
        if (!typing) return
        // A paste is the browser's to read; the paste event sends it.
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') return
        e.preventDefault()
        view.key(e)
      }}
      onPaste={e => {
        if (!typing) return
        e.preventDefault()
        const text = e.clipboardData.getData('text/plain')
        if (text) view.text(text.slice(0, 4000))
      }}
    >
      {shown ? (
        <video
          ref={video}
          className="helper-screen"
          playsInline
          // Their screen's own sound, where they shared it; their voice plays below.
          muted={!view.theirs.screen}
          onPointerMove={e => {
            if (!working || e.timeStamp - lastMove.current < MOVE_MS) return
            lastMove.current = e.timeStamp
            const p = at(e)
            if (p) view.pointer(p.x, p.y, false)
          }}
          onClick={e => {
            if (!typing) return
            // The keyboard comes here with any click, so keys go to Peri.
            ;(e.currentTarget.parentElement as HTMLElement | null)?.focus({ preventScroll: true })
            if (!working) return
            const p = at(e)
            if (p) view.pointer(p.x, p.y, true)
          }}
        />
      ) : (
        <p className="helper-waiting">
          Nothing shared yet. Ask them to share their screen, or turn their camera on.
        </p>
      )}
    </div>
  )
}

function Connected({ view, user }: { view: HelperView; user: string }) {
  const theirCamera = useStream<HTMLVideoElement>(view.theirs.screen ? view.theirs.camera : null)
  const theirVoice = useStream<HTMLAudioElement>(view.theirs.mic)
  const ownCamera = useStream<HTMLVideoElement>(view.ownCamera)
  const has = view.holder === 'helper'
  return (
    <div className="helper-session">
      <p className="helper-status" role="status">
        {has
          ? view.controllable
            ? `You have control of ${user}’s Peri. Click and type in the picture. ${user} can take it back at any time.`
            : `You have control, but ${user} is not sharing Peri’s own tab, so your clicks cannot reach it. Keys you type in the picture still go where their caret is.`
          : view.asking
            ? `Asked ${user} for control…`
            : view.theirs.screen
              ? `${user} has control. Ask for it to work Peri from here.`
              : `${user} is not sharing their screen.`}
      </p>
      <Stage view={view} />
      <div className="helper-side">
        <video
          ref={theirCamera}
          className="helper-their-camera"
          muted
          playsInline
          hidden={!(view.theirs.screen && view.theirs.camera)}
        />
        <video ref={ownCamera} className="helper-own-camera" muted playsInline hidden={!view.ownCamera} />
        <audio ref={theirVoice} />
      </div>
      <div className="remote-actions">
        <Toggle
          label={view.mine.mic ? 'Microphone on' : 'Microphone off'}
          icon={<MicIcon />}
          on={view.mine.mic}
          onActivate={() => view.toggle('mic')}
        />
        <Toggle
          label={view.mine.camera ? 'Camera on' : 'Camera off'}
          icon={<CameraIcon />}
          on={view.mine.camera}
          onActivate={() => view.toggle('camera')}
        />
        {/* Control is worked through the picture of their screen, so it is
            asked for only while there is one. */}
        {(has || view.theirs.screen) && (
          <Toggle
            label={has ? 'Give control back' : view.asking ? 'Asked for control' : 'Ask for control'}
            icon={<ControlIcon />}
            kind={has ? 'primary' : 'plain'}
            disabled={!has && view.asking}
            onActivate={has ? view.give : view.ask}
          />
        )}
        <Toggle label="End session" icon={<EndSessionIcon />} kind="danger" onActivate={view.end} />
      </div>
    </div>
  )
}

export function HelperPage() {
  const [note, setNote] = useState('')
  const view = useHelper({ hash: window.location.hash, onNote: setNote })
  const [name, setName] = useState('')
  const { state } = view
  const join = useCallback(() => {
    if (name.trim()) view.join(name.trim())
  }, [name, view])

  return (
    <main className="helper-page">
      <header className="helper-header">
        <span className="helper-logo" aria-hidden="true">
          <AppLogoIcon />
        </span>
        <h1>Peri remote help</h1>
      </header>

      {state.phase === 'looking' && <p className="help-text">Opening the invitation…</p>}

      {state.phase === 'ready' && (
        <div className="helper-join">
          <p className="help-text">
            {state.user || 'Somebody'} asked you to help with Peri. Say who you are, so they know whom they are
            letting in.
          </p>
          <label className="helper-name">
            <span>Your name</span>
            <DwellInput
              value={name}
              maxLength={NAME_MAX}
              autoComplete="name"
              onChange={e => setName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') join()
              }}
            />
          </label>
          <PanelButton kind="primary" label="Join" disabled={!name.trim()} onActivate={join} />
          <p className="help-text helper-fine">
            The two of you connect directly, encrypted. Peri’s site only introduces you, and keeps nothing of the
            session.
          </p>
        </div>
      )}

      {state.phase === 'joining' && <p className="help-text">Connecting…</p>}

      {state.phase === 'waiting' && (
        <div className="helper-join">
          <p className="help-text">
            {state.seen
              ? `${state.user} is deciding whether to let you in.`
              : `Waiting for ${state.user} to let you in.`}
          </p>
        </div>
      )}

      {state.phase === 'connected' && <Connected view={view} user={state.user} />}

      {state.phase === 'ended' && <p className="help-text">{state.reason}</p>}

      {note && (
        <p className="helper-note" role="alert">
          {note}
        </p>
      )}
    </main>
  )
}
