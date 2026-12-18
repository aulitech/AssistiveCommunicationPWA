// Remote help through the screens: where it is offered, the setting that takes
// it away, and the helper's page at /helper. **jsdom has no WebRTC**, which is
// a real case — a browser without it — so these are mostly about what is said
// then, and that nothing is asked of the server for a connection that cannot be
// made. The connection itself is the browser tests' and the hand check's.

import { describe, it, expect, vi, afterEach } from 'vitest'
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
    expect($('.remote-panel')?.textContent).toMatch(/give them control/)
    click(button('Invite a helper'))
    expect($('.toast')?.textContent).toMatch(/cannot connect/)
    expect(fetched.mock.calls.some(([url]) => String(url).includes('/api/helper'))).toBe(false)
    // And it is ready to try again.
    expect(button('Invite a helper')).toBeDefined()
    fetched.mockRestore()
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
