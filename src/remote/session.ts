// **One remote help session**, as either page holds it — see
// docs/decisions/remote-help.md. The WebRTC connection, the data channel the
// two pages talk over, and the microphone, camera and screen as tracks on that
// same connection, negotiated again over the channel each time one goes on or
// off: "perfect negotiation", the helper's page the polite side, which gives
// way when both offer at once.
//
// Encrypted end to end by WebRTC itself (DTLS and SRTP): the site that
// introduced the two pages, and a relay that carries them where they cannot
// reach each other directly, pass packets neither can read.

import { MEDIA_KINDS, readMessage, type MediaKind, type Message } from './wire'

/** Each side says it is there this often, */
const PING_MS = 4000
/** and the session ends when the other has said nothing for this long. */
const QUIET_MS = 20_000

export interface SessionHandlers {
  /** The data channel opened: the two pages can talk. */
  onOpen(): void
  /** A message from the other page that is not about the connection itself. */
  onMessage(message: Message): void
  /** Something on or off changed, at either end. */
  onMedia(): void
  /** It ended, and why — in a sentence for the screen. */
  onClose(reason: string): void
}

/** Why a device refused, as somebody would want to hear it. */
function refusal(kind: MediaKind, err: unknown): string {
  const what = { mic: 'the microphone', camera: 'the camera', screen: 'sharing the screen' }[kind]
  const name = err instanceof Error ? err.name : ''
  if (name === 'NotAllowedError') {
    return kind === 'screen'
      ? 'Sharing the screen was not allowed. The browser starts it only from a click or a tap.'
      : `${what[0].toUpperCase()}${what.slice(1)} was not allowed. Check the browser’s permission for this site.`
  }
  if (name === 'NotReadableError') return `${what[0].toUpperCase()}${what.slice(1)} is in use by something else.`
  if (name === 'NotFoundError') return `There is no ${kind === 'mic' ? 'microphone' : 'camera'} here.`
  return `Could not start ${what}.`
}

/** Whether this browser can make the connection at all. */
export const canConnect = () => typeof RTCPeerConnection !== 'undefined'

/**
 * **Whether this browser can share its screen at all.** Not on Android, whose
 * browsers either have no screen capture or offer one that fails, and not in a
 * browser that has none — an iPad's or an iPhone's, every one of them Safari
 * underneath. Where it cannot, Share screen is not offered, and nor is control,
 * which is worked through a picture of the screen.
 */
export const canShareScreen = () =>
  !/Android/i.test(navigator.userAgent) && typeof navigator.mediaDevices?.getDisplayMedia === 'function'

/** What is said where it cannot. */
export const CANNOT_CONNECT = 'This browser cannot connect for remote help. Try Chrome, Edge, Safari or Firefox.'

/** What each kind asks the browser for. */
async function capture(kind: MediaKind): Promise<MediaStream> {
  if (kind === 'screen') {
    return navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 10 } },
      // The tab's own sound where the browser offers it — a voice from a linked
      // account plays in the page, so the helper hears what Peri says.
      audio: true,
      // Peri's own tab among the choices: the one the helper's clicks can land in.
      selfBrowserSurface: 'include',
      surfaceSwitching: 'include',
      systemAudio: 'include',
    } as DisplayMediaStreamOptions)
  }
  return navigator.mediaDevices.getUserMedia(
    kind === 'mic'
      ? { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }
      : { video: { width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 15 } } },
  )
}

export class Session {
  readonly pc: RTCPeerConnection
  private readonly polite: boolean
  private readonly handlers: SessionHandlers
  private channel: RTCDataChannel | null = null
  /** This side's tracks, by kind — a shared screen may bring its sound too. */
  readonly local: Record<MediaKind, MediaStreamTrack[]> = { mic: [], camera: [], screen: [] }
  private readonly senders: Record<MediaKind, RTCRtpSender[]> = { mic: [], camera: [], screen: [] }
  private readonly streams: Record<MediaKind, MediaStream | null> = { mic: null, camera: null, screen: null }
  private readonly remoteStreams = new Map<string, MediaStream>()
  private remoteOn: Record<MediaKind, boolean> = { mic: false, camera: false, screen: false }
  private remoteIds: Record<MediaKind, string> = { mic: '', camera: '', screen: '' }
  private makingOffer = false
  private ignoreOffer = false
  private heard = Date.now()
  private pinger: ReturnType<typeof setInterval> | null = null
  closed = false

  constructor(pc: RTCPeerConnection, { polite, handlers }: { polite: boolean; handlers: SessionHandlers }) {
    this.pc = pc
    this.polite = polite
    this.handlers = handlers
    pc.addEventListener('negotiationneeded', () => void this.offerAgain())
    pc.addEventListener('icecandidate', e => {
      if (e.candidate) this.send({ t: 'candidate', candidate: e.candidate.toJSON() })
    })
    pc.addEventListener('track', e => {
      const [stream] = e.streams
      if (!stream) return
      this.remoteStreams.set(stream.id, stream)
      e.track.addEventListener('unmute', () => this.handlers.onMedia())
      e.track.addEventListener('mute', () => this.handlers.onMedia())
      e.track.addEventListener('ended', () => this.handlers.onMedia())
      this.handlers.onMedia()
    })
    pc.addEventListener('connectionstatechange', () => {
      if (pc.connectionState === 'failed') this.close('The connection was lost.', false)
    })
  }

  /** The channel the two pages talk over: made by the user's Peri, received by the helper's page. */
  attach(channel: RTCDataChannel) {
    this.channel = channel
    channel.addEventListener('open', () => {
      this.heard = Date.now()
      this.pinger = setInterval(() => {
        if (Date.now() - this.heard > QUIET_MS) this.close('The other side stopped answering.', false)
        else this.send({ t: 'ping' })
      }, PING_MS)
      this.handlers.onOpen()
    })
    channel.addEventListener('message', e => void this.receive(e.data))
    channel.addEventListener('close', () => this.close('The session ended.', false))
  }

  get open(): boolean {
    return this.channel?.readyState === 'open' && !this.closed
  }

  send(message: Message) {
    if (this.channel?.readyState !== 'open') return
    try {
      this.channel.send(JSON.stringify(message))
    } catch {
      // Closing under it: the close handler says so.
    }
  }

  private async receive(raw: unknown) {
    const message = readMessage(raw)
    if (!message || this.closed) return
    this.heard = Date.now()
    switch (message.t) {
      case 'ping':
        return
      case 'bye':
        return this.close('They ended the session.', false)
      case 'sdp':
        return this.onDescription(message.description)
      case 'candidate':
        try {
          await this.pc.addIceCandidate(message.candidate)
        } catch {
          // A candidate for an offer this side ignored: nothing lost.
        }
        return
      case 'media':
        this.remoteOn = message.on
        this.remoteIds = message.ids
        return this.handlers.onMedia()
      default:
        return this.handlers.onMessage(message)
    }
  }

  private async offerAgain() {
    try {
      this.makingOffer = true
      await this.pc.setLocalDescription()
      if (this.pc.localDescription) this.send({ t: 'sdp', description: this.pc.localDescription.toJSON() })
    } catch {
      // Negotiation is tried again the next time anything changes.
    } finally {
      this.makingOffer = false
    }
  }

  private async onDescription(description: RTCSessionDescriptionInit) {
    try {
      const collision = description.type === 'offer' && (this.makingOffer || this.pc.signalingState !== 'stable')
      this.ignoreOffer = !this.polite && collision
      if (this.ignoreOffer) return
      await this.pc.setRemoteDescription(description)
      if (description.type === 'offer') {
        await this.pc.setLocalDescription()
        if (this.pc.localDescription) this.send({ t: 'sdp', description: this.pc.localDescription.toJSON() })
      }
    } catch {
      // As above.
    }
  }

  /** What the other side has on, of one kind: a stream to play, or null. */
  remote(kind: MediaKind): MediaStream | null {
    if (!this.remoteOn[kind]) return null
    const stream = this.remoteStreams.get(this.remoteIds[kind])
    return stream && stream.getTracks().some(t => t.readyState === 'live') ? stream : null
  }

  /** Whether this side has one kind on. */
  isOn(kind: MediaKind): boolean {
    return this.local[kind].length > 0
  }

  /** This side's camera, for its own small view. */
  ownCamera(): MediaStream | null {
    return this.local.camera.length ? new MediaStream(this.local.camera) : null
  }

  /** This side's shared screen, the video of it. */
  screenTrack(): MediaStreamTrack | null {
    return this.local.screen.find(t => t.kind === 'video') ?? null
  }

  /**
   * One kind on or off. Null when that went as asked, or the sentence saying
   * why it did not.
   */
  async toggle(kind: MediaKind): Promise<string | null> {
    if (this.closed) return null
    if (this.isOn(kind)) {
      this.stop(kind)
      this.tellMedia()
      this.handlers.onMedia()
      return null
    }
    let stream: MediaStream
    try {
      stream = await capture(kind)
    } catch (err) {
      return refusal(kind, err)
    }
    if (this.closed) {
      stream.getTracks().forEach(t => t.stop())
      return null
    }
    this.streams[kind] = stream
    this.local[kind] = stream.getTracks()
    for (const track of this.local[kind]) {
      // The browser's own Stop sharing, or a camera unplugged.
      track.addEventListener('ended', () => {
        if (this.local[kind].includes(track) && this.local[kind].every(t => t.readyState === 'ended')) {
          this.stop(kind)
          this.tellMedia()
          this.handlers.onMedia()
        }
      })
      this.senders[kind].push(this.pc.addTrack(track, stream))
    }
    this.tellMedia()
    this.handlers.onMedia()
    return null
  }

  private stop(kind: MediaKind) {
    for (const track of this.local[kind]) track.stop()
    for (const sender of this.senders[kind]) {
      try {
        this.pc.removeTrack(sender)
      } catch {
        // Closed already.
      }
    }
    this.local[kind] = []
    this.senders[kind] = []
    this.streams[kind] = null
  }

  private tellMedia() {
    this.send({
      t: 'media',
      on: { mic: this.isOn('mic'), camera: this.isOn('camera'), screen: this.isOn('screen') },
      ids: {
        mic: this.streams.mic?.id ?? '',
        camera: this.streams.camera?.id ?? '',
        screen: this.streams.screen?.id ?? '',
      },
    })
  }

  /** Ends it — telling the other side, unless it was the other side that went. */
  close(reason: string, tell = true) {
    if (this.closed) return
    if (tell) this.send({ t: 'bye' })
    this.closed = true
    if (this.pinger) clearInterval(this.pinger)
    for (const kind of MEDIA_KINDS) for (const track of this.local[kind]) track.stop()
    // A moment for the goodbye to leave before the channel under it closes.
    setTimeout(() => {
      this.channel?.close()
      this.pc.close()
    }, 100)
    this.handlers.onClose(reason)
  }
}

/** Waits for a connection to find its ways through, at most `ms`. */
export function gathered(pc: RTCPeerConnection, ms = 5000): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve()
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer)
      pc.removeEventListener('icegatheringstatechange', check)
      resolve()
    }
    const check = () => {
      if (pc.iceGatheringState === 'complete') done()
    }
    const timer = setTimeout(done, ms)
    pc.addEventListener('icegatheringstatechange', check)
  })
}
