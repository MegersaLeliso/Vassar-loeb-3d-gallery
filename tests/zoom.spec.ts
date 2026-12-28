import { drawer, enterRoom, expect, openRoom, roomStatus, test, webgl } from './fixtures.ts'

/** What a 1280 by 1024 screen leaves at 400% zoom. */
test.use({ viewport: { width: 320, height: 256 } })

const heightOf = (page: import('@playwright/test').Page, selector: string) =>
  page.locator(selector).evaluate((el) => el.getBoundingClientRect().height)

test('at 400% zoom the lobby greeting covers nothing it should not, and the way in works', async ({ page }) => {
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  const [bar, welcome, hud] = await Promise.all(
    ['.site-bar', '.welcome', '.hud'].map(async (selector) => (await page.locator(selector).boundingBox())!),
  )
  expect(welcome!.y).toBeGreaterThanOrEqual(bar!.y + bar!.height - 1)
  expect(welcome!.y + welcome!.height).toBeLessThanOrEqual(hud!.y + 1)
  expect(await page.locator('.welcome').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
  await expect(page.locator('.welcome p')).toBeVisible()
  await page.getByRole('button', { name: 'Enter Gallery' }).click()
  await enterRoom(page, 1)
})

test('the greeting still fits a 720 pixel screen at 400% zoom', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 180 })
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  await expect(page.getByRole('button', { name: 'Enter Gallery' })).toBeInViewport({ ratio: 1 })
  expect(await page.locator('.welcome').evaluate((el) => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(1)
})

test('at 400% zoom the art keeps most of the window and its label is whole', async ({ page }) => {
  await openRoom(page, 0)
  expect(await heightOf(page, '.room-body')).toBeGreaterThan(256 * 0.6)
  // The longest title in the gallery.
  const body = (await page.locator('.room-body').boundingBox())!
  const label = (await page.locator('.webgl .wall-label').boundingBox())!
  expect(label.y + label.height).toBeLessThanOrEqual(body.y + body.height)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('at 400% zoom the Menu holds the room buttons and gives focus back', async ({ page }) => {
  await openRoom(page, 0)
  const menu = page.getByRole('button', { name: 'Menu', exact: true })
  const index = page.getByRole('button', { name: 'Index', exact: true })
  await expect(index).toBeHidden()
  await menu.click()
  await expect(menu).toHaveAttribute('aria-expanded', 'true')
  for (const name of [/^Return to Rotunda/, /^Next room/, /^Index/, /^Catalogue/]) {
    await expect(page.getByRole('button', { name })).toBeInViewport({ ratio: 1 })
  }

  // Escape closes the menu before it leaves the room.
  await page.keyboard.press('Escape')
  await expect(index).toBeHidden()
  await expect(menu).toBeFocused()
  await expect(page.locator('.room')).toBeVisible()

  await menu.click()
  await index.click()
  const panel = page.getByRole('complementary', { name: 'Index' })
  await expect(panel).toBeInViewport({ ratio: 1 })
  expect(await heightOf(page, '.slide-over[data-side=left]')).toBe(256)
  await panel.getByRole('button', { name: 'Close' }).click()
  await expect(menu).toBeFocused()
})

test('at 400% zoom Provenance, the loupe and the Catalogue can be read', async ({ page }) => {
  await openRoom(page, 0)
  const opener = page.getByRole('button', { name: 'Provenance', exact: true })
  await opener.click()
  await expect(drawer(page)).toBeInViewport({ ratio: 1 })
  expect(await heightOf(page, '.slide-over[data-side=right]')).toBe(256)
  await drawer(page).getByRole('button', { name: 'Look closer' }).click()
  await expect(page.locator('.loupe-stage img')).toBeVisible()
  expect(await heightOf(page, '.loupe-stage')).toBeGreaterThan(128)
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await expect(opener).toBeFocused()

  await page.getByRole('button', { name: 'Menu', exact: true }).click()
  await page.getByRole('button', { name: 'Catalogue', exact: true }).click()
  const book = page.locator('.catalogue')
  await book.getByRole('button', { name: 'Next page' }).click()
  // The leaf is not shown turning here, but it still has to land.
  await expect(book.locator('.leaf')).toHaveCount(0)
  await expect(book.getByRole('status')).toContainText('Work 2 of 5')
  for (const part of await book.locator('.page').all()) {
    expect(await part.evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight])).toEqual([0, 0])
  }
  await page.keyboard.press('Escape')
  await expect(roomStatus(page)).toContainText('work 1 of 5')
})

test('at ordinary sizes there is no Menu', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 412, height: 839 } : { width: 1280, height: 800 })
  await openRoom(page, 0)
  await expect(page.locator('.menu-button')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Index', exact: true })).toBeVisible()
})

test('at 400% zoom the art also hangs whole without WebGL', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : (original as (...args: unknown[]) => unknown).call(this, type, ...rest)
    } as typeof original
  })
  await openRoom(page, 0, { gl: false })
  await expect(page.locator('.work').first()).toBeInViewport({ ratio: 1 })
  await expect(page.locator('.hanging .wall-label').first()).toBeInViewport({ ratio: 1 })
})
