// Their own Google Calendar, read for a suggested answer — see [Listen mode]
// (docs/decisions/listen-mode.md#their-calendar).
//
// **Read-only, and only what a question asks for.** Nothing here is fetched on
// its own: the model answering a question is given `calendar_events` as a tool,
// and asks for the days and the words it needs — "this week", "the dentist" —
// when the question is about their plans and not otherwise. What it gets back is
// each event's title, when and where, and nothing else on it: no description, no
// guests, no attachments.
//
// **The access token is renewed by `/api/google-token`**, the one thing here
// that needs a server: Google gives a page an hour of access and renewing it
// takes a popup that a dwell cannot open. The refresh token stays on this
// device (`loadCalendarGrant`), and goes to the function only to be turned into
// another hour.
//
// **Nothing throws** — a calendar that cannot be read is an answer written
// without it, and every failure is a value.

import { reportFailure } from '../core/report'
import { loadCalendarGrant, saveCalendarGrant } from '../core/store'

/** What is asked of Google at sign-in, beside who somebody is. */
export const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly'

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

/** Whether Google said yes to the calendar, which a person can untick on its screen. */
export const grantsCalendar = (scope: string) => scope.split(/\s+/).includes(CALENDAR_SCOPE)

/** Whether this board may read the calendar at all. Asked before the tool is offered. */
export const canReadCalendar = (): boolean => loadCalendarGrant() !== null

/**
 * The access token in hand, and when it runs out — in memory only, and only
 * for the refresh token it came from, so a board signed out of and into another
 * account never reads the first one's.
 */
let held: { from: string; token: string; until: number } | null = null

/** A minute's grace, so a token is not used in the second it expires. */
const MARGIN_MS = 60_000

/**
 * An access token for the calendar, renewed when the last has run out, or null.
 *
 * **A refresh token Google refuses is forgotten** (`invalid_grant`): somebody
 * took the access back at Google, and asking again with it before every answer
 * would cost a round trip each time for a refusal each time.
 */
async function accessToken(): Promise<string | null> {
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
  summary?: string
  location?: string
  status?: string
  start?: { date?: string; dateTime?: string }
  end?: { date?: string; dateTime?: string }
}

/** "2026-11-19 10:00" off Google's "2026-11-19T10:00:00+00:00", given in the device's zone. */
const when = (dateTime: string) => dateTime.slice(0, 16).replace('T', ' ')

/** One event as one line: when, what, and where. Nothing else on it is read. */
function line(event: GoogleEvent): string | null {
  const title = (event.summary ?? '').replace(/\s+/g, ' ').trim() || '(no title)'
  const where = event.location ? ` — at ${event.location.replace(/\s+/g, ' ').trim()}` : ''
  if (event.start?.dateTime && event.end?.dateTime) {
    const sameDay = event.start.dateTime.slice(0, 10) === event.end.dateTime.slice(0, 10)
    const end = sameDay ? event.end.dateTime.slice(11, 16) : when(event.end.dateTime)
    return `${when(event.start.dateTime)} to ${end}: ${title}${where}`
  }
  if (event.start?.date) return `${event.start.date}, all day: ${title}${where}`
  return null
}

/**
 * What `calendar_events` answers: one event to a line, earliest first, or a
 * sentence saying why there is nothing — which the model reads, so it is written
 * to be read by one. **Never thrown, and never the event in the console.**
 */
export async function calendarEvents(input: { from?: unknown; to?: unknown; search?: unknown }): Promise<string> {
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
    fields: 'items(summary,location,status,start,end)',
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
    const lines = (body.items ?? [])
      .filter(event => event.status !== 'cancelled')
      .map(line)
      .filter((l): l is string => l !== null)
    return lines.length ? lines.join('\n') : 'Nothing in their calendar for those days.'
  } catch {
    reportFailure('calendar/events', 'Could not reach Google')
    return 'Their calendar could not be read just now.'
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
