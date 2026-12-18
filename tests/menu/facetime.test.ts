// Remote help on an iPad or an iPhone is a FaceTime call — no web page there
// can share its screen — and the panel says how, as Cast does.

import { describe, it, expect } from 'vitest'
import { faceTimeReason, faceTimeSections, usesFaceTime } from '../../src/menu/facetime'
import type { Device } from '../../src/menu/cast'

const lines = (device: 'ipad' | 'iphone') =>
  faceTimeSections(device).flatMap(s => s.blocks.flatMap(b => (b.kind === 'list' ? b.items : [b.text])))

describe('remote help on FaceTime', () => {
  it('is for an iPad and an iPhone, and nothing else', () => {
    const all: Device[] = ['ipad', 'iphone', 'mac', 'windows', 'android', 'chromebook', 'other']
    expect(all.filter(usesFaceTime)).toEqual(['ipad', 'iphone'])
  })

  it('says why, for the device it is on', () => {
    expect(faceTimeReason('ipad')).toMatch(/^On an iPad, .*only FaceTime/)
    expect(faceTimeReason('iphone')).toMatch(/^On an iPhone, /)
  })

  it('says how to share the screen, how to let them work it, and that Peri sends nothing', () => {
    const said = lines('ipad').join(' ')
    expect(said).toMatch(/More, then Screen Sharing, then Share My Screen/)
    expect(said).toMatch(/Remote Control button.*Allow/)
    expect(said).toMatch(/in your contacts/)
    expect(said).toMatch(/European Union/)
    expect(faceTimeSections('ipad').at(-1)!.blocks[0]).toMatchObject({ text: expect.stringMatching(/^Nothing\./) })
    expect(faceTimeSections('iphone')[1]!.title).toBe('Letting them work your iPhone')
  })

  // The guide's own limits: a long line is a screenful of dwells on the arrows,
  // and the people this is for have no keyboard to press a shortcut on.
  it('keeps every line short, and asks for no key to be pressed', () => {
    for (const line of [...lines('ipad'), ...lines('iphone'), faceTimeReason('ipad')]) {
      expect(line.length, line).toBeLessThanOrEqual(320)
      expect(line, 'a keyboard shortcut').not.toMatch(/\b(Cmd|Command|Ctrl|Control|Alt|Option)\s*\+/i)
      expect(line, 'a tap a dwell cannot make').not.toMatch(/\btap\b/i)
    }
  })
})
