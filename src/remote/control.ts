// **A helper with control, working the user's Peri** — see
// docs/decisions/remote-help.md. What arrives from the helper's page while they
// have control, done on this page: a click on whatever control is at that
// point, the caret put there in a box, keys typed into whatever has the caret,
// a scroll of whatever scrolls there. And a marker, so the user sees where the
// helper is pointing.
//
// **Only Peri.** A web page can act on itself and on nothing else on the
// computer, so the helper's clicks land here only while what is shared is
// Peri's own tab — told by the handle this page puts on itself
// (`sharesThisTab`), since otherwise a point on the helper's picture is a point
// on somebody's desktop that means nothing here. Keys go to whatever has the
// caret in Peri either way.
//
// **The user's own session controls are not the helper's to work**: the bar
// that says who is helping, ends the session and takes control back is marked
// `data-remote-own`, and a click landing on it does nothing.

import { deleteBack, insertText, isTextField, replaceRange, type TextField } from '../ui/typing'
import { caretIndexAt } from '../ui/caret'
import type { Message } from './wire'

/** What this page calls itself, to anything capturing it: so it knows a picture of itself. */
const OWN_HANDLE = `peri-${crypto.getRandomValues(new Uint32Array(2)).join('-')}`

interface CaptureHandleApi {
  setCaptureHandleConfig?: (config: { handle: string; exposeOrigin: boolean; permittedOrigins: string[] }) => void
}

/** Puts the handle on this page, for `sharesThisTab` to find. Chrome and Edge; elsewhere, nothing. */
export function offerCaptureHandle() {
  try {
    ;(navigator.mediaDevices as unknown as CaptureHandleApi | undefined)?.setCaptureHandleConfig?.({
      handle: OWN_HANDLE,
      exposeOrigin: false,
      permittedOrigins: [location.origin],
    })
  } catch {
    // Not offered: the helper's clicks simply cannot land, and their page says so.
  }
}

/** Whether a shared screen is a picture of this very page — the one case a point on it means a point here. */
export function sharesThisTab(track: MediaStreamTrack | null): boolean {
  if (!track || track.readyState !== 'live') return false
  const handle = (
    track as MediaStreamTrack & { getCaptureHandle?: () => { handle?: string } | null }
  ).getCaptureHandle?.()
  return handle?.handle === OWN_HANDLE
}

/** The things a click can mean, nearest first from where it landed. */
const ACTIONABLE =
  '[role="button"], [role="tab"], [role="option"], [role="checkbox"], [role="switch"], [role="menuitem"], button, a[href], summary, label'

/** The user's own controls for the session, which the helper's clicks never reach. */
const OWN = '[data-remote-own]'

const toViewport = (x: number, y: number) => ({ px: x * window.innerWidth, py: y * window.innerHeight })

let cursor: HTMLDivElement | null = null

/** The marker where the helper is pointing, with their name on it. */
export function showCursor(x: number, y: number, name: string) {
  if (!cursor) {
    cursor = document.createElement('div')
    cursor.className = 'remote-cursor'
    cursor.setAttribute('aria-hidden', 'true')
    cursor.append(document.createElement('span'))
    document.body.append(cursor)
  }
  const { px, py } = toViewport(x, y)
  cursor.style.transform = `translate(${px}px, ${py}px)`
  cursor.firstElementChild!.textContent = name
}

export function hideCursor() {
  cursor?.remove()
  cursor = null
}

/** A click at a point on the shared picture, done here. Whether it landed on anything. */
export function clickAt(x: number, y: number): boolean {
  const { px, py } = toViewport(x, y)
  const el = document.elementFromPoint(px, py)
  if (!el || el.closest(OWN)) return false
  if (isTextField(el)) {
    el.focus({ preventScroll: true })
    const at = caretIndexAt(el, px, py)
    if (at !== null) el.setSelectionRange(at, at)
    return true
  }
  const target = el.closest(ACTIONABLE) ?? el
  if (!(target instanceof HTMLElement)) return false
  target.click()
  return true
}

/** The nearest thing at a point that scrolls up and down. */
function scrollerAt(px: number, py: number): Element | null {
  for (let el = document.elementFromPoint(px, py); el; el = el.parentElement) {
    const style = getComputedStyle(el)
    if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight) return el
  }
  return document.scrollingElement
}

export function scrollAt(x: number, y: number, dy: number) {
  const { px, py } = toViewport(x, y)
  scrollerAt(px, py)?.scrollBy({ top: dy })
}

const focusedField = (): TextField | null => (isTextField(document.activeElement) ? document.activeElement : null)

/** A key the helper pressed, done in whatever has the caret here. */
export function pressKey(m: Extract<Message, { t: 'key' }>) {
  const field = focusedField()
  if (m.ctrl || m.meta) {
    // Of the shortcuts, only selecting everything: the rest are the browser's, on the helper's own page.
    if (field && m.key.toLowerCase() === 'a') field.select()
    return
  }
  if ([...m.key].length === 1) {
    if (field) insertText(field, m.key)
    return
  }
  if (field) {
    const from = field.selectionStart ?? field.value.length
    const to = field.selectionEnd ?? from
    const move = (at: number) => field.setSelectionRange(at, at)
    switch (m.key) {
      case 'Backspace':
        deleteBack(field)
        return
      case 'Delete':
        if (from !== to || from < field.value.length) replaceRange(field, from, Math.max(to, from + 1), '', from)
        return
      case 'ArrowLeft':
        move(from === to ? Math.max(0, from - 1) : from)
        return
      case 'ArrowRight':
        move(from === to ? Math.min(field.value.length, to + 1) : to)
        return
      case 'Home':
      case 'ArrowUp':
        move(0)
        return
      case 'End':
      case 'ArrowDown':
        move(field.value.length)
        return
    }
  }
  // Enter and Escape mean what Peri says they mean — Speak, Save, empty the
  // box, close a panel — so they go to whatever listens for them, as a key does.
  if (m.key === 'Enter' || m.key === 'Escape') {
    const init = { key: m.key, shiftKey: m.shift, altKey: m.alt, bubbles: true, cancelable: true }
    ;(document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', init))
  }
}

/** Text the helper pasted, typed in at the caret. */
export function typeText(text: string) {
  const field = focusedField()
  if (field) insertText(field, text)
}
