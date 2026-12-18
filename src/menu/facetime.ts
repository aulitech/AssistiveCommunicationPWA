// Menu → Remote help, **on an iPad or an iPhone**: a FaceTime call rather than
// Peri's own invitation — see docs/decisions/remote-help.md.
//
// No web page on either can share its screen: every browser there is Safari
// underneath, and Safari keeps screen capture from pages altogether. Peri's
// session would give a helper the voice and the camera and nothing else —
// no screen to see, so no control to give. FaceTime gives all four, and
// since iOS 18 a helper on an iPhone or iPad can ask to work the screen. So
// there the panel says how, as Cast does: steps, because a page cannot start
// it. Data rather than markup, so it can be tested without a browser.

import { type Device } from './cast'
import { type ProseSection, list, text } from '../core/prose'

/** Whether remote help on this device is a FaceTime call. */
export const usesFaceTime = (device: Device): device is 'ipad' | 'iphone' =>
  device === 'ipad' || device === 'iphone'

/** Why, said before the steps. */
export const faceTimeReason = (device: 'ipad' | 'iphone') => {
  const name = device === 'ipad' ? 'an iPad' : 'an iPhone'
  return `On ${name}, Apple lets only FaceTime share the screen, not a web page. So here, remote help is a FaceTime call: they hear and see you, see your screen, and can work it if you allow them.`
}

export function faceTimeSections(device: 'ipad' | 'iphone'): ProseSection[] {
  const name = device === 'ipad' ? 'iPad' : 'iPhone'
  return [
    {
      title: 'Sharing your screen on FaceTime',
      blocks: [
        list(
          'Call them on FaceTime, video or audio.',
          'In the call, choose anywhere on the screen if its controls are hidden, then More, then Screen Sharing, then Share My Screen. It starts after a count from three.',
          'They see everything on your screen, Peri included — the words you write before you say them too.',
          'To stop, choose More, then Stop beside Screen Sharing. Ending the call ends it too.',
        ),
      ],
    },
    {
      title: `Letting them work your ${name}`,
      blocks: [
        list(
          'While you share your screen, they choose the Remote Control button on it, and you choose Allow.',
          'Whatever you do yourself comes first. They cannot change your Apple Account, pay for anything or erase it.',
          'To take it back, choose Stop on the screen sharing window. Ending the call ends it too.',
        ),
        text(
          'It needs a call with one person who is in your contacts, on an iPhone or iPad with iOS 18 or iPadOS 18 or later, as this one must be. Apple does not offer it everywhere — not in the European Union.',
        ),
      ],
    },
    {
      title: 'What Peri sends',
      blocks: [text('Nothing. The call is Apple’s, between your devices, and Apple’s privacy policy covers it.')],
    },
  ]
}
