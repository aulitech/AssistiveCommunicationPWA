// Remote help in a real browser, two pages talking WebRTC — what jsdom has
// none of. See docs/decisions/remote-help.md.
//
// **`/api/helper` is the real function**, run here in the test over a map: the
// preview server serves the build and nothing else, so the test answers the
// route itself with `handlerWith`, as Netlify would with Blobs behind it.
//
// **Headless Chrome cannot pick a tab to share**, only a fake screen, so the
// user's page is told its own handle is on the screen it shares — standing in
// for choosing Peri's tab in the browser's list. Everything after that is real:
// the picture, the point measured on it, the click down the data channel and
// the control it lands on.

import { expect, test, type Page } from '@playwright/test'
import { handlerWith, type HelperStore } from '../../netlify/functions/helper'
import { openBoard } from './board'

test.use({
  permissions: ['camera', 'microphone'],
  launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
})

function memoryStore(): HelperStore {
  const kept = new Map<string, { value: never; etag: string }>()
  let version = 0
  return {
    get: async key => kept.get(key) ?? null,
    set: async (key, value, condition = {}) => {
      const was = kept.get(key)
      if (condition.onlyIfNew && was) return false
      if (condition.onlyIfMatch && was?.etag !== condition.onlyIfMatch) return false
      kept.set(key, { value: value as never, etag: String(++version) })
      return true
    },
    delete: async key => void kept.delete(key),
    keys: async () => [...kept.keys()],
  }
}

/**
 * **The second after the screen moves**, which Peri is deaf for — see
 * docs/decisions/settling-after-the-screen-moves.md. The bar arriving moves the
 * board, and so does a question closing; somebody's next dwell comes after it.
 */
const settled = (page: Page) => page.waitForTimeout(1100)

/** A question's answer: the pointer well away first, as the bin's question asks. */
async function answer(page: Page, label: string) {
  await page.mouse.move(0, 0)
  await page.locator(`.edit-modal-scrim [aria-label="${label}"]`).click()
}

test('a helper is let in, given control, works Peri, and is ended', async ({ page: user, context }) => {
  const handler = handlerWith(memoryStore(), async () => null)
  await context.route('**/api/helper', async route => {
    const res = await handler(
      new Request('http://localhost/api/helper', { method: 'POST', body: route.request().postData() ?? '' }),
      { ip: '127.0.0.1' },
    )
    await route.fulfill({ status: res.status, contentType: 'application/json', body: await res.text() })
  })
  await user.addInitScript(() => {
    const devices = navigator.mediaDevices as MediaDevices & {
      setCaptureHandleConfig: (c: { handle: string }) => void
    }
    const set = devices.setCaptureHandleConfig.bind(devices)
    let handle = ''
    devices.setCaptureHandleConfig = config => {
      handle = config.handle
      set(config)
    }
    Object.assign(MediaStreamTrack.prototype, { getCaptureHandle: () => (handle ? { handle } : null) })
  })
  const { errors } = await openBoard(user)

  await user.locator('[aria-label="Open menu"]').click()
  await user.locator('.nav-item[aria-label="Remote help"]').click()
  await user.locator('[aria-label="Invite a helper"]').click()
  const link = (await user.locator('.remote-link').textContent())!.trim()
  expect(link).toMatch(/\/helper#[a-z2-9]{10}$/)
  // What is copied is a word from the user and then the link — a guest's unsigned.
  await expect(user.locator('.remote-invitation')).toContainText('Hello. Would you help me with Peri')

  // Sent from the user's own Mail: a helper saved, and one dwell hands the
  // device a mailto: address — Peri itself goes nowhere, and the invitation
  // still stands for the helper to open.
  await user.locator('[aria-label="Add a helper"]').click()
  const fields = user.locator('.send-add input')
  await fields.nth(0).fill('Kim')
  await fields.nth(1).fill('kim@example.com')
  await user.locator('.send-add [aria-label="Save"]').click()
  await user.locator('[aria-label="Email Kim"]').click()
  await expect(user.locator('.send-invitation [role="status"]')).toContainText('Mail is open')
  await expect(user.locator('.remote-link')).toHaveText(link)

  // The helper, from the link, with no account.
  const helper = await context.newPage()
  helper.on('pageerror', e => errors.push(String(e)))
  await helper.goto(link)
  await expect(helper.locator('.helper-join')).toContainText('Guest asked you to help')
  await helper.locator('.helper-name input').fill('Kim')
  await helper.locator('[aria-label="Join"]').click()
  // The user is asked by the name they typed, and letting them in shows the board and the bar.
  await expect(user.locator('.edit-modal-scrim')).toContainText('Kim wants to help')
  await answer(user, 'Let them in')
  await expect(user.locator('.remote-bar')).toContainText('Kim is helping')
  await expect(user.locator('.top-panel.open')).toHaveCount(0)
  // Control is worked through the picture, so it is not asked for before there is one.
  await expect(helper.locator('.helper-status')).toContainText('Guest is not sharing their screen')
  await expect(helper.locator('[aria-label="Ask for control"]')).toHaveCount(0)

  // Nothing of the user's reaches the helper until it is turned on.
  await expect(helper.locator('.helper-waiting')).toBeVisible()
  await settled(user)
  await user.locator('.remote-bar [aria-label="Share screen"]').click()
  await expect
    .poll(() => helper.locator('.helper-screen').evaluate(v => (v as HTMLVideoElement).videoWidth))
    .toBeGreaterThan(0)

  // The helper's keys do nothing without control.
  await user.locator('.text-display').focus()
  await helper.locator('.helper-stage').focus()
  await helper.keyboard.type('no')
  await expect(user.locator('.text-display')).toHaveValue('')

  // Asked, and given.
  await helper.locator('[aria-label="Ask for control"]').click()
  await expect(user.locator('.edit-modal-scrim')).toContainText('Kim asks for control')
  await answer(user, 'Give control')
  await expect(user.locator('.remote-bar')).toHaveClass(/helper-has-control/)
  await expect(helper.locator('.helper-stage')).toHaveClass(/is-working/)
  await settled(user)

  // Keys type where the user's caret is.
  await user.locator('.text-display').focus()
  await helper.locator('.helper-stage').focus()
  await helper.keyboard.type('hi')
  await expect(user.locator('.text-display')).toHaveValue('hi')

  // A click on the picture lands on the control at that point: Peri's menu opens.
  const at = await user.locator('[aria-label="Open menu"]').evaluate(el => {
    const r = el.getBoundingClientRect()
    return { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight }
  })
  const picture = await helper.locator('.helper-screen').evaluate(el => {
    const v = el as HTMLVideoElement
    const r = v.getBoundingClientRect()
    const scale = Math.min(r.width / v.videoWidth, r.height / v.videoHeight)
    const w = v.videoWidth * scale
    const h = v.videoHeight * scale
    return { left: r.left + (r.width - w) / 2, top: r.top + (r.height - h) / 2, w, h }
  })
  await helper.mouse.click(picture.left + at.x * picture.w, picture.top + at.y * picture.h)
  await expect(user.locator('.remote-cursor')).toHaveText('Kim')
  await expect(user.locator('.top-panel.open')).toHaveCount(1)
  // **The menu does not cover the bar**: Take control back stays in reach of whatever the helper opens.
  const bar = await user.locator('.remote-bar').boundingBox()
  // Polled, since the panel slides down as it opens.
  await expect
    .poll(async () => (await user.locator('.top-panel.open').boundingBox())!.y)
    .toBeGreaterThanOrEqual(bar!.y + bar!.height - 1)

  // Taken back, and the helper's keys do nothing again.
  await settled(user)
  await user.locator('.remote-bar [aria-label="Take control back"]').click()
  await expect(helper.locator('.helper-status')).toContainText('Ask for it')
  await user.locator('.text-display').focus()
  await helper.locator('.helper-stage').focus()
  await helper.keyboard.type('xx')
  await expect(user.locator('.text-display')).toHaveValue('hi')

  // Ended from the helper's side, and gone from the user's.
  await helper.locator('[aria-label="End session"]').click()
  await expect(user.locator('.remote-bar')).toHaveCount(0)
  await expect(user.locator('.remote-cursor')).toHaveCount(0)
  expect(errors).toEqual([])
})
