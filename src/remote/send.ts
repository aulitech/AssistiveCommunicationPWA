// **Sending the invitation**, by email or text — see docs/decisions/remote-help.md.
//
// Peri sends nothing itself. A `mailto:` or `sms:` address opens the device's
// own Mail or Messages with the invitation already written and addressed, and
// the user sends it from there: no server of ours sees whom they invite, and
// no provider is paid to deliver it. Both addresses are built from a helper
// already held to its shape (`cleanEmail`, `cleanPhone`), so nothing typed
// can add a header or a second recipient.

/** The subject an emailed invitation carries. */
export const INVITATION_SUBJECT = 'Would you help me with Peri?'

/** Mail, addressed and written. */
export const emailLink = (email: string, text: string) =>
  `mailto:${email}?subject=${encodeURIComponent(INVITATION_SUBJECT)}&body=${encodeURIComponent(text)}`

/**
 * Messages, addressed and written. `?&body=` is the one form both an iPhone
 * and Android read: each takes the body from it, where either alone loses it
 * on the other.
 */
export const textLink = (phone: string, text: string) => `sms:${phone}?&body=${encodeURIComponent(text)}`

/**
 * Hands the address to the device, which opens Mail or Messages; the page
 * itself goes nowhere. A function of its own so a test can see what was asked
 * for, a navigation being the one thing jsdom will not carry out.
 */
export function openAddress(href: string) {
  window.location.assign(href)
}
