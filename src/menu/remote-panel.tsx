// Menu → Remote help: inviting somebody elsewhere to help — see
// docs/decisions/remote-help.md. The session itself is held by the screen
// (`remote/use-host.ts`), since it goes on after this panel closes; this is
// where it starts, and where the link to send is.

import { useEffect, useState } from 'react'
import { PanelButton, ProseSections, ScrollPane } from '../ui/controls'
import type { Host } from '../remote/use-host'
import { canShareScreen } from '../remote/session'
import { SendInvitation } from './send-invitation'
import { deviceOf } from './cast'
import { faceTimeReason, faceTimeSections, usesFaceTime } from './facetime'

/** Minutes and seconds until `at`, as `9:41`. */
function left(at: number, now: number): string {
  const seconds = Math.max(0, Math.round((at - now) / 1000))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function RemotePanel({ host }: { host: Host }) {
  const device = deviceOf(navigator.userAgent, navigator.maxTouchPoints ?? 0)
  return usesFaceTime(device) ? <FaceTimeHelp device={device} /> : <Invitation host={host} />
}

/** On an iPad or an iPhone, which no web page can share the screen of: FaceTime's steps. */
function FaceTimeHelp({ device }: { device: 'ipad' | 'iphone' }) {
  return (
    <div className="help-panel remote-panel">
      <ScrollPane className="help-scroller" paneClassName="help-body">
        <div className="help-measure">
          <h2 className="help-title">Remote help</h2>
          <p className="help-text">{faceTimeReason(device)}</p>
          <ProseSections sections={faceTimeSections(device)} />
        </div>
      </ScrollPane>
    </div>
  )
}

function Invitation({ host }: { host: Host }) {
  const { state } = host
  const [now, setNow] = useState(() => Date.now())
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  const invited = state.phase === 'invited'
  useEffect(() => {
    if (!invited) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [invited])
  const link = state.phase === 'invited' ? state.link : ''
  const message = state.phase === 'invited' ? `${state.greeting} ${state.link}` : ''
  // A new link has not been copied yet.
  const [copiedFor, setCopiedFor] = useState(link)
  if (copiedFor !== link) {
    setCopiedFor(link)
    setCopied(null)
  }

  const copy = () =>
    void navigator.clipboard.writeText(message).then(
      () => setCopied('yes'),
      () => setCopied('no'),
    )

  return (
    <div className="help-panel remote-panel">
      <ScrollPane className="help-scroller" paneClassName="help-body">
        <div className="help-measure">
          <h2 className="help-title">Remote help</h2>
          <p className="help-text">
            {canShareScreen()
              ? 'Invite somebody to help from wherever they are: a family member, a therapist, whoever set Peri up. They open a link, and the two of you can hear and see each other, and they can see your screen once you share it. They can work Peri for you only once you give them control, and you can take it back at any time.'
              : 'Invite somebody to help from wherever they are: a family member, a therapist, whoever set Peri up. They open a link, and the two of you can hear and see each other. This browser cannot share its screen, so they cannot see it or work Peri for you.'}
          </p>

          {state.phase === 'idle' && (
            <div className="sync-actions">
              <PanelButton kind="primary" label="Invite a helper" onActivate={host.invite} />
            </div>
          )}

          {state.phase === 'inviting' && <p className="help-text">Making an invitation…</p>}

          {state.phase === 'invited' && (
            <>
              <p className="help-text">
                Send this to whoever is going to help, by message or email. The link works once, for the next{' '}
                {left(state.expires, now)}.
              </p>
              <div className="remote-invitation">
                <p>{state.greeting}</p>
                <p className="remote-link">{state.link}</p>
              </div>
              {copied === 'yes' && <p className="help-text">Copied. Paste it into a message to them.</p>}
              {copied === 'no' && (
                <p className="help-text">The browser would not copy it. Read the link out to them instead.</p>
              )}
              <div className="sync-actions">
                <PanelButton kind="primary" label="Copy the invitation" onActivate={copy} />
                <PanelButton kind="plain" label="Cancel the invitation" onActivate={host.cancel} />
              </div>
            </>
          )}

          {(state.phase === 'idle' || state.phase === 'inviting' || state.phase === 'invited') && (
            <SendInvitation
              invitation={message || null}
              making={state.phase === 'inviting'}
              invite={host.invite}
            />
          )}

          {state.phase === 'asked' && <p className="help-text">{state.helper} has answered.</p>}

          {(state.phase === 'connecting' || state.phase === 'connected') && (
            <>
              <p className="help-text">
                {state.phase === 'connected'
                  ? canShareScreen()
                    ? `${state.helper} is helping. Your microphone, camera, screen and control are on the bar at the top.`
                    : `${state.helper} is helping. Your microphone and camera are on the bar at the top.`
                  : `Connecting to ${state.helper}…`}
              </p>
              <div className="sync-actions">
                <PanelButton kind="danger" label="End the session" onActivate={host.end} />
              </div>
            </>
          )}
        </div>
      </ScrollPane>
    </div>
  )
}
