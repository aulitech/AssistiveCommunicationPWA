// Their Google Calendar, read for a suggested answer: what is asked of Google,
// what comes back out of it, the token renewed and forgotten, and none of an
// event ever reaching the console.

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { loadCalendarGrant, saveCalendarGrant } from '../../src/core/store'
import { warnings } from '../setup'

/** A fresh module, so the access token held in memory is never the last test's. */
const load = async () => {
  vi.resetModules()
  return import('../../src/listen/calendar')
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** The function and Google's calendar, each answering as given. */
function services(
  events: unknown = { items: [] },
  token: { body: unknown; status?: number } = { body: { access_token: 'access', expires_in: 3599, scope: '' } },
) {
  const fetcher = vi.fn(async (url: string, _init?: RequestInit) =>
    url === '/api/google-token'
      ? json(token.body, token.status)
      : url.startsWith('https://oauth2.googleapis.com/revoke')
        ? new Response('', { status: 200 })
        : json(events),
  )
  vi.stubGlobal('fetch', fetcher)
  const calls = (prefix: string) => fetcher.mock.calls.filter(([url]) => url.startsWith(prefix))
  return { fetcher, calls }
}

beforeEach(() => {
  localStorage.clear()
  saveCalendarGrant({ refreshToken: 'refresh' })
})

describe('whether it can be read', () => {
  it('is only with a grant', async () => {
    const { canReadCalendar } = await load()
    expect(canReadCalendar()).toBe(true)
    saveCalendarGrant(null)
    expect(canReadCalendar()).toBe(false)
  })
})

describe('looking at it', () => {
  it('asks Google for the days, with only when, what and where', async () => {
    const { calendarEvents } = await load()
    const { calls } = services()
    await calendarEvents({ from: '2026-11-18', to: '2026-11-20', search: 'dentist' })
    const [[url, init]] = calls('https://www.googleapis.com/calendar/v3/calendars/primary/events')
    const query = new URL(url).searchParams
    expect(new Date(query.get('timeMin')!)).toEqual(new Date(2026, 10, 18))
    // The last day is whole: up to the midnight after it.
    expect(new Date(query.get('timeMax')!)).toEqual(new Date(2026, 10, 21))
    expect(query.get('singleEvents')).toBe('true')
    expect(query.get('q')).toBe('dentist')
    expect(query.get('fields')).toBe('items(summary,location,status,start,end)')
    expect((init!.headers as Record<string, string>).Authorization).toBe('Bearer access')
  })

  it('answers one event to a line, and leaves out the cancelled', async () => {
    const { calendarEvents } = await load()
    services({
      items: [
        {
          summary: 'Dentist',
          location: 'Main St Clinic',
          start: { dateTime: '2026-11-19T10:00:00+00:00' },
          end: { dateTime: '2026-11-19T10:30:00+00:00' },
        },
        { summary: "Mum's birthday", start: { date: '2026-11-20' }, end: { date: '2026-11-21' } },
        {
          summary: 'Cancelled lunch',
          status: 'cancelled',
          start: { dateTime: '2026-11-19T12:00:00+00:00' },
          end: { dateTime: '2026-11-19T13:00:00+00:00' },
        },
      ],
    })
    expect(await calendarEvents({ from: '2026-11-18', to: '2026-11-20' })).toBe(
      "2026-11-19 10:00 to 10:30: Dentist — at Main St Clinic\n2026-11-20, all day: Mum's birthday",
    )
  })

  it('says when there is nothing, in words the model can read', async () => {
    const { calendarEvents } = await load()
    services({ items: [] })
    expect(await calendarEvents({ from: '2026-11-18', to: '2026-11-18' })).toMatch(/nothing in their calendar/i)
  })

  it.each([
    ['a day that is not one', { from: '2026-02-30', to: '2026-03-01' }, /YYYY-MM-DD/],
    ['words', { from: 'tomorrow', to: 'friday' }, /YYYY-MM-DD/],
    ['a last day before the first', { from: '2026-11-20', to: '2026-11-18' }, /before the first/],
    ['more than a quarter', { from: '2026-01-01', to: '2026-12-31' }, /92 days or fewer/],
  ])('refuses %s without asking Google', async (_, input, said) => {
    const { calendarEvents } = await load()
    const { fetcher } = services()
    expect(await calendarEvents(input)).toMatch(said)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('reads nothing without a grant, and asks nobody', async () => {
    const { calendarEvents } = await load()
    saveCalendarGrant(null)
    const { fetcher } = services()
    expect(await calendarEvents({ from: '2026-11-18', to: '2026-11-18' })).toMatch(/could not be read/i)
    expect(fetcher).not.toHaveBeenCalled()
  })

  // Never the words: an event is somebody's diary.
  it('puts none of an event in the console when Google fails', async () => {
    const { calendarEvents } = await load()
    const fetcher = vi.fn(async (url: string) =>
      url === '/api/google-token'
        ? json({ access_token: 'access', expires_in: 3599, scope: '' })
        : json({ error: { message: 'Dentist at Main St Clinic' } }, 500),
    )
    vi.stubGlobal('fetch', fetcher)
    expect(await calendarEvents({ from: '2026-11-18', to: '2026-11-18', search: 'dentist' })).toMatch(
      /could not be read/i,
    )
    const said = warnings.join(' ')
    expect(said).toContain('calendar/events')
    expect(said).not.toMatch(/dentist|refresh|access/i)
  })
})

describe('the access token', () => {
  it('is renewed with the refresh token, and held for the hour it lasts', async () => {
    const { calendarEvents } = await load()
    const { calls } = services()
    await calendarEvents({ from: '2026-11-18', to: '2026-11-18' })
    await calendarEvents({ from: '2026-11-19', to: '2026-11-19' })
    const renewals = calls('/api/google-token')
    expect(renewals).toHaveLength(1)
    expect(JSON.parse(String(renewals[0][1]!.body))).toEqual({ refresh_token: 'refresh' })
  })

  it('is not renewed for the first look after sign-in, which handed one over', async () => {
    const { calendarEvents, holdAccessToken } = await load()
    holdAccessToken('refresh', { access_token: 'from-sign-in', expires_in: 3599, scope: '' })
    const { calls } = services()
    await calendarEvents({ from: '2026-11-18', to: '2026-11-18' })
    expect(calls('/api/google-token')).toHaveLength(0)
  })

  // Somebody took the access back at Google: asking again with it before every
  // answer would be a round trip each time for a refusal each time.
  it('forgets a grant Google refuses', async () => {
    const { calendarEvents } = await load()
    services({ items: [] }, { body: { error: 'invalid_grant' }, status: 400 })
    expect(await calendarEvents({ from: '2026-11-18', to: '2026-11-18' })).toMatch(/could not be read/i)
    expect(loadCalendarGrant()).toBeNull()
  })

  it('keeps the grant through a refusal that is not one', async () => {
    const { calendarEvents } = await load()
    services({ items: [] }, { body: { error: 'unreachable' }, status: 502 })
    await calendarEvents({ from: '2026-11-18', to: '2026-11-18' })
    expect(loadCalendarGrant()).toEqual({ refreshToken: 'refresh' })
  })

  // The catch-all answers a missing function with the app's own page, at 200.
  it('refuses an answer that is not JSON', async () => {
    const { googleTokens } = await load()
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () => new Response('<!doctype html>', { status: 200, headers: { 'content-type': 'text/html' } }),
      ),
    )
    expect(await googleTokens({ refresh_token: 'r' })).toEqual({ ok: false, error: 'missing' })
  })
})

describe('disconnecting', () => {
  it('forgets the grant here and hands it back to Google', async () => {
    const { disconnectCalendar, canReadCalendar } = await load()
    const { calls } = services()
    await disconnectCalendar()
    expect(canReadCalendar()).toBe(false)
    const [[, init]] = calls('https://oauth2.googleapis.com/revoke')
    expect(new URLSearchParams(String(init!.body)).get('token')).toBe('refresh')
  })

  it('forgets it here even where Google cannot be reached', async () => {
    const { disconnectCalendar, canReadCalendar } = await load()
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('offline')
      }),
    )
    await disconnectCalendar()
    expect(canReadCalendar()).toBe(false)
  })
})
