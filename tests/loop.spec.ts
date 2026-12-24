import type { Page } from '@playwright/test'
import { atRest, cameraAtRest, expect, openRoom, ROOMS, roomStatus, stopped, test, touch, turn, webgl } from './fixtures.ts'

const welcome = (page: Page) => page.getByRole('region', { name: 'Welcome to the Frances Lehman Loeb Art Center' })

/** Records the angle of the ring in every frame, and how it changed the short way round. */
const track = (page: Page) =>
  page.evaluate(() => {
    const angles: number[] = []
    const frame = () => {
      angles.push(parseFloat(document.querySelector<HTMLElement>('.scroller')!.style.getPropertyValue('--turn')))
      requestAnimationFrame(frame)
    }
    frame()
    Object.assign(window, { angles })
  })
const path = async (page: Page) => {
  const angles = await page.evaluate(() => (window as unknown as { angles: number[] }).angles)
  const steps = angles.slice(1).map((angle, i) => ((((angle - angles[i]! + 180) % 360) + 360) % 360) - 180)
  return { angles, steps, total: steps.reduce((sum, step) => sum + step, 0) }
}

test('scrolling on past the last work comes round to the first, and back again', async ({ page, isMobile }) => {
  await openRoom(page, 0)
  await track(page)
  const scroll = async (way: 1 | -1) => {
    if (isMobile) await touch(page, [{ from: { x: 200, y: way > 0 ? 560 : 260 }, to: { x: 200, y: way > 0 ? 260 : 560 } }])
    else {
      await page.mouse.move(640, 400)
      await page.mouse.wheel(0, 400 * way)
    }
    await stopped(page)
  }
  const seen: string[] = []
  for (let i = 0; i < 9; i++) {
    await scroll(1)
    seen.push((await roomStatus(page).textContent())!)
  }
  const { steps, total } = await path(page)
  // More than a full lap, always forward: never a rewind to the start.
  expect(total).toBeGreaterThan(400)
  expect(Math.min(...steps)).toBeGreaterThan(-15)
  expect(seen.some((text) => text.includes('work 5 of 5'))).toBe(true)
  expect(seen.some((text, i) => i > 0 && text.includes('work 1 of 5'))).toBe(true)
  await page.keyboard.press('1')
  await atRest(page)
  await scroll(-1)
  await expect(roomStatus(page)).toContainText(/work [45] of 5/)
})

test('a hundred quick steps reach no end, and the camera does not spin to catch up', async ({ page }) => {
  await openRoom(page, 0)
  await page.evaluate(async () => {
    for (let i = 0; i < 100; i++) {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
      await new Promise((done) => setTimeout(done, 20))
    }
  })
  const start = Date.now()
  await atRest(page)
  // One lap takes under three seconds at the camera's top speed. Twenty would take most of a minute.
  expect(Date.now() - start).toBeLessThan(10_000)
  await expect(roomStatus(page)).toContainText('work 1 of 5')
  await page.keyboard.press('ArrowLeft')
  await atRest(page)
  await expect(roomStatus(page)).toContainText('work 5 of 5')
})

test('jumps take the shorter way round', async ({ page }) => {
  await openRoom(page, 0)
  await track(page)
  await page.getByRole('button', { name: 'Index', exact: true }).click()
  await page.getByRole('complementary', { name: 'Index' }).getByRole('listitem').nth(4).getByRole('button').click()
  await atRest(page)
  expect(await turn(page)).toBe(288)
  expect(Math.round((await path(page)).total)).toBe(-72)
  await page.keyboard.press('2')
  await atRest(page)
  expect(Math.round((await path(page)).total)).toBe(72)
  await page.keyboard.press('End')
  await atRest(page)
  expect(Math.round((await path(page)).total)).toBe(-72)
})

test('the welcome guide is shown once, and its button leads to the first door', async ({ page }) => {
  await page.goto('/')
  await expect(welcome(page)).toBeVisible()
  await expect(webgl(page)).toBeAttached()
  const wide = await cameraAtRest(page)
  // It stands clear of the door in front.
  const door = (await page.locator('.target[aria-current]').boundingBox())!
  expect((await welcome(page).boundingBox())!.y).toBeGreaterThan(door.y + door.height - 1)
  // Nor does it cover the door on a phone held sideways.
  const size = page.viewportSize()!
  await page.setViewportSize({ width: 812, height: 375 })
  await cameraAtRest(page)
  const low = (await page.locator('.target[aria-current]').boundingBox())!
  expect((await welcome(page).boundingBox())!.y).toBeGreaterThan(low.y + low.height - 1)
  await page.setViewportSize(size)
  await cameraAtRest(page)
  await page.getByRole('button', { name: 'Enter Gallery' }).click()
  await expect(page.locator('.welcome')).toBeHidden()
  await expect(page.getByRole('button', { name: 'Enter Landscape, room 1 of 5' })).toBeFocused()
  expect(await cameraAtRest(page)).toBeGreaterThan(wide * 1.5)
  await expect(page.locator('.lobby')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1, name: ROOMS[0]! })).toBeVisible()
  await page.getByRole('button', { name: 'Return to Rotunda' }).click()
  await expect(page.locator('.lobby')).toBeVisible()
  await expect(page.locator('.welcome')).toHaveCount(0)
})

test('the first scroll dismisses the guide', async ({ page, isMobile }) => {
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  const wide = await cameraAtRest(page)
  if (isMobile) await touch(page, [{ from: { x: 200, y: 400 }, to: { x: 200, y: 200 } }])
  else {
    await page.mouse.move(640, 300)
    await page.mouse.wheel(0, 60)
  }
  await expect(page.locator('.welcome')).toBeHidden()
  await atRest(page)
  expect(await cameraAtRest(page)).toBeGreaterThan(wide * 1.3)
})

test('reduced motion dismisses the guide with a cut', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  await cameraAtRest(page)
  await page.evaluate(() => {
    const widths = new Set<number>()
    const frame = () => {
      widths.add(Math.round(document.querySelector('.target[aria-current]')!.getBoundingClientRect().width))
      requestAnimationFrame(frame)
    }
    frame()
    Object.assign(window, { widths })
  })
  await page.getByRole('button', { name: 'Enter Gallery' }).click()
  await expect(page.locator('.welcome')).toBeHidden()
  await page.waitForTimeout(400)
  expect(await page.evaluate(() => (window as unknown as { widths: Set<number> }).widths.size)).toBe(2)
})

test('nothing on the page shifts while the ring turns', async ({ page, isMobile }) => {
  for (const width of isMobile ? [320, 412] : [768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('/')
    await expect(webgl(page)).toBeAttached()
    const shifts = async (selectors: string[]) => {
      await page.evaluate((queries) => {
        const seen = new Set<string>()
        const frame = () => {
          seen.add(
            queries
              .map((query) => {
                const box = document.querySelector(query)?.getBoundingClientRect()
                return box && [box.x, box.y, box.width, box.height].map(Math.round).join()
              })
              .join(' '),
          )
          requestAnimationFrame(frame)
        }
        frame()
        Object.assign(window, { layouts: seen })
      }, selectors)
      for (let i = 0; i < 5; i++) {
        await page.keyboard.press('ArrowRight')
        await page.waitForTimeout(300)
      }
      await atRest(page)
      return page.evaluate(() => [...(window as unknown as { layouts: Set<string> }).layouts])
    }
    expect(await shifts(['.rotunda', '.hud', '.hud-enter']), `lobby at ${width}`).toHaveLength(1)
  }
})

test('a wall label never jumps from one work to another while it can be seen', async ({ page }) => {
  await openRoom(page, 0)
  await page.evaluate(() => {
    const swaps: number[] = []
    const label = document.querySelector<HTMLElement>('.wall-label')!
    let text = label.textContent
    let opacity = 1
    const frame = () => {
      const now = Number(label.style.opacity)
      if (label.textContent !== text) swaps.push(opacity, now)
      text = label.textContent
      opacity = now
      requestAnimationFrame(frame)
    }
    frame()
    Object.assign(window, { swaps })
  })
  for (const key of ['3', '5', '2']) {
    await page.keyboard.press(key)
    await atRest(page)
  }
  const swaps = await page.evaluate(() => (window as unknown as { swaps: number[] }).swaps)
  expect(swaps.length).toBeGreaterThan(0)
  expect(Math.max(...swaps)).toBeLessThan(0.05)
  await expect(page.locator('.wall-label')).toHaveCSS('opacity', '1')
})

test('changing the window size keeps the visitor at the same work', async ({ page }) => {
  await openRoom(page, 0)
  await page.keyboard.press('4')
  await atRest(page)
  for (const [width, height] of [[812, 375], [375, 812], [1280, 800], [700, 500]] as const) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(300)
    expect(await atRest(page)).toBe(216)
    await expect(roomStatus(page)).toContainText('work 4 of 5')
  }
})
