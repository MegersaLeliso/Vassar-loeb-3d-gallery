import type { Page } from '@playwright/test'
import { atRest, cameraAtRest, drawer, enterRoom, expect, openRoom, ROOMS, roomStatus, test, touch, turn, webgl } from './fixtures.ts'

const heading = (page: Page, room: number) => page.getByRole('heading', { level: 1, name: ROOMS[room]! })
const at = (page: Page, address: string) => expect.poll(() => new URL(page.url()).pathname + new URL(page.url()).search).toBe(address)
const settled = async (page: Page) => {
  await expect(page.locator('.portal')).toHaveCount(0)
  await expect(webgl(page)).toBeAttached()
}
const entries = (page: Page) => page.evaluate(() => history.length)
const provenance = (page: Page) => page.getByRole('button', { name: 'Provenance', exact: true })

test('an address opens the room facing its work, and reload keeps it', async ({ page }) => {
  await page.goto('/?room=cross-cultural&work=03-tibetan-work')
  for (const visit of ['opened', 'reloaded']) {
    await expect(heading(page, 3), visit).toBeVisible()
    await expect(roomStatus(page), visit).toContainText('work 3 of 5')
    await settled(page)
    await cameraAtRest(page)
    expect(await turn(page), visit).toBe(144)
    // The camera itself faces the work, not only the controls.
    const box = (await page.locator('.target[aria-current]').boundingBox())!
    expect(Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2), visit).toBeLessThan(30)
    await at(page, '/?room=cross-cultural&work=03-tibetan-work')
    await expect(page).toHaveTitle(/ · Cross cultural · Loeb 3D Gallery$/)
    if (visit === 'opened') await page.reload()
  }
})

test('the address follows the visitor without filling the history', async ({ page }) => {
  await openRoom(page, 0)
  await at(page, '/?room=landscape&work=01-snow-tunnel')
  const before = await entries(page)
  await page.keyboard.press('4')
  await atRest(page)
  await at(page, '/?room=landscape&work=04-urban-terrain')
  await page.keyboard.press('ArrowRight')
  await atRest(page)
  await at(page, '/?room=landscape&work=05-climate-study')
  expect(await entries(page)).toBe(before)
  await page.goBack()
  await expect(page.locator('.hud-title')).toHaveText('Landscape')
  await at(page, '/')
  await expect(page.locator('.welcome')).toHaveCount(0)
  await settled(page)
  await page.goForward()
  await expect(roomStatus(page)).toContainText('work 5 of 5')
  await at(page, '/?room=landscape&work=05-climate-study')
  await settled(page)
})

test('Back closes the zoom view, then the drawer, then leaves the room', async ({ page }) => {
  await openRoom(page, 3)
  await provenance(page).click()
  await expect(drawer(page)).toBeVisible()
  await drawer(page).getByRole('button', { name: /zoom|loupe|closer/i }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await page.goBack()
  await expect(dialog).toHaveCount(0)
  await expect(drawer(page)).toBeVisible()
  await page.goBack()
  await expect(drawer(page)).toBeHidden()
  await expect(provenance(page)).toBeFocused()
  await expect(heading(page, 3)).toBeVisible()
  await page.goBack()
  await expect(page.locator('.lobby')).toBeVisible()
  await expect(page.locator('.hud-title')).toHaveText('Cross cultural')
  await settled(page)
  // The keys work at once, with nothing clicked first.
  await page.keyboard.press('1')
  await expect(page.locator('.hud-title')).toHaveText('Landscape')
})

test('a layer closed by its own button leaves nothing for Back to undo', async ({ page }) => {
  await openRoom(page, 0)
  await provenance(page).click()
  await page.keyboard.press('2')
  await atRest(page)
  await page.keyboard.press('Escape')
  await expect(drawer(page)).toBeHidden()
  // The work reached with the drawer open is kept.
  await at(page, '/?room=landscape&work=02-church-horizon')
  await page.getByRole('button', { name: 'Index', exact: true }).click()
  await provenance(page).click()
  await expect(drawer(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer(page)).toBeHidden()
  await page.goBack()
  await expect(page.locator('.lobby')).toBeVisible()
  await settled(page)
})

test('reload keeps an open drawer, and Back still closes it', async ({ page }) => {
  await openRoom(page, 1)
  await page.keyboard.press('3')
  await atRest(page)
  await at(page, '/?room=light-lens&work=03-atelier-print')
  await provenance(page).click()
  await expect(drawer(page)).toBeVisible()
  await page.reload()
  await expect(drawer(page)).toBeVisible()
  await expect(roomStatus(page)).toContainText('work 3 of 5')
  await settled(page)
  await page.goBack()
  await expect(drawer(page)).toBeHidden()
  await expect(roomStatus(page)).toContainText('work 3 of 5')
})

test('Back during a walk returns to the room being left', async ({ page }) => {
  await openRoom(page, 0)
  await page.keyboard.press('3')
  await atRest(page)
  await at(page, '/?room=landscape&work=03-poughkeepsie-infra')
  await page.getByRole('button', { name: /^Next room/ }).click()
  await expect(page.locator('.hall-canvas canvas').first()).toHaveAttribute('data-passage', 'walk')
  await page.goBack()
  await expect(page.locator('.portal')).toHaveCount(0)
  await expect(heading(page, 0)).toBeVisible()
  await expect(roomStatus(page)).toContainText('work 3 of 5')
  await expect(page.locator('main')).not.toHaveAttribute('inert')
  await settled(page)
  await page.keyboard.press('4')
  await atRest(page)
  await at(page, '/?room=landscape&work=04-urban-terrain')
})

test('Back and Forward go through rooms in the order they were visited', async ({ page }) => {
  await openRoom(page, 0)
  await page.getByRole('button', { name: /^Next room/ }).click()
  await expect(heading(page, 1)).toBeVisible()
  await settled(page)
  await page.goBack()
  await expect(heading(page, 0)).toBeVisible()
  await settled(page)
  await page.goBack()
  await expect(page.locator('.hud-title')).toHaveText('Landscape')
  await settled(page)
  await page.goForward()
  await expect(heading(page, 0)).toBeVisible()
  await settled(page)
  await page.goForward()
  await expect(heading(page, 1)).toBeVisible()
  await settled(page)
})

test('two quick Backs over an open drawer leave the room', async ({ page }) => {
  await openRoom(page, 2)
  await provenance(page).click()
  await expect(drawer(page)).toBeVisible()
  // Escape goes back over the drawer's entry. The visitor's own Back comes before that has finished.
  await page.evaluate(() => {
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    history.back()
  })
  await expect(page.locator('.lobby')).toBeVisible()
  await settled(page)
  await at(page, '/')
  await enterRoom(page, 0)
  await at(page, '/?room=landscape&work=01-snow-tunnel')
})

test('an address that names nothing still opens the gallery', async ({ page }) => {
  await page.goto('/?room=attic&work=01-irises')
  await expect(page.locator('.lobby')).toBeVisible()
  await settled(page)
  await at(page, '/')
  await page.goto('/?room=light-lens&work=nothing')
  await expect(roomStatus(page)).toContainText('work 1 of 5')
  await settled(page)
  await at(page, '/?room=light-lens&work=01-photo-design')
})

test('with reduced motion Back cuts straight to the view', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/?room=scale-space&work=04-environmental-water')
  await expect(roomStatus(page)).toContainText('work 4 of 5')
  await settled(page)
  await page.getByRole('button', { name: 'Return to Rotunda' }).click()
  await expect(page.locator('.hud-title')).toHaveText('Scale & Space')
  await settled(page)
  await page.goBack()
  await expect(roomStatus(page)).toContainText('work 4 of 5')
  await settled(page)
})

test('a long swipe changes the address only where it stops', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Touch only')
  await openRoom(page, 0)
  await page.evaluate(() => {
    const seen = ((window as unknown as { seen: number[] }).seen = [0])
    const original = history.replaceState
    history.replaceState = function (...args) {
      seen[0]!++
      return original.apply(this, args)
    }
  })
  await touch(page, [{ from: { x: 380, y: 400 }, to: { x: 20, y: 400 } }])
  await touch(page, [{ from: { x: 380, y: 400 }, to: { x: 20, y: 400 } }])
  await cameraAtRest(page, 400)
  await expect.poll(() => page.url()).not.toContain('01-snow-tunnel')
  expect(await page.evaluate(() => (window as unknown as { seen: number[] }).seen[0])).toBeLessThanOrEqual(3)
})
