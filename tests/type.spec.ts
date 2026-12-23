import type { Page } from '@playwright/test'
import { expect, openRoom, ROOMS, test, webgl } from './fixtures.ts'

const styles = (page: Page, selector: string) =>
  page.locator(selector).evaluateAll((elements) =>
    elements.map((element) => {
      const { fontFamily, fontSize, webkitFontSmoothing } = getComputedStyle(element) as CSSStyleDeclaration & {
        webkitFontSmoothing: string
      }
      return { pixel: fontFamily.startsWith('Silkscreen'), size: parseFloat(fontSize), smoothing: webkitFontSmoothing }
    }),
  )

/** Every match is in the pixel face, unsmoothed, at a size where each of its dots is a whole number of half pixels. */
async function isPixel(page: Page, selector: string) {
  const found = await styles(page, selector)
  expect(found.length, selector).toBeGreaterThan(0)
  for (const { pixel, size, smoothing } of found) {
    expect(pixel, selector).toBe(true)
    expect(size % 8, selector).toBe(0)
    expect(['none', undefined], selector).toContain(smoothing)
  }
}
async function isPlain(page: Page, selector: string) {
  const found = await styles(page, selector)
  expect(found.length, selector).toBeGreaterThan(0)
  for (const { pixel, smoothing } of found) {
    expect(pixel, selector).toBe(false)
    expect(smoothing, selector).not.toBe('none')
  }
}

test('names, room titles and the way in are pixel type; everything about the works is not', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('.welcome')).toBeVisible()
  expect(await page.evaluate(async () => (await document.fonts.load('16px Silkscreen')).length)).toBeGreaterThan(0)
  for (const selector of ['.site-name', '.welcome h2', '.welcome .action', '.hud-title', '.hud-enter']) {
    await isPixel(page, selector)
  }
  await isPlain(page, '.welcome p')

  await openRoom(page, 0)
  await isPixel(page, '.room h1')
  await isPlain(page, '.wall-label, .wall-label *')
  await page.getByRole('button', { name: 'Provenance' }).click()
  await isPixel(page, '.slide-over h2')
  await isPlain(page, '.provenance-title, .slide-over h3, .slide-over dt, .slide-over dd, .slide-over .action')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Index', exact: true }).click()
  await isPixel(page, '.slide-over h2')
  await isPlain(page, '.index-list *')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Catalogue', exact: true }).click()
  await isPlain(page, '.page-title')
})

test('nothing moves up or down when the pixel font arrives late', async ({ page, isMobile }) => {
  let release = () => {}
  const held = new Promise<void>((resolve) => (release = resolve))
  await page.route('**/*silkscreen*', async (route) => {
    await held
    await route.continue()
  })
  const rows = () =>
    page.evaluate(() =>
      ['.site-name', '.rotunda', '.welcome', '.welcome h2', '.welcome .action', '.hud', '.hud-title', '.hud-enter'].map((query) => {
        const { top, height } = document.querySelector(query)!.getBoundingClientRect()
        return [query, Math.round(top), Math.round(height)].join(' ')
      }),
    )
  const loaded = () => page.evaluate(() => document.fonts.check('16px Silkscreen'))
  const widths = isMobile ? [320, 375, 412] : [600, 768, 1280]
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.locator('.welcome')).toBeVisible()
  const before: string[][] = []
  for (const width of widths) {
    await page.setViewportSize({ width, height: 800 })
    before.push(await rows())
  }
  expect(await loaded()).toBe(false)
  release()
  await expect.poll(loaded).toBe(true)
  for (const [i, width] of widths.entries()) {
    await page.setViewportSize({ width, height: 800 })
    expect(await rows(), `at ${width}`).toEqual(before[i])
  }
})

test('every room name fits one line and the welcome stands clear of the side doors', async ({ page, isMobile }) => {
  await page.goto('/')
  await page.evaluate(() => document.fonts.load('16px Silkscreen'))
  await expect(webgl(page)).toBeAttached()
  for (const width of isMobile ? [320, 412, 481] : [600, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    for (let i = 0; i < ROOMS.length; i++) {
      await page.keyboard.press(String(i + 1))
      await expect(page.locator('.hud-title')).toHaveText(ROOMS[i]!)
      const title = (await page.locator('.hud-title').boundingBox())!
      expect(title.height, `${ROOMS[i]} at ${width}`).toBeLessThanOrEqual(30)
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
  await page.evaluate(() => sessionStorage.clear())
  await page.setViewportSize({ width: 812, height: 375 })
  await page.reload()
  await expect(page.locator('.welcome')).toBeVisible()
  const title = (await page.locator('.welcome h2').boundingBox())!
  // The side doors end about 160px in from each edge.
  expect(title.x).toBeGreaterThan(160)
})
