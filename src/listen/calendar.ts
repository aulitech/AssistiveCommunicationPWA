// Their own Google Calendar, read for a suggested answer and changed by one
// that was said — see [Listen mode](docs/decisions/listen-mode.md#their-calendar).
//
// **Read only what a question asks for.** Nothing here is fetched on its own:
// the model answering a question is given `calendar_events` as a tool, and asks
// for the days and the words it needs — "this week", "the dentist" — when the
// question is about their plans and not otherwise. What it gets back is each
// event's title, when and where, and nothing else on it: no description, no
// guests, no attachments.
//
// **Changed only by an answer somebody said.** The model may put an
// appointment on an answer — one to add, or an event it read to move or cancel
// — and nothing happens to the calendar until that answer is chosen and Speak
// is dwelt on: `changeCalendar` is called from Speak and from nowhere else.
// What it may name is held to what it was shown — `readChange` — so an event
// it never read cannot be moved, and nobody it never looked up can be invited.
//
// **The access token is renewed by `/api/google-token`**, the one thing here
// that needs a server: Google gives a page an hour of access and renewing it
// takes a popup that a dwell cannot open. The refresh token stays on this
// device (`loadCalendarGrant`), and goes to the function only to be turned into
// another hour. Their contacts are read with the same token — `contacts.ts`.
//
// **Nothing throws** — a calendar that cannot be read is an answer written
// without it, and every failure is a value.

import { reportFailure } from '../core/report'
import { loadCalendarGrant, saveCalendarGrant } from '../core/store'

/** The calendar as it is asked for at sign-in: its events, to read and to change. */
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.events'
/** The calendar as it was asked for before an answer could change it: to read alone. */
export const CALENDAR_READ_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly'
/** Their contacts, to read. */
export const CONTACTS_SCOPE = 'https://www.googleapis.com/auth/contacts.readonly'

const TOKEN_ENDPOINT = '/api/google-token'
const EVENTS_ENDPOINT = 'https://www.googleapis.com/calendar/v3/calendars/primary/events'
const REVOKE_ENDPOINT = 'https://oauth2.googleapis.com/revoke'

/** The most days one look may cover — a quarter, which is any "when is…" anybody asks. */
export const MAX_DAYS = 92
/** The most events one look returns, which is a page the model can read in one go. */
export const MAX_EVENTS = 30

export interface GoogleTokens {
  access_token: string
  expires_in: number
  scope: string
  refresh_token?: string
}

export type TokenResult = { ok: true; tokens: GoogleTokens } | { ok: false; error: string }

/**
 * Ask the function for tokens — a sign-in code exchanged, or a refresh token
 * renewed.
 *
 * **An answer that is not JSON is refused**, for the reason `sync/client.ts`
 * refuses one: a function that is not there is not a 404 but the app's own page,
 * rewritten to it by the catch-all, with a 200 on it.
 */
export async function googleTokens(
  body: { code: string; redirect_uri: string } | { refresh_token: string },
): Promise<TokenResult> {
  let response: Response
  try {
    response = await fetch(TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch {
    return { ok: false, error: 'unreachable' }
  }
  if (!(response.headers.get('content-type') ?? '').includes('application/json'))
    return { ok: false, error: 'missing' }
  let answer: Partial<GoogleTokens> & { error?: unknown }
  try {
    answer = (await response.json()) as typeof answer
  } catch {
    return { ok: false, error: 'missing' }
  }
  if (!response.ok || typeof answer.access_token !== 'string')
    return { ok: false, error: typeof answer.error === 'string' ? answer.error : String(response.status) }
  return {
    ok: true,
    tokens: {
      access_token: answer.access_token,
      expires_in: typeof answer.expires_in === 'number' ? answer.expires_in : 3600,
      scope: typeof answer.scope === 'string' ? answer.scope : '',
      ...(typeof answer.refresh_token === 'string' ? { refresh_token: answer.refresh_token } : {}),
    },
  }
}

const scopesIn = (scope: string) => scope.split(/\s+/)

/**
 * Whether Google said yes to anything worth keeping a token for — the calendar
 * or the contacts, each of which a person can untick on its screen.
 */
export const grantsGoogle = (scope: string) =>
  scopesIn(scope).some(s => s === CALENDAR_SCOPE || s === CALENDAR_READ_SCOPE || s === CONTACTS_SCOPE)

/** What this device's grant allows — a grant from before it was written down read the calendar alone. */
function granted(): string[] {
  const grant = loadCalendarGrant()
  return grant ? scopesIn(grant.scope ?? CALENDAR_READ_SCOPE) : []
}

/** Whether this board may read the calendar at all. Asked before the tool is offered. */
export const canReadCalendar = (): boolean =>
  granted().some(s => s === CALENDAR_SCOPE || s === CALENDAR_READ_SCOPE)

/** Whether an answer may carry a change to the calendar. */
export const canChangeCalendar = (): boolean => granted().includes(CALENDAR_SCOPE)

/** Whether their contacts may be read. */
export const canReadContacts = (): boolean => granted().includes(CONTACTS_SCOPE)

/**
 * The access token in hand, and when it runs out — in memory only, and only
 * for the refresh token it came from, so a board signed out of and into another
 * account never reads the first one's.
 */
let held: { from: string; token: string; until: number } | null = null

/** A minute's grace, so a token is not used in the second it expires. */
const MARGIN_MS = 60_000

/**
 * An access token for the calendar and the contacts, renewed when the last has
 * run out, or null.
 *
 * **A refresh token Google refuses is forgotten** (`invalid_grant`): somebody
 * took the access back at Google, and asking again with it before every answer
 * would cost a round trip each time for a refusal each time.
 */
export async function accessToken(): Promise<string | null> {
  const grant = loadCalendarGrant()
  if (!grant) return null
  if (held && held.from === grant.refreshToken && Date.now() < held.until) return held.token
  const result = await googleTokens({ refresh_token: grant.refreshToken })
  if (!result.ok) {
    reportFailure('calendar/token', result.error)
    if (result.error === 'invalid_grant') saveCalendarGrant(null)
    return null
  }
  held = {
    from: grant.refreshToken,
    token: result.tokens.access_token,
    until: Date.now() + result.tokens.expires_in * 1000 - MARGIN_MS,
  }
  return held.token
}

/** An access token given at sign-in, so the first answer after it need not renew one. */
export function holdAccessToken(refreshToken: string, tokens: GoogleTokens) {
  held = {
    from: refreshToken,
    token: tokens.access_token,
    until: Date.now() + tokens.expires_in * 1000 - MARGIN_MS,
  }
}

const DAY = /^\d{4}-\d{2}-\d{2}$/

/** A day as the device's own midnight, or null for anything that is not one. */
function dayStart(value: unknown): Date | null {
  if (typeof value !== 'string' || !DAY.test(value)) return null
  const [y, m, d] = value.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null
}

interface GoogleEvent {
  id?: string
  summary?: string
  location?: string
  status?: string
  start?: { date?: string; dateTime?: string }
  end?: { date?: string; dateTime?: string }
}

/** "2026-11-19 10:00" off Google's "2026-11-19T10:00:00+00:00", given in the device's zone. */
const when = (dateTime: string) => dateTime.slice(0, 16).replace('T', ' ')

/** An event the model was shown, by its id — what a change may name, and how the change is described. */
export interface SeenEvent {
  title: string
  /** "2026-11-19 10:00", or "2026-11-20" for a day. */
  start: string
}

const titleOf = (event: GoogleEvent) => (event.summary ?? '').replace(/\s+/g, ' ').trim() || '(no title)'

/**
 * One event as one line: when, what, and where. Nothing else on it is read.
 * **With its id where it can be changed**, which is how an answer names the
 * event it moves or cancels; never said, being on no answer.
 */
function line(event: GoogleEvent, withId: boolean): string | null {
  const title = titleOf(event)
  const where = event.location ? ` — at ${event.location.replace(/\s+/g, ' ').trim()}` : ''
  const id = withId && event.id ? ` [event ${event.id}]` : ''
  if (event.start?.dateTime && event.end?.dateTime) {
    const sameDay = event.start.dateTime.slice(0, 10) === event.end.dateTime.slice(0, 10)
    const end = sameDay ? event.end.dateTime.slice(11, 16) : when(event.end.dateTime)
    return `${when(event.start.dateTime)} to ${end}: ${title}${where}${id}`
  }
  if (event.start?.date) return `${event.start.date}, all day: ${title}${where}${id}`
  return null
}

/**
 * What `calendar_events` answers: one event to a line, earliest first, or a
 * sentence saying why there is nothing — which the model reads, so it is written
 * to be read by one. **Never thrown, and never the event in the console.**
 *
 * `seen` collects every event shown, by id: the only events an answer may then
 * move or cancel.
 */
export async function calendarEvents(
  input: { from?: unknown; to?: unknown; search?: unknown },
  seen?: Map<string, SeenEvent>,
): Promise<string> {
  const from = dayStart(input.from)
  const to = dayStart(input.to)
  if (!from || !to) return 'Give from and to as days, written YYYY-MM-DD.'
  if (to < from) return 'The last day is before the first.'
  const end = new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1)
  if ((end.getTime() - from.getTime()) / 86_400_000 > MAX_DAYS)
    return `Look at ${MAX_DAYS} days or fewer at a time.`

  const token = await accessToken()
  if (!token) return 'Their calendar could not be read just now.'

  const query = new URLSearchParams({
    timeMin: from.toISOString(),
    timeMax: end.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: String(MAX_EVENTS),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    fields: 'items(id,summary,location,status,start,end)',
  })
  const search = typeof input.search === 'string' ? input.search.trim().slice(0, 100) : ''
  if (search) query.set('q', search)

  try {
    const response = await fetch(`${EVENTS_ENDPOINT}?${query}`, { headers: { Authorization: `Bearer ${token}` } })
    if (!response.ok) {
      reportFailure('calendar/events', `Google answered ${response.status}`)
      if (response.status === 401) held = null
      return 'Their calendar could not be read just now.'
    }
    const body = (await response.json()) as { items?: GoogleEvent[] }
    const changes = canChangeCalendar()
    const events = (body.items ?? []).filter(event => event.status !== 'cancelled')
    for (const event of events) {
      const start = event.start?.dateTime ? when(event.start.dateTime) : event.start?.date
      if (changes && event.id && start) seen?.set(event.id, { title: titleOf(event), start })
    }
    const lines = events.map(event => line(event, changes)).filter((l): l is string => l !== null)
    return lines.length ? lines.join('\n') : 'Nothing in their calendar for those days.'
  } catch {
    reportFailure('calendar/events', 'Could not reach Google')
    return 'Their calendar could not be read just now.'
  }
}

// ── An appointment on an answer ──────────────────────────────────────────────

/** Somebody to invite, as a contact they were looked up as. */
export interface Invitee {
  email: string
  name: string
}

/**
 * A change an answer carries, made when that answer is said. Times are the
 * device's own, written "2026-12-04T19:00", or "2026-12-04" for a whole day.
 * **What it names was read, not written by the model**: a moved or cancelled
 * event's title and time are the calendar's own, an invitee is a contact.
 */
export type CalendarChange =
  | { kind: 'add'; title: string; start: string; end: string; where?: string; invite?: Invitee[] }
  | { kind: 'move'; event: string; title: string; start: string; end: string }
  | { kind: 'cancel'; event: string; title: string; start: string }

/** The most days one appointment may run, which no answer to a question needs more of. */
const MAX_SPAN_DAYS = 31
/** The most people one appointment may invite. */
const MAX_INVITEES = 10

const STAMP = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/

/** A time as the device's own, or null for anything that is not one. */
function stamp(value: unknown): { at: Date; day: boolean } | null {
  if (typeof value !== 'string') return null
  const match = STAMP.exec(value)
  if (!match) return null
  const [y, mo, d, h = '0', mi = '0'] = match.slice(1).map(v => v ?? '0')
  const at = new Date(+y, +mo - 1, +d, +h, +mi)
  if (at.getFullYear() !== +y || at.getMonth() !== +mo - 1 || at.getDate() !== +d) return null
  if (+h > 23 || +mi > 59) return null
  return { at, day: match[4] === undefined }
}

/** A start and an end that make an appointment, or null. */
function span(start: unknown, end: unknown): { start: string; end: string } | null {
  const from = stamp(start)
  const to = stamp(end)
  if (!from || !to || from.day !== to.day) return null
  if (from.day ? to.at < from.at : to.at <= from.at) return null
  if ((to.at.getTime() - from.at.getTime()) / 86_400_000 > MAX_SPAN_DAYS) return null
  return { start: start as string, end: end as string }
}

const plain = (value: unknown, most: number) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, most) : ''

/**
 * The change an answer asks for, held to what the model was shown — or null,
 * and the answer is offered as words alone.
 *
 * - **Moving or cancelling names an event it read** (`events`), by id, and the
 *   title and time it is described by are the calendar's, not the model's.
 * - **Inviting names somebody it looked up** (`people`, by email): an address
 *   the model wrote itself is an email to a stranger.
 * - Times are days and times that exist, an end after its start, a month at
 *   the outside.
 */
export function readChange(
  raw: unknown,
  events: ReadonlyMap<string, SeenEvent>,
  people: ReadonlyMap<string, string>,
): CalendarChange | null {
  if (!raw || typeof raw !== 'object') return null
  const asked = raw as Record<string, unknown>
  if (asked.calendar === 'add') {
    const title = plain(asked.title, 200)
    const times = span(asked.start, asked.end)
    if (!title || !times) return null
    const invites = Array.isArray(asked.invite) ? asked.invite : []
    const invite: Invitee[] = []
    for (const email of invites) {
      const name = typeof email === 'string' ? people.get(email.toLowerCase()) : undefined
      if (name === undefined) return null
      invite.push({ email: (email as string).toLowerCase(), name })
    }
    if (invite.length > MAX_INVITEES) return null
    const where = plain(asked.where, 200)
    return { kind: 'add', title, ...times, ...(where && { where }), ...(invite.length && { invite }) }
  }
  const event = typeof asked.event === 'string' ? events.get(asked.event) : undefined
  if (!event) return null
  if (asked.calendar === 'cancel')
    return { kind: 'cancel', event: asked.event as string, title: event.title, start: event.start }
  if (asked.calendar === 'move') {
    const times = span(asked.start, asked.end)
    return times ? { kind: 'move', event: asked.event as string, title: event.title, ...times } : null
  }
  return null
}

/** "Fri 4 Dec, 19:00" — a time as somebody reads it on a cell. */
function spoken(value: string): string {
  const [day, time] = value.split(/[T ]/)
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(y, m - 1, d).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
  return time ? `${date}, ${time}` : date
}

/** From one time to another, the day once where it is the same day. */
function between(start: string, end: string): string {
  if (start.length > 10 && start.slice(0, 10) === end.slice(0, 10)) return `${spoken(start)} to ${end.slice(11)}`
  return start === end ? spoken(start) : `${spoken(start)} to ${spoken(end)}`
}

/**
 * What a change will do, in the words its cell shows under the answer — or,
 * `done`, what it did, in the line that says so.
 */
export function describeChange(change: CalendarChange, done = false): string {
  if (change.kind === 'add') {
    const where = change.where ? `, at ${change.where}` : ''
    const invite = change.invite?.length
      ? `, ${done ? 'invited' : 'inviting'} ${change.invite.map(p => p.name).join(', ')}`
      : ''
    return `${done ? 'Added' : 'Adds'} to your calendar: ${change.title}, ${between(change.start, change.end)}${where}${invite}`
  }
  if (change.kind === 'move')
    return `${done ? 'Moved' : 'Moves'} ${change.title} to ${between(change.start, change.end)}`
  return `${done ? 'Cancelled' : 'Cancels'} ${change.title}, ${spoken(change.start)}`
}

/** A time as Google takes it: the day alone, or the time in the device's zone. */
function googleTime(value: string, last = false) {
  if (value.length > 10)
    return { dateTime: `${value}:00`, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }
  if (!last) return { date: value }
  // Google's whole-day events end on the day after the last.
  const [y, m, d] = value.split('-').map(Number)
  const after = new Date(y, m - 1, d + 1)
  const pad = (n: number) => String(n).padStart(2, '0')
  return { date: `${after.getFullYear()}-${pad(after.getMonth() + 1)}-${pad(after.getDate())}` }
}

/**
 * **Make the change an answer carried**, once that answer has been said — and
 * from nowhere else. Anybody invited, or already on a moved or cancelled event,
 * is told by Google. True where Google took it.
 */
export async function changeCalendar(change: CalendarChange): Promise<boolean> {
  if (!canChangeCalendar()) return false
  const token = await accessToken()
  if (!token) return false
  const headers = { Authorization: `Bearer ${token}`, 'content-type': 'application/json' }
  const at = (id = '') => `${EVENTS_ENDPOINT}${id && `/${encodeURIComponent(id)}`}?sendUpdates=all`
  const request =
    change.kind === 'add'
      ? {
          url: at(),
          init: {
            method: 'POST',
            body: JSON.stringify({
              summary: change.title,
              ...(change.where && { location: change.where }),
              start: googleTime(change.start),
              end: googleTime(change.end, true),
              ...(change.invite && { attendees: change.invite.map(p => ({ email: p.email })) }),
            }),
          },
        }
      : change.kind === 'move'
        ? {
            url: at(change.event),
            init: {
              method: 'PATCH',
              body: JSON.stringify({ start: googleTime(change.start), end: googleTime(change.end, true) }),
            },
          }
        : { url: at(change.event), init: { method: 'DELETE' } }
  try {
    const response = await fetch(request.url, { ...request.init, headers })
    if (response.ok) return true
    reportFailure('calendar/change', `Google answered ${response.status}`)
    if (response.status === 401) held = null
    return false
  } catch {
    reportFailure('calendar/change', 'Could not reach Google')
    return false
  }
}

/**
 * Stop reading the calendar: the grant forgotten here, and handed back to
 * Google so it no longer works anywhere. Forgotten first, so a revoke that
 * cannot get through still leaves nothing on this device to use.
 */
export async function disconnectCalendar(): Promise<void> {
  const grant = loadCalendarGrant()
  saveCalendarGrant(null)
  held = null
  if (!grant) return
  try {
    await fetch(REVOKE_ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: grant.refreshToken }),
    })
  } catch {
    reportFailure('calendar/disconnect', 'Could not reach Google to take the access back')
  }
}
