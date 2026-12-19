// Menu → Remote help: **whom the invitation goes to**, and sending it — see
// docs/decisions/remote-help.md. Their saved helpers, someone found in their
// Google contacts where Peri may read them, and adding a helper by hand.
//
// **One dwell sends it**: Email or Text makes the invitation if there is none
// yet, then opens the device's own Mail or Messages with it written and
// addressed (`remote/send.ts`), where they send it. Peri sends nothing itself.

import { useEffect, useRef, useState } from 'react'
import { PanelButton, DwellInput } from '../ui/controls'
import { cleanHelper, loadHelpers, MAX_HELPERS, saveHelpers, type SavedHelper } from '../core/store'
import { canReadContacts } from '../listen/calendar'
import { searchContacts, type FoundContact } from '../listen/contacts'
import { emailLink, openAddress, textLink } from '../remote/send'

type Way = { kind: 'email' | 'text'; to: string; name: string }

/** Opens Mail or Messages with the invitation written, and says so. */
function openWay(way: Way, text: string): string {
  openAddress(way.kind === 'email' ? emailLink(way.to, text) : textLink(way.to, text))
  return way.kind === 'email'
    ? `Mail is open with the invitation to ${way.name} written. Send it from there.`
    : `Messages is open with the invitation to ${way.name} written. Send it from there.`
}

export function SendInvitation({
  invitation,
  making,
  invite,
}: {
  /** The invitation as it will be sent, or null while there is none. */
  invitation: string | null
  /** Whether one is being made. */
  making: boolean
  invite: () => void
}) {
  const [helpers, setHelpers] = useState(loadHelpers)
  const [said, setSaid] = useState('')
  const [removing, setRemoving] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  // Asked for before there was an invitation: sent the moment there is one.
  const waiting = useRef<Way | null>(null)

  const send = (way: Way) => {
    if (invitation) return setSaid(openWay(way, invitation))
    if (making) return
    waiting.current = way
    setSaid(`Making the invitation for ${way.name}…`)
    invite()
  }
  useEffect(() => {
    const way = waiting.current
    if (!way) return
    if (invitation) {
      waiting.current = null
      setSaid(openWay(way, invitation))
    } else if (!making) {
      // It could not be made, and the screen has said why: nobody is left waiting for it.
      waiting.current = null
      setSaid('')
    }
  }, [invitation, making])

  const keep = (next: SavedHelper[]) => {
    setHelpers(next)
    saveHelpers(next)
  }
  const add = (helper: SavedHelper) => {
    const others = helpers.filter(h => h.name.toLowerCase() !== helper.name.toLowerCase())
    keep([...others, helper].slice(-MAX_HELPERS))
    setAdding(false)
    setSaid(`${helper.name} is saved.`)
  }

  return (
    <section className="send-invitation">
      <h3 className="help-section-title">Send it to</h3>
      {helpers.length === 0 && !adding && (
        <p className="help-text">Save the people who help you, and the invitation goes to them in one dwell.</p>
      )}
      <ul className="send-helpers">
        {helpers.map(h => (
          <li key={h.name} className="send-helper">
            <span className="send-helper-name">{h.name}</span>
            {removing === h.name ? (
              <>
                <PanelButton
                  kind="danger"
                  label={`Remove ${h.name}`}
                  onActivate={() => {
                    keep(helpers.filter(x => x !== h))
                    setRemoving(null)
                  }}
                />
                <PanelButton kind="plain" label="Keep" onActivate={() => setRemoving(null)} />
              </>
            ) : (
              <>
                {h.email && (
                  <PanelButton
                    kind="primary"
                    label={`Email ${h.name}`}
                    onActivate={() => send({ kind: 'email', to: h.email, name: h.name })}
                  />
                )}
                {h.phone && (
                  <PanelButton
                    kind="primary"
                    label={`Text ${h.name}`}
                    onActivate={() => send({ kind: 'text', to: h.phone, name: h.name })}
                  />
                )}
                <PanelButton kind="plain" label={`Remove ${h.name}…`} onActivate={() => setRemoving(h.name)} />
              </>
            )}
          </li>
        ))}
      </ul>
      {said && (
        <p className="help-text" role="status">
          {said}
        </p>
      )}
      {adding ? (
        <AddHelper onSave={add} onCancel={() => setAdding(false)} />
      ) : (
        helpers.length < MAX_HELPERS && (
          <div className="sync-actions">
            <PanelButton kind="plain" label="Add a helper" onActivate={() => setAdding(true)} />
          </div>
        )
      )}
      {canReadContacts() && <FromContacts send={send} save={add} />}
    </section>
  )
}

function AddHelper({ onSave, onCancel }: { onSave: (h: SavedHelper) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const helper = cleanHelper({ name, email, phone })
  return (
    <div className="send-add">
      <label className="send-field">
        <span>Name</span>
        <DwellInput value={name} maxLength={64} autoComplete="off" onChange={e => setName(e.target.value)} />
      </label>
      <label className="send-field">
        <span>Email</span>
        <DwellInput type="email" value={email} autoComplete="off" onChange={e => setEmail(e.target.value)} />
      </label>
      <label className="send-field">
        <span>Mobile number</span>
        <DwellInput type="tel" value={phone} autoComplete="off" onChange={e => setPhone(e.target.value)} />
      </label>
      <p className="help-text">A name, and an email address or a mobile number or both.</p>
      <div className="sync-actions">
        <PanelButton kind="primary" label="Save" disabled={!helper} onActivate={() => helper && onSave(helper)} />
        <PanelButton kind="plain" label="Cancel" onActivate={onCancel} />
      </div>
    </div>
  )
}

function FromContacts({ send, save }: { send: (way: Way) => void; save: (h: SavedHelper) => void }) {
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<FoundContact[] | null>(null)
  const [error, setError] = useState('')
  const [looking, setLooking] = useState(false)
  const find = async () => {
    if (!query.trim() || looking) return
    setLooking(true)
    const result = await searchContacts(query)
    setLooking(false)
    if (result.ok) {
      setFound(result.people)
      setError(result.people.length ? '' : `Nobody called ${query.trim()} in your contacts.`)
    } else {
      setFound(null)
      setError(result.error)
    }
  }
  return (
    <div className="send-contacts">
      <h3 className="help-section-title">Or someone in your Google contacts</h3>
      <label className="send-field">
        <span>Name</span>
        <DwellInput
          value={query}
          maxLength={100}
          autoComplete="off"
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') void find()
          }}
        />
      </label>
      <div className="sync-actions">
        <PanelButton
          kind="plain"
          label={looking ? 'Looking…' : 'Find'}
          disabled={!query.trim()}
          onActivate={find}
        />
      </div>
      {error && <p className="help-text">{error}</p>}
      {found && found.length > 0 && (
        <ul className="send-helpers">
          {found.map((person, i) => {
            const helper = cleanHelper({ name: person.name, email: person.emails[0], phone: person.phones[0] })
            return (
              <li key={`${person.name}-${i}`} className="send-helper">
                <span className="send-helper-name">{person.name}</span>
                {helper?.email && (
                  <PanelButton
                    kind="primary"
                    label={`Email ${helper.email}`}
                    onActivate={() => send({ kind: 'email', to: helper.email, name: person.name })}
                  />
                )}
                {helper?.phone && (
                  <PanelButton
                    kind="primary"
                    label={`Text ${helper.phone}`}
                    onActivate={() => send({ kind: 'text', to: helper.phone, name: person.name })}
                  />
                )}
                {helper ? (
                  <PanelButton kind="plain" label={`Save ${person.name}`} onActivate={() => save(helper)} />
                ) : (
                  <span className="help-text">No email address or mobile number.</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
