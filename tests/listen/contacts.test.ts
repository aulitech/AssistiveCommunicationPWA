// Their Google contacts: looked up by name for a suggested answer, and their
// names read into the contact list — what Google is asked, what comes back out,
// and none of anybody's details in the console.

import { describe, it, expect, beforeEach, vi } from 'vitest'
import { saveCalendarGrant } from '../../src/core/store'
import { warnings } from '../setup'

const CONTACTS = 'https://www.googleapis.com/auth/contacts.readonly'

const load = async () => {
  vi.resetModules()
  return import('../../src/listen/contacts')
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

/** The function and Google's People API, each answering as given. */
function services(people: (url: URL) => unknown) {
  const fetcher = vi.fn(async (url: string, _init?: RequestInit) =>
    url === '/api/google-token'
      ? json({ access_token: 'access', expires_in: 3599, scope: '' })
      : json(people(new URL(url))),
  )
  vi.stubGlobal('fetch', fetcher)
  const calls = (prefix: string) => fetcher.mock.calls.filter(([url]) => url.startsWith(prefix))
  return { fetcher, calls }
}

const sam = {
  names: [{ displayName: 'Sam Smith' }],
  emailAddresses: [{ value: 'Sam@Example.com' }],
  phoneNumbers: [{ value: '07700 900123' }],
  birthdays: [{ date: { month: 3, day: 4 } }],
}

beforeEach(() => {
  localStorage.clear()
  saveCalendarGrant({ refreshToken: 'refresh', scope: `openid ${CONTACTS}` })
})

describe('looking somebody up', () => {
  it('wakes the search once, then asks for the name with only what an answer needs', async () => {
    const { findContacts } = await load()
    const { calls } = services(() => ({ results: [{ person: sam }] }))
    const seen = new Map<string, string>()
    expect(await findContacts({ name: 'Sam' }, seen)).toBe(
      'Sam Smith — email Sam@Example.com — phone 07700 900123 — birthday 4 March',
    )
    await findContacts({ name: 'Sam' })
    const searches = calls('https://people.googleapis.com/v1/people:searchContacts').map(([url]) => new URL(url))
    expect(searches.map(u => u.searchParams.get('query'))).toEqual(['', 'Sam', 'Sam'])
    expect(searches[1].searchParams.get('readMask')).toBe('names,emailAddresses,phoneNumbers,birthdays')
    expect((calls('https://people')[1][1]!.headers as Record<string, string>).Authorization).toBe('Bearer access')
    // The only people an answer may then invite.
    expect([...seen]).toEqual([['sam@example.com', 'Sam Smith']])
  })

  it('says when nobody matches, in words the model can read', async () => {
    const { findContacts } = await load()
    services(() => ({}))
    expect(await findContacts({ name: 'Zed' })).toBe('Nobody called Zed in their contacts.')
  })

  it('asks nobody without the contacts allowed, or without a name', async () => {
    const { findContacts } = await load()
    const { fetcher } = services(() => ({}))
    expect(await findContacts({ name: '  ' })).toMatch(/give a name/i)
    saveCalendarGrant({ refreshToken: 'refresh', scope: 'openid https://www.googleapis.com/auth/calendar.events' })
    expect(await findContacts({ name: 'Sam' })).toMatch(/could not be read/i)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('puts nobody’s details in the console when Google fails', async () => {
    const { findContacts } = await load()
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        url === '/api/google-token'
          ? json({ access_token: 'access', expires_in: 3599, scope: '' })
          : json({ error: { message: 'Sam Smith' } }, 500),
      ),
    )
    expect(await findContacts({ name: 'Sam' })).toMatch(/could not be read/i)
    const said = warnings.join(' ')
    expect(said).toContain('contacts/search')
    expect(said).not.toMatch(/sam|access|refresh/i)
  })
})

describe('their names, for the contact list', () => {
  it('reads every page, each name once, A to Z', async () => {
    const { contactNames } = await load()
    const { calls } = services(url =>
      url.searchParams.get('pageToken') === 'two'
        ? { connections: [{ names: [{ displayName: 'Ada' }] }, { names: [{ displayName: 'Sam Smith' }] }] }
        : { connections: [sam, { names: [] }, { names: [{ displayName: 'Mum' }] }], nextPageToken: 'two' },
    )
    expect(await contactNames()).toEqual({ ok: true, names: ['Ada', 'Mum', 'Sam Smith'] })
    const pages = calls('https://people.googleapis.com/v1/people/me/connections').map(([url]) => new URL(url))
    expect(pages).toHaveLength(2)
    expect(pages[0].searchParams.get('personFields')).toBe('names')
  })

  it('says how to allow it where the contacts were not', async () => {
    const { contactNames } = await load()
    saveCalendarGrant({ refreshToken: 'refresh' })
    const { fetcher } = services(() => ({}))
    expect(await contactNames()).toEqual({ ok: false, error: expect.stringMatching(/sign in with Google again/i) })
    expect(fetcher).not.toHaveBeenCalled()
  })
})
