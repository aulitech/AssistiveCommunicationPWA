// **Remote help, on the user's screen**, while a session is on — see
// docs/decisions/remote-help.md and `remote/use-host.ts`.
//
// A bar across the top says, the whole time, who is helping and who has
// control, and holds the user's own controls for the session: their
// microphone, camera and screen, control given or taken back, and the end of
// it. **It is the user's alone** (`data-remote-own`): a helper with control
// works the rest of Peri, never this, so nothing they do can keep the user from
// taking control back or ending it.
//
// Its two questions — let this helper in, give them control — are the bin's
// question (`AskFirst`): over everything, and deaf until the pointer has moved
// well away, since each arrives under a pointer resting on whatever it was
// resting on.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { holdDwells, useDwellControl } from '../ui/dwell'
import { useSettings } from '../ui/settings'
import { cx, dwellVar } from '../ui/style'
import { ControlIcon, CameraIcon, EndSessionIcon, MicIcon, ShareScreenIcon } from '../ui/icons'
import type { Host } from '../remote/use-host'
import { canShareScreen } from '../remote/session'
import { AskFirst } from './editors'

/** A control on the bar: a glyph and what it does, lit while it is on. */
function BarButton({
  label,
  icon,
  on,
  kind = 'plain',
  onActivate,
}: {
  label: string
  icon: React.ReactNode
  on?: boolean
  kind?: 'plain' | 'primary' | 'danger'
  onActivate: () => void
}) {
  const { settings } = useSettings()
  const { active, props } = useDwellControl(settings.actionDwellMs, onActivate)
  return (
    <div
      className={cx('panel-btn', 'remote-btn', kind, on && 'is-on', active && 'dwelling')}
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

/** Plays what the helper sends: their voice always, their camera in a corner while it is on. */
function TheirMedia({ host }: { host: Host }) {
  const audio = useRef<HTMLAudioElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const [blocked, setBlocked] = useState(false)
  const { mic, camera } = host.theirs
  useEffect(() => {
    const el = audio.current
    if (!el || el.srcObject === mic) return
    el.srcObject = mic
    if (mic)
      el.play().then(
        () => setBlocked(false),
        () => setBlocked(true),
      )
  }, [mic])
  useEffect(() => {
    const el = video.current
    if (!el || el.srcObject === camera) return
    el.srcObject = camera
    if (camera) void el.play().catch(() => {})
  }, [camera])
  // A browser that will not play sound before a press plays it once there is one.
  useEffect(() => {
    if (!blocked) return
    const retry = () =>
      audio.current?.play().then(
        () => setBlocked(false),
        () => {},
      )
    window.addEventListener('pointerdown', retry)
    return () => window.removeEventListener('pointerdown', retry)
  }, [blocked])
  // Its own microphone on lets a page play sound without a press, in Chrome.
  const micOn = host.mine.mic
  useEffect(() => {
    if (blocked && micOn)
      void audio.current?.play().then(
        () => setBlocked(false),
        () => {},
      )
  }, [blocked, micOn])
  return (
    <>
      <audio ref={audio} className="remote-audio" />
      <video ref={video} className="remote-camera" muted playsInline hidden={!camera} />
      {blocked && (
        <p className="remote-blocked">
          The browser is holding back {helperOf(host)}’s voice. Turn your microphone on, or click anywhere, to hear
          them.
        </p>
      )}
    </>
  )
}

const helperOf = (host: Host) =>
  host.state.phase === 'connected' || host.state.phase === 'connecting' || host.state.phase === 'asked'
    ? host.state.helper
    : 'the helper'

export function RemoteBar({ host }: { host: Host }) {
  const phase = host.state.phase
  const shown = phase === 'connecting' || phase === 'connected'
  const bar = useRef<HTMLDivElement>(null)
  // **Nothing may cover it**: a helper with control can open the menu or a
  // question, and Take control back has to stay in reach. So the bar stands
  // over everything, and everything that would cover it starts below it —
  // `data-remote` and `--remote-bar-height` on the page, read in remote.css.
  useLayoutEffect(() => {
    const el = bar.current
    if (!shown || !el) return
    const root = document.documentElement
    const measure = () => root.style.setProperty('--remote-bar-height', `${el.getBoundingClientRect().height}px`)
    measure()
    root.dataset.remote = 'on'
    const watcher = new ResizeObserver(measure)
    watcher.observe(el)
    return () => {
      watcher.disconnect()
      delete root.dataset.remote
      root.style.removeProperty('--remote-bar-height')
    }
  }, [shown])
  // **It moves the board when it comes and goes**, under a pointer that has not.
  useLayoutEffect(() => {
    if (shown) holdDwells()
    return () => {
      if (shown) holdDwells()
    }
  }, [shown])
  if (!shown) return null
  const helper = helperOf(host)
  const connected = host.state.phase === 'connected'
  const helperHas = host.holder === 'helper'
  const sharing = canShareScreen()
  return (
    <div ref={bar} className={cx('remote-bar', helperHas && 'helper-has-control')} data-remote-own role="status">
      <p className="remote-text">
        {!connected
          ? `Connecting to ${helper}…`
          : helperHas
            ? host.controllable
              ? `${helper} has control of Peri.`
              : `${helper} has control. Share Peri’s own tab for their clicks to reach it.`
            : `${helper} is helping.`}
      </p>
      {connected && (
        <div className="remote-actions">
          <BarButton
            label={host.mine.mic ? 'Microphone on' : 'Microphone off'}
            icon={<MicIcon />}
            on={host.mine.mic}
            onActivate={() => host.toggle('mic')}
          />
          <BarButton
            label={host.mine.camera ? 'Camera on' : 'Camera off'}
            icon={<CameraIcon />}
            on={host.mine.camera}
            onActivate={() => host.toggle('camera')}
          />
          {/* Neither where this browser cannot share its screen: control is
              worked through a picture of it. */}
          {sharing && (
            <BarButton
              label={host.mine.screen ? 'Stop sharing' : 'Share screen'}
              icon={<ShareScreenIcon />}
              on={host.mine.screen}
              onActivate={() => host.toggle('screen')}
            />
          )}
          {(sharing || helperHas) && (
            <BarButton
              label={helperHas ? 'Take control back' : 'Give control'}
              icon={<ControlIcon />}
              kind={helperHas ? 'primary' : 'plain'}
              onActivate={helperHas ? host.takeBack : host.give}
            />
          )}
          <BarButton label="End session" icon={<EndSessionIcon />} kind="danger" onActivate={host.end} />
        </div>
      )}
      <TheirMedia host={host} />
    </div>
  )
}

/** The two questions a session asks the user: let this helper in, and give them control. */
export function RemoteQuestions({ host, onLetIn }: { host: Host; onLetIn: () => void }) {
  if (host.state.phase === 'asked') {
    const { helper } = host.state
    return (
      <AskFirst
        title={`${helper} wants to help`}
        note="Let them in only if you invited them. They will see what you share, and nothing else until you give them control."
        keep="Not now"
        confirm="Let them in"
        kind="save"
        onConfirm={() => {
          onLetIn()
          void host.allow()
        }}
        onClose={host.decline}
      />
    )
  }
  if (host.state.phase === 'connected' && host.asking) {
    return (
      <AskFirst
        title={`${host.state.helper} asks for control`}
        note="They could then do anything in Peri that you can, speaking included. Take control back from the bar at the top at any time."
        keep="Keep control"
        confirm="Give control"
        kind="save"
        onConfirm={host.give}
        onClose={host.refuse}
      />
    )
  }
  return null
}
