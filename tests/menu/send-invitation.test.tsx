// Whom remote help's invitation goes to, and sending it: a saved helper or
// someone in their Google contacts, one dwell each, opening Mail or Messages
// with the invitation written. Peri sends nothing itself — what is watched
// here is the address handed to the device. The panel around it needs WebRTC
// to make an invitation, which jsdom has not, so the section is driven alone.

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { click, settle, writeIn } from '../app/harness'
import { SendInvitation } from '../../src/menu/send-invitation'
import { loadHelpers, saveHelpers } from '../../src/core/store'

const opened = vi.hoisted(() => vi.fn())
vi.mock('../../src/remote/send', async original => ({
  ...(await original<typeof import('../../src/remote/send')>()),
  openAddress: opened,
}))
const contacts = vi.hoisted(() => ({ readable: false, search: vi.fn() }))
vi.mock('../../src/listen/calendar', async original => ({
  ...(await original<typeof import('../../src/listen/calendar')>()),
  canReadContacts: () => contacts.readable,
}))
vi.mock('../../src/listen/contacts', async original => ({
  ...(await original<typeof import('../../src/listen/contacts')>()),
  searchContacts: contacts.search,
}))

const INVITATION =
  'Hello, it’s Sam. Would you help me with Peri, the app I talk with? Open this link to join me. It works once, for ten minutes: https://peri.example/helper#abcdefghjk'

let root: HTMLElement
const show = (props: { invitation: string | null; making?: boolean; invite?: () => void }) => {
  const all = { making: false, invite: () => {}, ...props }
  if (!root) root = render(<SendInvitation {...all} />).container
  else render(<SendInvitation {...all} />, { container: root })
  settle()
}
const button = (label: string) =>
  [...root.querySelectorAll('[role="button"]')].find(b => b.getAttribute('aria-label') === label)
const field = (label: string) =>
  [...root.querySelectorAll('label')]
    .find(l => l.querySelector('span')?.textContent === label)!
    .querySelector('input')!
const status = () => root.querySelector('[role="status"]')?.textContent ?? ''

beforeEach(() => {
  localStorage.setItem('dwellspeak_user', JSON.stringify({ name: 'Sam', email: '', provider: 'guest' }))
  opened.mockClear()
  contacts.readable = false
  contacts.search.mockReset()
})
afterEach(() => {
  cleanup()
  root = undefined as unknown as HTMLElement
  localStorage.clear()
})

describe('sending the invitation', () => {
  it('saves a helper, and one dwell opens Mail with the invitation written and addressed', () => {
    show({ invitation: INVITATION })
    click(button('Add a helper'))
    writeIn(field('Name'), 'Kim')
    expect(button('Save')?.className, 'nowhere to send it yet').toMatch(/is-disabled/)
    writeIn(field('Email'), 'kim@example.com')
    click(button('Save'))
    expect(loadHelpers()).toEqual([{ name: 'Kim', email: 'kim@example.com', phone: '' }])
    expect(button('Text Kim'), 'no number saved').toBeUndefined()

    click(button('Email Kim'))
    expect(opened).toHaveBeenCalledOnce()
    const href = opened.mock.calls[0]![0] as string
    expect(href.startsWith('mailto:kim@example.com?')).toBe(true)
    const query = new URLSearchParams(href.slice(href.indexOf('?') + 1))
    expect(query.get('subject')).toBe('Would you help me with Peri?')
    expect(query.get('body')).toBe(INVITATION)
    expect(status()).toMatch(/Mail is open with the invitation to Kim written/)
  })

  it('makes the invitation first where there is none, and texts it the moment there is', () => {
    saveHelpers([{ name: 'Kim', email: '', phone: '+15551234567' }])
    const invite = vi.fn()
    show({ invitation: null, invite })
    click(button('Text Kim'))
    expect(invite).toHaveBeenCalledOnce()
    expect(opened).not.toHaveBeenCalled()
    show({ invitation: null, making: true, invite })
    show({ invitation: INVITATION, invite })
    expect(opened).toHaveBeenCalledWith(`sms:+15551234567?&body=${encodeURIComponent(INVITATION)}`)
    expect(status()).toMatch(/Messages is open/)
  })

  // An invitation that could not be made — no connection, the server refusing —
  // must not be sent to that helper by whatever invitation comes next.
  it('leaves nobody waiting when the invitation could not be made', () => {
    saveHelpers([{ name: 'Kim', email: 'kim@example.com', phone: '' }])
    show({ invitation: null })
    click(button('Email Kim'))
    show({ invitation: null, making: true })
    show({ invitation: null, making: false })
    show({ invitation: INVITATION })
    expect(opened).not.toHaveBeenCalled()
    expect(status()).toBe('')
  })

  it('asks before removing a helper', () => {
    saveHelpers([{ name: 'Kim', email: 'kim@example.com', phone: '' }])
    show({ invitation: INVITATION })
    click(button('Remove Kim…'))
    click(button('Keep'))
    expect(loadHelpers()).toHaveLength(1)
    click(button('Remove Kim…'))
    click(button('Remove Kim'))
    expect(loadHelpers()).toEqual([])
    expect(button('Email Kim')).toBeUndefined()
  })

  it('finds someone in their Google contacts, only where Peri may read them', async () => {
    show({ invitation: INVITATION })
    expect(root.textContent).not.toMatch(/Google contacts/)
    cleanup()
    root = undefined as unknown as HTMLElement
    contacts.readable = true
    contacts.search.mockResolvedValue({
      ok: true,
      people: [{ name: 'Robin Lee', emails: ['robin@example.com'], phones: ['(555) 987-6543'], birthday: '' }],
    })
    show({ invitation: INVITATION })
    writeIn(field('Name'), 'robin')
    click(button('Find'))
    await vi.waitFor(() => expect(button('Email robin@example.com')).toBeDefined())
    expect(contacts.search).toHaveBeenCalledWith('robin')
    click(button('Text 5559876543'))
    expect(opened).toHaveBeenCalledWith(`sms:5559876543?&body=${encodeURIComponent(INVITATION)}`)
    click(button('Save Robin Lee'))
    expect(loadHelpers()).toEqual([{ name: 'Robin Lee', email: 'robin@example.com', phone: '5559876543' }])
  })
})
