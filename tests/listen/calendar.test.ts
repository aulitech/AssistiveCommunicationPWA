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
    expect(query.get('fields')).toBe('items(id,summary,location,status,start,end)')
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

const EVENTS = 'https://www.googleapis.com/auth/calendar.events'
const READ = 'https://www.googleapis.com/auth/calendar.readonly'
const CONTACTS = 'https://www.googleapis.com/auth/contacts.readonly'

describe('what the grant allows', () => {
  it.each([
    ['a grant from before it said', undefined, [true, false, false]],
    ['the calendar to read', `openid ${READ}`, [true, false, false]],
    ['the calendar to change', `openid ${EVENTS}`, [true, true, false]],
    ['the contacts alone', `openid ${CONTACTS}`, [false, false, true]],
    ['everything', `openid ${EVENTS} ${CONTACTS}`, [true, true, true]],
  ])('reads %s', async (_, scope, [read, change, contacts]) => {
    const { canReadCalendar, canChangeCalendar, canReadContacts } = await load()
    saveCalendarGrant(scope === undefined ? { refreshToken: 'refresh' } : { refreshToken: 'refresh', scope })
    expect([canReadCalendar(), canChangeCalendar(), canReadContacts()]).toEqual([read, change, contacts])
  })
})

describe('an event an answer could change', () => {
  const dentist = {
    id: 'ev1',
    summary: 'Dentist',
    start: { dateTime: '2026-11-19T10:00:00+00:00' },
    end: { dateTime: '2026-11-19T10:30:00+00:00' },
  }

  it('is shown with its id, and kept as seen, where the calendar can be changed', async () => {
    const { calendarEvents } = await load()
    saveCalendarGrant({ refreshToken: 'refresh', scope: EVENTS })
    services({ items: [dentist] })
    const seen = new Map()
    expect(await calendarEvents({ from: '2026-11-19', to: '2026-11-19' }, seen)).toBe(
      '2026-11-19 10:00 to 10:30: Dentist [event ev1]',
    )
    expect(seen.get('ev1')).toEqual({ title: 'Dentist', start: '2026-11-19 10:00' })
  })

  it('is shown without one where it can only be read', async () => {
    const { calendarEvents } = await load()
    services({ items: [dentist] })
    const seen = new Map()
    expect(await calendarEvents({ from: '2026-11-19', to: '2026-11-19' }, seen)).toBe(
      '2026-11-19 10:00 to 10:30: Dentist',
    )
    expect(seen.size).toBe(0)
  })
})

describe('the change an answer carries', () => {
  const events = new Map([['ev1', { title: 'Dentist', start: '2026-11-19 10:00' }]])
  const people = new Map([['sam@example.com', 'Sam Smith']])

  it('adds an appointment, inviting somebody it looked up', async () => {
    const { readChange } = await load()
    expect(
      readChange(
        {
          calendar: 'add',
          title: 'Dinner with Sam',
          start: '2026-12-04T19:00',
          end: '2026-12-04T21:00',
          where: 'The Crown',
          invite: ['Sam@Example.com'],
        },
        events,
        people,
      ),
    ).toEqual({
      kind: 'add',
      title: 'Dinner with Sam',
      start: '2026-12-04T19:00',
      end: '2026-12-04T21:00',
      where: 'The Crown',
      invite: [{ email: 'sam@example.com', name: 'Sam Smith' }],
    })
  })

  it('moves and cancels an event it read, described as the calendar has it', async () => {
    const { readChange } = await load()
    expect(
      readChange(
        { calendar: 'move', event: 'ev1', start: '2026-11-20T11:00', end: '2026-11-20T11:30' },
        events,
        people,
      ),
    ).toEqual({ kind: 'move', event: 'ev1', title: 'Dentist', start: '2026-11-20T11:00', end: '2026-11-20T11:30' })
    expect(readChange({ calendar: 'cancel', event: 'ev1', title: 'Something else' }, events, people)).toEqual({
      kind: 'cancel',
      event: 'ev1',
      title: 'Dentist',
      start: '2026-11-19 10:00',
    })
  })

  // What the model may name is what it was shown: an event it never read, or
  // an address it wrote itself, is refused rather than acted on.
  it.each([
    ['an event it never read', { calendar: 'cancel', event: 'made-up' }],
    [
      'somebody it never looked up',
      {
        calendar: 'add',
        title: 'Tea',
        start: '2026-12-04T15:00',
        end: '2026-12-04T16:00',
        invite: ['stranger@example.com'],
      },
    ],
    [
      'an end before its start',
      { calendar: 'add', title: 'Tea', start: '2026-12-04T15:00', end: '2026-12-04T14:00' },
    ],
    [
      'a day that is not one',
      { calendar: 'add', title: 'Tea', start: '2026-02-30T15:00', end: '2026-02-30T16:00' },
    ],
    ['a time and a day mixed', { calendar: 'add', title: 'Tea', start: '2026-12-04', end: '2026-12-04T16:00' }],
    ['more than a month', { calendar: 'add', title: 'Away', start: '2026-12-01', end: '2027-02-01' }],
    ['no title', { calendar: 'add', title: ' ', start: '2026-12-04T15:00', end: '2026-12-04T16:00' }],
    ['something else entirely', { calendar: 'delete-everything' }],
    ['not an object', 'add dinner'],
  ])('refuses %s', async (_, raw) => {
    const { readChange } = await load()
    expect(readChange(raw, events, people)).toBeNull()
  })

  it('is described on its cell, and again once it is done', async () => {
    const { describeChange } = await load()
    const add = {
      kind: 'add' as const,
      title: 'Dinner',
      start: '2026-12-04T19:00',
      end: '2026-12-04T21:00',
      invite: [{ email: 's@x', name: 'Sam' }],
    }
    expect(describeChange(add)).toBe('Adds to your calendar: Dinner, Fri 4 Dec, 19:00 to 21:00, inviting Sam')
    expect(describeChange(add, true)).toBe(
      'Added to your calendar: Dinner, Fri 4 Dec, 19:00 to 21:00, invited Sam',
    )
    expect(describeChange({ kind: 'cancel', event: 'e', title: 'Dentist', start: '2026-11-19 10:00' })).toBe(
      'Cancels Dentist, Thu 19 Nov, 10:00',
    )
    expect(describeChange({ kind: 'add', title: 'Away', start: '2026-12-04', end: '2026-12-06' })).toBe(
      'Adds to your calendar: Away, Fri 4 Dec to Sun 6 Dec',
    )
  })
})

describe('making a change', () => {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const changing = () => {
    saveCalendarGrant({ refreshToken: 'refresh', scope: EVENTS })
    return services()
  }
  const sentTo = (calls: ReturnType<typeof services>['calls']) => {
    const [[url, init]] = calls('https://www.googleapis.com/calendar/v3/calendars/primary/events')
    return { url, method: init!.method, body: init!.body ? JSON.parse(String(init!.body)) : undefined }
  }

  it('adds an appointment in the device’s zone, and Google tells whoever is invited', async () => {
    const { changeCalendar } = await load()
    const { calls } = changing()
    const done = await changeCalendar({
      kind: 'add',
      title: 'Dinner',
      start: '2026-12-04T19:00',
      end: '2026-12-04T21:00',
      where: 'The Crown',
      invite: [{ email: 'sam@example.com', name: 'Sam' }],
    })
    expect(done).toBe(true)
    const { url, method, body } = sentTo(calls)
    expect(method).toBe('POST')
    expect(new URL(url).searchParams.get('sendUpdates')).toBe('all')
    expect(body).toEqual({
      summary: 'Dinner',
      location: 'The Crown',
      start: { dateTime: '2026-12-04T19:00:00', timeZone: zone },
      end: { dateTime: '2026-12-04T21:00:00', timeZone: zone },
      attendees: [{ email: 'sam@example.com' }],
    })
  })

  it('ends a whole day on the day after, as Google counts it', async () => {
    const { changeCalendar } = await load()
    const { calls } = changing()
    await changeCalendar({ kind: 'add', title: 'Away', start: '2026-12-31', end: '2026-12-31' })
    expect(sentTo(calls).body).toMatchObject({ start: { date: '2026-12-31' }, end: { date: '2027-01-01' } })
  })

  it('moves an event, and cancels one', async () => {
    const { changeCalendar } = await load()
    const { calls } = changing()
    await changeCalendar({
      kind: 'move',
      event: 'ev/1',
      title: 'Dentist',
      start: '2026-11-20T11:00',
      end: '2026-11-20T11:30',
    })
    const moved = sentTo(calls)
    expect(moved.method).toBe('PATCH')
    expect(new URL(moved.url).pathname).toBe('/calendar/v3/calendars/primary/events/ev%2F1')
    expect(moved.body).toEqual({
      start: { dateTime: '2026-11-20T11:00:00', timeZone: zone },
      end: { dateTime: '2026-11-20T11:30:00', timeZone: zone },
    })

    const { changeCalendar: again } = await load()
    const { calls: second } = changing()
    await again({ kind: 'cancel', event: 'ev1', title: 'Dentist', start: '2026-11-19 10:00' })
    expect(sentTo(second).method).toBe('DELETE')
  })

  it('changes nothing where Google was only asked to let it read', async () => {
    const { changeCalendar } = await load()
    const { fetcher } = services()
    expect(
      await changeCalendar({ kind: 'cancel', event: 'ev1', title: 'Dentist', start: '2026-11-19 10:00' }),
    ).toBe(false)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('says it failed, with none of the appointment in the console', async () => {
    const { changeCalendar } = await load()
    saveCalendarGrant({ refreshToken: 'refresh', scope: EVENTS })
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url === '/api/google-token'
          ? json({ access_token: 'access', expires_in: 3599, scope: '' })
          : json({ error: { message: 'Dinner at The Crown' } }, 403),
      ),
    )
    expect(
      await changeCalendar({
        kind: 'add',
        title: 'Dinner',
        start: '2026-12-04T19:00',
        end: '2026-12-04T21:00',
        where: 'The Crown',
      }),
    ).toBe(false)
    const said = warnings.join(' ')
    expect(said).toContain('calendar/change')
    expect(said).not.toMatch(/dinner|crown|access|refresh/i)
  })
})
