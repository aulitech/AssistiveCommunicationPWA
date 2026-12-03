// **Their Google Calendar, through the screens**: asked for on Google's own
// screen at sign-in and kept as that account's when Google sends somebody back,
// and said in Settings → Your calendar, which takes it back. What the model
// does with it is `listen/suggest.test.ts`; what Google is asked is
// `listen/calendar.test.ts`.

import { describe, it, expect, vi, afterEach } from 'vitest'
import { act } from '@testing-library/react'
import { $, $$, click, mount, settle } from './harness'
import { loadCalendarGrant, saveCalendarGrant } from '../../src/core/store'

const CALENDAR = 'https://www.googleapis.com/auth/calendar.readonly'

const json = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })

/** The function, Google's profile and its revoke, answering as they would. */
function services(scope: string) {
  const fetcher = vi.fn(async (url: string, _init?: RequestInit) => {
    if (url === '/api/google-token')
      return json({ access_token: 'access', expires_in: 3599, scope, refresh_token: 'refresh' })
    if (url.startsWith('https://www.googleapis.com/oauth2/v3/userinfo'))
      return json({ sub: '42', name: 'Ada Lovelace', email: 'ada@example.com' })
    return new Response('', { status: 200 })
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

/** Google sending somebody back to the page, the round trip's check in hand. */
let trip = 0
async function backFromGoogle(scope: string) {
  sessionStorage.setItem('peri_google_state', 'the-check')
  window.history.pushState(null, '', `/auth/google?code=code-${++trip}&state=the-check`)
  const fetcher = services(scope)
  mount()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(50)
  })
  return fetcher
}

afterEach(() => {
  window.history.replaceState(null, '', '/')
  sessionStorage.clear()
})

describe('coming back from Google', () => {
  it('opens the board signed in, with the calendar kept as this account’s', async () => {
    await backFromGoogle(`openid email profile ${CALENDAR}`)
    // Signing in opens Getting started where the board would be; the sign-in
    // page is gone either way.
    expect($('.signin-page, .signin'), 'still on the sign-in page').toBeNull()
    expect(JSON.parse(localStorage.getItem('dwellspeak_user')!)).toMatchObject({ provider: 'google', sub: '42' })
    expect(loadCalendarGrant()).toEqual({ refreshToken: 'refresh', scope: `openid email profile ${CALENDAR}` })
    expect(window.location.pathname + window.location.search).toBe('/')
  })

  it('keeps nothing where the calendar was unticked on Google’s screen', async () => {
    await backFromGoogle('openid email profile')
    expect(JSON.parse(localStorage.getItem('dwellspeak_user')!)).toMatchObject({ sub: '42' })
    expect(loadCalendarGrant()).toBeNull()
  })
})

describe('Settings → Your calendar and contacts', () => {
  const openSettings = () => {
    click($$('.icon-btn').find(b => (b.getAttribute('aria-label') ?? '').includes('menu')))
    click($$('.nav-item').find(n => n.getAttribute('aria-label') === 'Settings'))
  }
  const row = () =>
    [...document.body.querySelectorAll<HTMLElement>('.setting-row')].find(
      r => r.querySelector('.setting-label')?.textContent === 'Your calendar and contacts',
    )!
  const signIn = (provider: string) => {
    localStorage.setItem('dwellspeak_user', JSON.stringify({ name: 'Ada', email: 'a@b.c', provider, sub: '42' }))
    mount()
    settle()
  }

  it('says it is connected, and Disconnect takes it back here and at Google', async () => {
    signIn('google')
    saveCalendarGrant({ refreshToken: 'refresh' })
    const fetcher = services('')
    openSettings()
    expect(row().textContent).toContain('Connected')
    click(row().querySelector('[aria-label="Disconnect"]'))
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10)
    })
    expect(loadCalendarGrant()).toBeNull()
    expect(row().textContent).not.toContain('Connected')
    expect(row().textContent).toMatch(/sign in with Google again/i)
    expect(fetcher.mock.calls.some(([url]) => url.startsWith('https://oauth2.googleapis.com/revoke'))).toBe(true)
  })

  it('says how to have it, signed in with Google without it', () => {
    signIn('google')
    openSettings()
    expect(row().querySelector('[aria-label="Disconnect"]')).toBeNull()
    expect(row().textContent).toMatch(/sign in with Google again and say yes to the calendar/i)
  })

  it('says Google is the way to it, signed in any other way', () => {
    signIn('facebook')
    openSettings()
    expect(row().textContent).toMatch(/^Your calendar and contactsSign in with Google/)
  })
})
