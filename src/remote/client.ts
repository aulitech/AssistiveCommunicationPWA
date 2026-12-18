// The calls to `/api/helper` — remote help's invitations, see
// docs/decisions/remote-help.md. Each is one request and a result to act on.
//
// **Nothing throws**, for the reason `sync/client.ts` gives: remote help is
// allowed to fail, and a board somebody is speaking with is not. A failure is a
// sentence for the screen. **An answer that is not JSON is refused**, since a
// function that was never deployed answers 200 with the app in it.

import { reportFailure } from '../core/report'
import type { Description, IceServer, InvitationState } from '../core/invitation'

const ENDPOINT = '/api/helper'

export type Result<T> = ({ ok: true } & T) | { ok: false; error: string }

/** One call, as a value. What was sent stays out of the console: an offer holds addresses. */
async function post<T>(action: string, body: Record<string, unknown>): Promise<Result<T>> {
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action, ...body }),
      cache: 'no-store',
    })
    const json = res.headers.get('content-type')?.includes('json')
      ? ((await res.json().catch(() => null)) as Record<string, unknown> | null)
      : null
    if (!json) {
      reportFailure(`helper/${action}`, 'Remote help is not available on this server')
      return { ok: false, error: 'Remote help is not available here.' }
    }
    if (!res.ok) {
      return { ok: false, error: typeof json.error === 'string' ? json.error : `The server said ${res.status}.` }
    }
    return { ok: true, ...(json as T) }
  } catch {
    reportFailure(`helper/${action}`, 'Could not reach the server')
    return { ok: false, error: 'Could not reach the server. Check the connection, and try again.' }
  }
}

export interface Made {
  code: string
  secret: string
  expires: number
  iceServers: IceServer[]
  relay: boolean
}

export const invite = (user: string) => post<Made>('invite', { user })

export const offer = (code: string, secret: string, description: Description) =>
  post<object>('offer', { code, secret, offer: description })

export type Looked =
  | { waiting: true }
  | { waiting?: undefined; user: string; expires: number; offer: Description; iceServers: IceServer[] }

export const look = (code: string) => post<Looked>('look', { code })

export const answer = (code: string, description: Description, name: string) =>
  post<object>('answer', { code, answer: description, name })

export type Waited = { waiting: true } | { waiting?: undefined; answer: Description; helper: string }

export const wait = (code: string, secret: string) => post<Waited>('wait', { code, secret })

export const settle = (action: 'allow' | 'decline' | 'cancel', code: string, secret: string) =>
  post<object>(action, { code, secret })

export const status = (code: string) => post<{ state: InvitationState }>('status', { code })
