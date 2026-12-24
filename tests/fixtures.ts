import { test as base, expect, type Page } from '@playwright/test'

/** Fails any test whose page logged an error, threw, or could not load a file. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('console', (message) => {
        if (message.type() === 'error') problems.push(`console: ${message.text()}`)
      })
      page.on('pageerror', (error) => problems.push(`page: ${error.message}`))
      page.on('requestfailed', (request) => {
        problems.push(`request: ${request.url()} ${request.failure()?.errorText}`)
      })
      page.on('response', (response) => {
        if (response.status() >= 400) problems.push(`response: ${response.status()} ${response.url()}`)
        // The preview server answers a missing file with index.html and 200.
        const type = response.headers()['content-type'] ?? ''
        if (/\/assets\/(lobby|rooms)\/.*\.(jpe?g|png|webp)$/.test(response.url()) && response.ok() && !type.startsWith('image/')) {
          problems.push(`not an image: ${response.url()}`)
        }
      })
      await use(problems)
      expect(problems, 'console, page and asset errors').toEqual([])
    },
    { auto: true },
  ],
})

export { expect }

export const ROOMS = ['Landscape', 'Light & Lens', 'Bodies memory', 'Cross cultural', 'Scale & Space']

export const webgl = (page: Page) => page.locator('.webgl[data-ready]')
export const turn = (page: Page) =>
  page.locator('.scroller').evaluate((el) => Math.round(parseFloat(el.style.getPropertyValue('--turn'))) % 360)
/** Waits until the ring and then the camera have stopped, squarely on a bay. A moving ring can pass through a bay's exact angle. */
export async function atRest(page: Page) {
  let last = NaN
  await expect
    .poll(
      async () => {
        const now = await turn(page)
        const still = now === last && now % 72 === 0
        last = now
        return still
      },
      { intervals: [250] },
    )
    .toBe(true)
  // The camera follows the ring a moment later. Until then a work may still be out of view.
  if (await webgl(page).count()) await cameraAtRest(page)
  return last
}
/** Waits until the camera has held still for this long, and returns the width on screen of the bay in front. */
export const cameraAtRest = (page: Page, ms = 150) =>
  page.evaluate(
    (hold) =>
      new Promise<number>((resolve) => {
        let last = NaN
        let since = performance.now()
        const frame = () => {
          // Its right edge moves whether the camera turns or comes closer.
          const box = document.querySelector('.webgl .target[aria-current]')?.getBoundingClientRect()
          const edge = box?.right ?? NaN
          const moving = document.querySelector<HTMLElement>('.hall-canvas canvas')?.dataset.camera !== 'rest'
          if (moving || !(Math.abs(edge - last) < 0.02)) since = performance.now()
          last = edge
          if (box && performance.now() - since > hold) resolve(box.width)
          else requestAnimationFrame(frame)
        }
        frame()
      }),
    ms,
  )
/** Waits until the camera has stopped, wherever that is. A room may be left standing between two works. */
export async function stopped(page: Page) {
  // The last of a wheel or a flick may still be on its way.
  await page.waitForTimeout(150)
  await cameraAtRest(page, 300)
}
export const roomStatus = (page: Page) => page.locator('.room-strip [role=status]')
export const drawer = (page: Page) => page.getByRole('complementary', { name: 'Provenance' })

export async function openRoom(page: Page, room: number, { gl = true } = {}) {
  await page.goto('/')
  if (gl) await expect(webgl(page)).toBeAttached()
  await enterRoom(page, room, { gl })
}

export async function enterRoom(page: Page, room: number, { gl = true } = {}) {
  // Seen through a door the lobby is visible too, but not yet entered.
  await expect(page.locator('.portal')).toHaveCount(0)
  await expect(page.locator('.lobby')).toBeVisible()
  await page.keyboard.press(String(room + 1))
  await expect(page.locator('.hud-title')).toHaveText(ROOMS[room]!)
  await expect.poll(() => turn(page)).toBe(room * 72)
  await page.getByRole('button', { name: 'Enter room' }).click()
  await expect(page.getByRole('heading', { level: 1, name: ROOMS[room]! })).toBeVisible()
  await expect(page.locator('.portal')).toHaveCount(0)
  if (!gl) return
  await expect(webgl(page)).toBeAttached()
  await cameraAtRest(page)
}

/** Loses the WebGL context of the hall on screen, or of the one being walked into, as a crashed or busy GPU would. */
export const loseContext = (page: Page, which: 'first' | 'last' = 'first') =>
  page.locator('.hall-canvas canvas')[which]().evaluate((canvas: HTMLCanvasElement) => {
    canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!.loseContext()
  })

type Point = { x: number; y: number }

/** Real touches through the browser's own input pipeline, one entry per finger. */
export async function touch(page: Page, fingers: { from: Point; to: Point }[], steps = 12) {
  const client = await page.context().newCDPSession(page)
  const at = (t: number) =>
    fingers.map(({ from, to }, id) => ({ id, x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }))
  await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at(0) })
  for (let i = 1; i <= steps; i++) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: at(i / steps) })
    await page.waitForTimeout(16)
  }
  await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await client.detach()
}
