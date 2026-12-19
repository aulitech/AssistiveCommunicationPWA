// Privacy policy and terms of service, served at /privacy and /terms.
//
// These describe what the app actually does today: everything is stored on the
// device, and the one thing that ever leaves it — a synchronized board — is
// encrypted here first, under a passphrase we do not have and cannot reset. If
// anything else ever changes — analytics, crash reporting, a server that can
// read something — this file has to change in the same commit, or it becomes a
// false claim.
//
// The three places that have to agree about synchronizing are the Synchronize
// row in Settings, the **Synchronizing** section of the guide, and the section
// below. Change one and change all three.
//
// Not written by a lawyer. Accurate, but worth review before it is relied on.

import { type ProseDocument, list, text } from '../core/prose'

// One date each: the policy says its date changes whenever it does, and the
// terms have not changed with it.
const PRIVACY_UPDATED = '18 December 2026'
const TERMS_UPDATED = '20 August 2026'
const CONTACT = 'spero@auli.tech'
const ENTITY = 'Autonomous Living Technologies, Inc.'

export const PRIVACY: ProseDocument = {
  title: 'Privacy Policy',
  updated: PRIVACY_UPDATED,
  intro:
    'Peri is built for people who rely on it to say things they cannot otherwise say. That makes what happens to those words important. The short version: they stay on your device. Five things are exceptions, and each is yours to switch on. Linking an ElevenLabs account sends the words you speak to ElevenLabs to be turned into audio. Setting a spoken language sends the phrases you wrote yourself to Google to be translated. Turning on Synchronize puts an encrypted copy of your board on our server so your other devices can fetch it, and we cannot read that copy. Listening with the microphone lets your browser send what it hears to a speech service of its own. And asking for suggested answers sends that question, with the phrases on your board, to Anthropic on your own account.',
  sections: [
    {
      title: 'What we collect',
      blocks: [
        text(
          'Almost nothing, and nothing for long. We run no analytics and no tracking. Our server stores encrypted blocks it has no way to open, and, while you are inviting somebody to remote help, the few details that introduce the two of you, for a quarter of an hour at most — see the Remote help section.',
        ),
        text('Everything the app remembers is stored in your browser, on your device:'),
        list(
          'The phrases you add, edit or hide — and every message you speak or copy, which is kept in Library as a phrase of its own.',
          'Your settings — dwell times, voice, volume and speed.',
          'Your word lists — names, contacts and anything else you add under Aliases.',
          'Which account you last signed in with, if any.',
          'Your ElevenLabs API key, if you linked an account.',
          'Your Anthropic API key, if you set one up for suggested answers.',
          'The audio a linked ElevenLabs account has made for you, so that a phrase you have paid to have spoken is not paid for twice.',
          'Your Synchronize passphrase, if you turned that on.',
          "A picture for the presentation window's background, if you chose one.",
          'How often you use each phrase and when you last used one, which is what lets the grid be ordered by what you use.',
          'Which order each tab shows its phrases in, and which tabs you have hidden from the bar. Those stay on the device: they are in no backup file and nothing Synchronize sends.',
          'What you have said in another language, and which language, under the Translations tab.',
          'Questions you asked for a suggested reply to, and the replies, for a day.',
          'Which parts of Getting started you have been through, and when. That stays on the device: it is in no backup file and nothing Synchronize sends.',
          'Your last 50 changes to your phrases and categories, so Undo and Redo can reach them after a reload — the words of phrases you deleted among them, until newer changes push them out. That stays on the device: it is in no backup file and nothing Synchronize sends.',
        ),
        text(
          'Everything on that list but the account you signed in with belongs to that account. Somebody who signs in on the same device with a different account gets a board of their own, and cannot open yours. Every guest on a device shares one guest board, so anything kept while you are a guest can be seen by whoever continues as a guest next.',
        ),
        text(
          'That keeps boards apart inside the app. It does not lock them: your browser keeps every board on the device unencrypted, where anybody who can open its developer tools can read them.',
        ),
        text(
          'None of this leaves your device unless you turn on Synchronize, and what leaves then is encrypted — see the Synchronizing section. No API key and no Synchronize passphrase is ever included in a backup file, so sharing a backup does not share your account or your other devices. The passphrase never leaves your device at all; the keys travel between your own devices, inside the encryption, so what you pay for works on all of them.',
        ),
        text(
          'Three things on that list go nowhere at all: how often you use each phrase, the translations under the Translations tab, and the day of questions kept for suggested answers. All three are a record of what you actually said or were asked, so all three stay on the device that recorded them — none is in a backup file, and none is in what Synchronize sends to your other devices. A factory reset clears them.',
        ),
        text(
          'The messages you speak or copy are not among them. Each is kept as a phrase in Library, so it goes wherever your phrases go: into a backup file, to your other devices while Synchronize is on, and to Anthropic with the phrases on your board when you ask for suggested answers. Deleting one in edit mode takes it out of all of those.',
        ),
      ],
    },
    {
      title: 'Listening',
      blocks: [
        text(
          'The microphone is off until you press :listen: on the message box, or turn it on in the presentation window, where what it hears is only played out of that window — see Presentation mode. While :listen: is on, Peri asks your browser to turn what the microphone hears into words, and types them where the caret is. It stays on until you press :listen: again, and stops listening while Peri itself is speaking.',
        ),
        text(
          "The listening is your browser's, not ours. Most browsers do it by sending the audio to a speech service of their own — the same one behind dictation elsewhere on your device — and what they do with it is governed by their privacy policy and your device maker's, not by this one. It does not pass through us and we never receive it. Your browser asks your permission the first time, and you can take it back in your browser at any point.",
        ),
        text(
          'What was heard is not kept apart from the words typed, which are yours to keep or delete like anything else you type in the message box.',
        ),
        text(
          'Questions you asked for answers to, and the answer you chose from them, are kept on this device for a day so that a conversation carries on making sense.',
        ),
        text(
          'So are the answers last offered, with the question they answered, so that they are still on the board if Peri is closed and opened again. Those are only ever shown to you: of the answers, only the ones you chose are ever sent anywhere.',
        ),
        text(
          'All of it is forgotten after a day, forgotten at once if you remove the key, and there is a button in the Settings row to forget it now. None of it is ever in a backup file or sent to your other devices.',
        ),
        text(
          'Suggested answers send what is in the message box to Anthropic, using an API key of your own that you set up under Settings — **only when you press :suggest:**, after :speak: on the message box. Nothing is sent because words were heard or typed. The phrases on your board go with it — the ones Peri comes with, any you wrote yourself and the messages you have spoken or copied, which are kept as phrases, with a name filled in where a phrase has only one to choose from — so that the answers can be your own words; how often you use each one does not. So do the day’s earlier questions and the answers you chose, described above. Nothing else about you goes with it. What Anthropic does with it is governed by their policy, not this one. Saving the key sends it to Anthropic once, with nothing else, to check that it works. Once an answer has taken more than three seconds, Peri says a short apology out loud so that whoever is waiting is not left in silence; those are asked of Anthropic a few at a time, in a request that carries nothing of yours at all, and the apology itself is not kept as something you said. Remove the key, and nothing is ever sent there. The answers are only ever drawn on the board for you to read, choose between or ignore, and the one you choose goes into the message box to read, change or discard — Peri never speaks one for you.',
        ),
        text(
          'Where answering needs something looked up, Anthropic searches the web for it, so the question reaches a search provider as well. That happens only inside an answer, and only when the question needs it.',
        ),
        text(
          "If you sign in with Google and say yes to your calendar and contacts on Google's screen, suggested answers can use them. They are read only inside an answer: the calendar only when the question is about your plans, for the days and words it needs, and your contacts only when it needs somebody's number, email or birthday, or somebody to invite, by the name it needs. What is found — each event's title, time and place, and each person's name, email addresses, phone numbers and birthday, never an event's description or a contact's notes — goes to Anthropic with the question. An answer can carry an appointment to add, move or cancel, and invite your contacts to it; Peri changes your calendar only when you choose that answer and say it, and Google then tells anybody invited. If you ask it to in Aliases, Peri reads the names in your contacts into your contacts list, on your device. In Remote help, Peri looks up a name you type in your contacts, on your device, to send the invitation to that person; nothing found there goes anywhere but your own Mail or Messages. Google gives each device you sign in on its own access, kept on that device, never in a backup file and never sent to your other devices. To renew that access every hour, the device sends it to our server, which passes it to Google and passes back a new one, keeping nothing. Disconnect, under Settings → Your calendar and contacts, removes it from the device and takes it back at Google; you can also take it back at myaccount.google.com/permissions.",
        ),
      ],
    },
    {
      title: 'Synchronizing',
      blocks: [
        text(
          'Synchronize is off until you turn it on. While it is on, a copy of your board — your phrases, categories, word lists and settings, and your ElevenLabs and Anthropic keys if you have set them up — is kept on a server we run, so that the other devices you sign in to can fetch it.',
        ),
        text(
          'If you have linked an ElevenLabs account, the audio it makes is kept there too, one clip at a time and separately from the board. This is so that a phrase you have already paid to have spoken on one device is not paid for again on the next. Each clip is encrypted exactly as the board is, under an address worked out from the words and the voice, and nobody without your passphrase can work out either. Erasing the copy erases the audio with it.',
        ),
        text(
          "If you chose a picture for the presentation window's background, it is kept there too, encrypted the same way and apart from the board, so your other devices can show it. A picture you replace or remove is taken off the server, and erasing the copy erases the picture with it.",
        ),
        text(
          'That copy is encrypted on your device before it is sent, using a key made from the passphrase you choose. We never receive the passphrase, and the key is never sent anywhere. We hold a block of bytes we cannot open, and neither can anyone who obtains it from us.',
        ),
        text('What we can see, and it is worth being exact about it:'),
        list(
          'That some board exists, stored under a 64-character address. The address is derived from your passphrase, so it is not your name, your email or your account — we cannot connect it to a person, and we cannot list one from the other.',
          'That some number of audio clips exist, each under an address of the same kind — and, if you chose one, a picture among them, which we cannot tell from a clip. An address tells us nothing about the words in the clip, and two people saying the same thing have two different addresses.',
          'When it was last written, and an eight-character label naming which of your own devices wrote it. Both are needed for your devices to tell whose copy is newer.',
          'How large it is, and the usual request information any web server records — see Hosting below.',
        ),
        text(
          'We cannot see a single phrase, category, contact, setting or key, we cannot listen to a single clip, and we cannot see the picture. We cannot reset the passphrase, recover the board without it, or tell you whether you have typed it correctly. If you lose it, the copy on the server is lost with it — your devices keep their own boards, and you start again with a new passphrase.',
        ),
        text(
          'Turning the setting off stops the exchange and leaves the copy where it is. "Stop and erase the copy", in the same row, deletes it from the server — the board, every clip of audio and the picture with it. A factory reset removes the passphrase from this device but does not erase the copy — use the button first if you want both.',
        ),
      ],
    },
    {
      title: 'Signing in',
      blocks: [
        text(
          'Signing in with Google, Apple or Facebook is optional — the app works fully as a guest, and does exactly the same things either way. What differs is whose board it is: an account’s board opens for that account and no other, while every guest on a device shares one.',
        ),
        text(
          'If you do sign in, that provider gives us your name, email address, profile picture and the account number they use for you. We store them on your device to show in the menu and to know whose board to open. We do not send any of it anywhere.',
        ),
        text(
          'The account number is used for two things. On your device, your board is kept under it, so that it opens for your account and nobody else’s. With Synchronize on, it is mixed into your passphrase to work out the address your encrypted board is stored under. It is never sent to us and never leaves your device — what leaves is the address, which cannot be turned back into it.',
        ),
        text(
          'Apple and Facebook give the app an access token, which we discard once your name and email are read. Google also asks whether suggested answers may use your calendar and contacts, and if you say yes the access it gives is kept on your device for that — see Listening. To sign you in, the code Google sends back passes through our server once, to be exchanged for that access; the server keeps nothing.',
        ),
        text(
          'Using a sign-in button means that provider knows you signed in to this app. What they do with that is governed by their own privacy policy, not this one.',
        ),
      ],
    },
    {
      title: 'Speech',
      blocks: [
        text(
          'Speech is produced by the voices built into your device or browser, through a standard web feature. The app does not record audio. It uses your microphone only when you turn it on — to listen, or in the presentation window — as those sections say.',
        ),
        text(
          'One caveat worth knowing: some operating systems offer higher-quality voices that run in the cloud rather than on the device. If you select one of those, your browser or operating system may send the text to be spoken to its own servers. That is between you, your browser and your device maker — it does not pass through us — but if it matters to you, choose a voice marked as on-device in your system settings.',
        ),
        text(
          'The same applies, deliberately and visibly, if you link an ElevenLabs account. Choosing one of its voices means that each phrase you speak is sent to ElevenLabs to be turned into audio, using your own account and your own credits. It goes from your device straight to them and does not pass through us. What they do with it is governed by their privacy policy, not this one. Unlink the account, or choose a device voice, and nothing is sent.',
        ),
        text(
          'The audio that comes back is kept on your device so the same phrase is never paid for twice. With Synchronize on it is also kept on our server, encrypted, so your own other devices need not pay for it either — see Synchronizing above for exactly what that means and how to erase it.',
        ),
        text(
          'Setting a spoken language works the same way, and mostly sends nothing. The phrases Peri comes with are translated before the app is built, so speaking one of those in another language involves no request at all. Only the phrases you wrote yourself, and messages you build out of several, need translating as you go. Those are sent from your device straight to Google, once each, using our account rather than yours, and the result is kept on your device so it is not sent again. We do not see them and we keep no copy. Set the language back to your device default and nothing is sent at all.',
        ),
        text(
          'The emergency bar always uses a device voice, whatever else is selected, so those phrases are spoken instantly and still work with no connection.',
        ),
      ],
    },
    {
      title: 'Presentation mode',
      blocks: [
        text(
          'Presentation mode opens a second window on your device showing what Peri says and, if you ask it to, your camera. The camera picture is shown in that window and nowhere else: Peri does not record it, keep it or send it anywhere.',
        ),
        text(
          'You can also mix in your microphone there, with or without the camera. What it hears is played out of that window, beside Peri’s voice, so that anyone you share the window with hears it too. Peri does not record it, keep it or send it anywhere, and it stops when you turn it off or close the window.',
        ),
        text(
          "A picture you choose for that window's background is kept on your device. It is not in backups. If you turn on Synchronize it is kept on our server too, encrypted like your board, so your other devices can show it — see the Synchronizing section.",
        ),
        text(
          "If you share the window in a video call, what it shows and plays is sent by the app you are calling with, under that app's privacy policy rather than this one.",
        ),
      ],
    },
    {
      title: 'Remote help',
      blocks: [
        text(
          'Remote help connects you to somebody you invite, so that you can hear and see each other, they can see what you share of your screen, and, once you give them control, they can work Peri for you.',
        ),
        text(
          'To introduce the two of you, our server keeps, for a quarter of an hour at most: the name on your account, the one-time code in the link you send, the name your helper types, and the connection details each browser offers — which include the network addresses it can be reached at. It deletes them as soon as you let your helper in. Otherwise the link stops working after ten minutes, and what was kept for it is deleted within five more. To stop anybody filling it with invitations, it also counts how many each network address makes in an hour, under a scrambled form of the address that cannot be turned back into it, and deletes the count when the hour is up.',
        ),
        text(
          'Your sound, your camera, your screen and what your helper does in Peri do not go through our server. They go straight between the two browsers, encrypted end to end. Where a network will not allow a direct connection, they pass through a relay run by Cloudflare, which carries them still encrypted and cannot read them. Nothing of a session is recorded or kept, by us or by Cloudflare.',
        ),
        text(
          'Your helper sees only what you turn on, and works Peri only while you have given them control. You can take control back, or end the session, at any time. Turn Remote help off in Settings and it is not in the menu, and nothing is sent.',
        ),
        text(
          'The invitation is sent from your own Mail or Messages, which Peri opens with it written: Peri sends nothing itself, and nothing of whom you invite reaches our server. The helpers you save — a name, and an email address or a mobile number — are kept on your device alone, never in a backup and never sent to your other devices.',
        ),
        text(
          'On an iPad or an iPhone, remote help is a FaceTime call instead, which Peri only says how to make. Peri sends nothing for it, and nothing of it reaches our server: the call is Apple’s, and Apple’s privacy policy covers it.',
        ),
      ],
    },
    {
      title: 'Hosting',
      blocks: [
        text(
          'The app is served by Netlify. Like any web host, their servers record standard request information such as IP addresses and browser type when a page is loaded. That is Netlify’s processing, under their privacy policy, and it happens whether or not you sign in.',
        ),
        text(
          'Once the app is installed or cached, it runs offline and makes no requests at all — except when you sign in, and when speaking through a linked ElevenLabs account.',
        ),
      ],
    },
    {
      title: 'Cookies and tracking',
      blocks: [
        text(
          'We set no cookies and use no tracking, advertising or analytics of any kind. The sign-in providers may set their own cookies as part of signing you in.',
        ),
      ],
    },
    {
      title: 'Deleting your information',
      blocks: [
        text(
          'Everything on your device goes when you clear this site’s data in your browser settings, or uninstall the app if you installed it to a home screen.',
        ),
        text(
          'If you turned on Synchronize, there is one thing that is not on your device: the encrypted copy. Erase it with "Stop and erase the copy" in the Settings row, which is instant and needs no request to us. There is nothing else on our side to delete — and because we cannot connect an address to a person, a request to us could not find it either.',
        ),
        text(
          'Signing out removes the account details from the device but leaves your board in place, for when you sign back in, and nobody else who signs in can open it. To take it off the device as well, use Reset to Factory Defaults in Settings before you sign out. That clears your board and nobody else’s.',
        ),
      ],
    },
    {
      title: 'Children',
      blocks: [
        text(
          'The app is suitable for users of any age and collects no information from anyone, so no age-based data handling applies.',
        ),
      ],
    },
    {
      title: 'Changes',
      blocks: [
        text(
          'If this policy changes, the date at the top changes with it. If we ever begin collecting anything at all, that will be stated here plainly and in advance rather than buried.',
        ),
      ],
    },
    {
      title: 'Contact',
      blocks: [text(`Questions about this policy: ${CONTACT}. The app is published by ${ENTITY}.`)],
    },
  ],
}

export const TERMS: ProseDocument = {
  title: 'Terms of Service',
  updated: TERMS_UPDATED,
  intro: 'Plain terms for a free, open-source app. Please read the section on emergencies.',
  sections: [
    {
      title: 'Not a medical device, and not an emergency service',
      blocks: [
        text(
          'Peri is a communication aid. It is not a medical device, it is not certified as one, and it is not monitored by anyone.',
        ),
        text(
          'The emergency phrases speak aloud through your device’s speaker. They do not call anyone, alert anyone, or reach any emergency service. Someone has to be within earshot for them to do anything at all.',
        ),
        text(
          'Do not rely on this app as your only way to summon help. Software crashes, batteries run down, browsers update and devices get left in another room. Anyone who depends on assistive communication should have a separate, non-digital means of calling for help.',
        ),
      ],
    },
    {
      title: 'Using the app',
      blocks: [
        text('The app is free to use, for any purpose, personal or professional.'),
        text('You are responsible for what you say with it, as you would be with any other way of speaking.'),
        text(
          'Do not use it to harass anyone, to impersonate anyone, or in any way that breaks the law where you are.',
        ),
      ],
    },
    {
      title: 'No warranty',
      blocks: [
        text(
          'The app is provided as is, without warranty of any kind. We do not promise that it will be available, that it will work on your device, that speech will sound the way you expect, or that your saved phrases will survive a browser update.',
        ),
        text(
          'Your phrases and settings are stored on your device. We cannot recover them if they are lost, and turning on Synchronize does not change that: the copy on our server is encrypted with a passphrase we do not hold, so we cannot open it, reset it, or restore it for you. Synchronize is a way to keep devices alike, not a backup service — save a backup file if your board matters, which it does.',
        ),
        text(
          'We do not promise that the synchronizing service will stay available, or that a copy stored on it will still be there tomorrow. Nothing on it is anything but a copy of what is already on your devices.',
        ),
      ],
    },
    {
      title: 'Limitation of liability',
      blocks: [
        text(
          `To the fullest extent permitted by law, ${ENTITY} is not liable for any loss or damage arising from your use of, or inability to use, this app. That includes anything that follows from a message not being spoken, being spoken wrongly, or being spoken at the wrong moment.`,
        ),
      ],
    },
    {
      title: 'Open source',
      blocks: [
        text(
          'Peri is released under the MIT Licence. You are free to use, copy, modify and distribute it, including commercially, provided the copyright notice and licence text are kept. The licence text is in the repository and governs the software itself; these terms govern your use of the version we publish.',
        ),
      ],
    },
    {
      title: 'Sign-in providers',
      blocks: [
        text(
          'If you sign in with Google, Apple or Facebook, your use of their service is governed by their terms, not ours. Signing in is optional and grants you no additional features here.',
        ),
      ],
    },
    {
      title: 'Changes',
      blocks: [
        text(
          'These terms may change; the date at the top will change with them. Continuing to use the app after a change means you accept the revised terms.',
        ),
      ],
    },
    {
      title: 'Contact',
      blocks: [text(`Questions about these terms: ${CONTACT}. The app is published by ${ENTITY}.`)],
    },
  ],
}

const LEGAL_ROUTES: Record<string, ProseDocument> = {
  '/privacy': PRIVACY,
  '/terms': TERMS,
}

/** Matches a pathname to a legal document, tolerating a trailing slash. */
export function legalDocumentFor(pathname: string): ProseDocument | null {
  const path = pathname.replace(/\/+$/, '').toLowerCase() || '/'
  return LEGAL_ROUTES[path] ?? null
}
