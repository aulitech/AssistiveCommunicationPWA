// Their own Google contacts — see [Listen mode](docs/decisions/listen-mode.md#their-calendar).
//
// Read two ways, and only read:
//
//   * **Looked up by a suggested answer**, when the question needs somebody's
//     number, address or birthday, or somebody to invite: the model is given
//     `find_contacts` and asks for a name. What comes back is the name, email
//     addresses, phone numbers and birthday of whoever matches — no notes, no
//     photos, nobody it did not ask about.
//   * **Their names into the contact list** that `{contact}` phrases choose
//     from, when somebody asks for it in Aliases — `contactNames`.
//
// The token is the calendar's (`accessToken`): one grant from one sign-in.
// **Nothing throws**, and nothing of anybody's ends up in the console.

import { reportFailure } from '../core/report'
import { accessToken, canReadContacts } from './calendar'

const SEARCH_ENDPOINT = 'https://people.googleapis.com/v1/people:searchContacts'
const CONNECTIONS_ENDPOINT = 'https://people.googleapis.com/v1/people/me/connections'

/** The most people one look returns. */
export const MAX_FOUND = 10
/** The most names brought into the contact list, which is already more than a list can be read by gaze. */
export const MAX_NAMES = 2000

interface Person {
  names?: { displayName?: string }[]
  emailAddresses?: { value?: string }[]
  phoneNumbers?: { value?: string }[]
  birthdays?: { date?: { year?: number; month?: number; day?: number } }[]
}

const tidy = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '')

/** "4 March", or "4 March 1950" where the year is known. */
function birthday(person: Person): string {
  const date = person.birthdays?.find(b => b.date?.month && b.date.day)?.date
  if (!date?.month || !date.day) return ''
  const named = new Date(2000, date.month - 1, date.day).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
  })
  return date.year ? `${named} ${date.year}` : named
}

/**
 * **Google's search has to be woken first**: its index is built on the first
 * request and answers nothing until it has been, so an empty query goes ahead of
 * the first real one on each page.
 */
let warmed = false

/**
 * What `find_contacts` answers: one person to a line — name, emails, phones,
 * birthday — or a sentence saying why there is nobody. `seen` collects every
 * email shown, against the name it belongs to: the only people an answer may
 * then invite.
 */
export async function findContacts(input: { name?: unknown }, seen?: Map<string, string>): Promise<string> {
  const query = tidy(input.name).slice(0, 100)
  if (!query) return 'Give a name to look for.'
  if (!canReadContacts()) return 'Their contacts could not be read just now.'
  const token = await accessToken()
  if (!token) return 'Their contacts could not be read just now.'
  const headers = { Authorization: `Bearer ${token}` }
  const readMask = 'names,emailAddresses,phoneNumbers,birthdays'
  try {
    if (!warmed) {
      await fetch(`${SEARCH_ENDPOINT}?${new URLSearchParams({ query: '', readMask })}`, { headers })
      warmed = true
    }
    const response = await fetch(
      `${SEARCH_ENDPOINT}?${new URLSearchParams({ query, readMask, pageSize: String(MAX_FOUND) })}`,
      { headers },
    )
    if (!response.ok) {
      reportFailure('contacts/search', `Google answered ${response.status}`)
      return 'Their contacts could not be read just now.'
    }
    const body = (await response.json()) as { results?: { person?: Person }[] }
    const lines: string[] = []
    for (const { person } of body.results ?? []) {
      if (!person) continue
      const name = tidy(person.names?.[0]?.displayName) || '(no name)'
      const emails = (person.emailAddresses ?? []).map(e => tidy(e.value)).filter(Boolean)
      const phones = (person.phoneNumbers ?? []).map(p => tidy(p.value)).filter(Boolean)
      for (const email of emails) seen?.set(email.toLowerCase(), name)
      const born = birthday(person)
      lines.push(
        [
          name,
          emails.length && `email ${emails.join(', ')}`,
          phones.length && `phone ${phones.join(', ')}`,
          born && `birthday ${born}`,
        ]
          .filter(Boolean)
          .join(' — '),
      )
    }
    return lines.length ? lines.join('\n') : `Nobody called ${query} in their contacts.`
  } catch {
    reportFailure('contacts/search', 'Could not reach Google')
    return 'Their contacts could not be read just now.'
  }
}

export type NamesResult = { ok: true; names: string[] } | { ok: false; error: string }

/** Every name in their contacts, A to Z and each once — for the contact list. */
export async function contactNames(): Promise<NamesResult> {
  if (!canReadContacts()) return { ok: false, error: 'Sign in with Google again and say yes to your contacts.' }
  const token = await accessToken()
  if (!token) return { ok: false, error: 'Could not reach your Google contacts. Try again in a moment.' }
  const names = new Set<string>()
  let pageToken = ''
  try {
    do {
      const query = new URLSearchParams({
        personFields: 'names',
        pageSize: '1000',
        sortOrder: 'FIRST_NAME_ASCENDING',
      })
      if (pageToken) query.set('pageToken', pageToken)
      const response = await fetch(`${CONNECTIONS_ENDPOINT}?${query}`, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (!response.ok) {
        reportFailure('contacts/names', `Google answered ${response.status}`)
        return { ok: false, error: 'Could not read your Google contacts. Try again in a moment.' }
      }
      const body = (await response.json()) as { connections?: Person[]; nextPageToken?: string }
      for (const person of body.connections ?? []) {
        const name = tidy(person.names?.[0]?.displayName)
        if (name) names.add(name)
      }
      pageToken = typeof body.nextPageToken === 'string' ? body.nextPageToken : ''
    } while (pageToken && names.size < MAX_NAMES)
  } catch {
    reportFailure('contacts/names', 'Could not reach Google')
    return { ok: false, error: 'Could not reach your Google contacts. Try again in a moment.' }
  }
  return { ok: true, names: [...names].slice(0, MAX_NAMES).sort((a, b) => a.localeCompare(b)) }
}
