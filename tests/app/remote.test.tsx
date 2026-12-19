// Remote help through the screens: where it is offered, the setting that takes
// it away, and the helper's page at /helper. **jsdom has no WebRTC**, which is
// a real case — a browser without it — so these are mostly about what is said
// then, and that nothing is asked of the server for a connection that cannot be
// made. The connection itself is the browser tests' and the hand check's.

import { describe, it, expect, vi, afterEach, onTestFinished } from 'vitest'
import { $, $$, click, mount, renderApp } from './harness'

const openMenu = () => click($$('.icon-btn').find(b => (b.getAttribute('aria-label') ?? '').includes('menu')))
const nav = (label: string) => $$('.nav-item').find(n => n.getAttribute('aria-label') === label)
const button = (label: string) => $$('[role="button"]').find(b => b.getAttribute('aria-label') === label)

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('remote help', () => {
  it('is offered in the menu, after Cast', () => {
    renderApp()
    openMenu()
    const labels = $$('.nav-item').map(n => n.getAttribute('aria-label'))
    expect(labels.indexOf('Remote help')).toBe(labels.indexOf('Cast') + 1)
  })

  it('is not there at all once it is turned off in Settings', () => {
    renderApp()
    openMenu()
    click(nav('Settings'))
    const row = $$('.setting-row').find(r => r.textContent?.startsWith('Remote help'))!
    expect(row.textContent).toMatch(/one-time link/)
    click([...row.querySelectorAll('[role="button"]')].find(b => b.textContent === 'Take it away'))
    expect(row.textContent).toMatch(/nothing is sent/)
    click(button('Back'))
    expect(nav('Remote help')).toBeUndefined()
  })

  it('says so, and asks the server nothing, where the browser cannot connect', () => {
    const fetched = vi.spyOn(globalThis, 'fetch')
    renderApp()
    openMenu()
    click(nav('Remote help'))
    // jsdom can share no screen, which is a real case too.
    expect($('.remote-panel')?.textContent).toMatch(/cannot share its screen/)
    click(button('Invite a helper'))
    expect($('.toast')?.textContent).toMatch(/cannot connect/)
    expect(fetched.mock.calls.some(([url]) => String(url).includes('/api/helper'))).toBe(false)
    // And it is ready to try again.
    expect(button('Invite a helper')).toBeDefined()
    fetched.mockRestore()
  })
})

describe('remote help where the screen can be shared', () => {
  afterEach(() => void delete (navigator as { mediaDevices?: unknown }).mediaDevices)

  it('says the helper can see it and, given control, work Peri', () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: { getDisplayMedia: () => {} }, configurable: true })
    renderApp()
    openMenu()
    click(nav('Remote help'))
    expect($('.remote-panel')?.textContent).toMatch(/see your screen once you share it.*give them control/)
  })
})

// No web page on an iPad or an iPhone can share the screen, so Peri's session
// would give a helper a voice and a camera and nothing to see or work. There,
// the panel says how to do it on FaceTime, and invites nobody.
describe('remote help on an iPad', () => {
  const IPAD =
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'
  afterEach(() => vi.restoreAllMocks())

  it('is a FaceTime call, said as steps, with no invitation', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPAD)
    // jsdom has no maxTouchPoints at all, so it is given one for this test alone.
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true })
    onTestFinished(() => void delete (navigator as { maxTouchPoints?: number }).maxTouchPoints)
    renderApp()
    openMenu()
    click(nav('Remote help'))
    const panel = $('.remote-panel')!.textContent
    expect(panel).toMatch(/On an iPad, Apple lets only FaceTime share the screen/)
    expect(panel).toMatch(/Share My Screen/)
    expect(button('Invite a helper')).toBeUndefined()
  })

  it('is still an invitation on the Mac that says the same, with no touch', () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IPAD)
    renderApp()
    openMenu()
    click(nav('Remote help'))
    expect($('.remote-panel')!.textContent).not.toMatch(/FaceTime/)
    expect(button('Invite a helper')).toBeDefined()
  })
})

describe('the helper’s page', () => {
  it('opens at /helper without anybody signed in, and says what a browser without WebRTC cannot do', () => {
    window.history.replaceState(null, '', '/helper#abcdefghjk')
    mount()
    expect($('.helper-page h1')?.textContent).toBe('Peri remote help')
    expect($('.helper-page')?.textContent).toMatch(/cannot connect/)
    expect($('.signin-page')).toBeNull()
  })

  it('says a link that is not a whole invitation is not one', () => {
    window.history.replaceState(null, '', '/helper#abc')
    mount()
    expect($('.helper-page')?.textContent).toMatch(/not a whole invitation/)
  })
})
