import type { Page } from '@playwright/test'
import { atRest as still, stepSpring, nearestTurn } from '../src/scene/spring.ts'
import { atRest, cameraAtRest, enterRoom, expect, loseContext, openRoom, ROOMS, roomStatus, test, webgl } from './fixtures.ts'

const next = (page: Page) => page.getByRole('button', { name: /^Door to .*, the next room$/ })
const home = (page: Page) => page.getByRole('button', { name: 'Door to the Rotunda' })
const heading = (page: Page, room: number) => page.getByRole('heading', { level: 1, name: ROOMS[room]! })

/** Records the box of an element, the phase of the handoff and the heading in every frame. */
type Sample = { t: number; width: number; phase?: string; title?: string }
const record = (page: Page, selector: string) =>
  page.evaluate((query) => {
    const samples: Sample[] = []
    const start = performance.now()
    const frame = () => {
      samples.push({
        t: performance.now() - start,
        width: document.querySelector(query)?.getBoundingClientRect().width ?? 0,
        phase: document.querySelector<HTMLElement>('.portal')?.dataset.phase,
        title: document.querySelector('h1')?.textContent ?? undefined,
      })
      requestAnimationFrame(frame)
    }
    frame()
    Object.assign(window, { samples })
  }, selector)
const samples = (page: Page) => page.evaluate(() => (window as unknown as { samples: Sample[] }).samples)

const boxWidth = (page: Page, selector: string) =>
  page.locator(selector).evaluate((el) => el.getBoundingClientRect().width)

test('every room has a door home and a door to the next room, in order', async ({ page }) => {
  await openRoom(page, 0)
  for (let room = 0; room < ROOMS.length; room++) {
    const after = (room + 1) % ROOMS.length
    await expect(heading(page, room)).toBeVisible()
    await expect(webgl(page)).toBeAttached()
    await expect(page.locator('.portal')).toHaveCount(0)
    await expect(home(page)).toHaveCount(1)
    await expect(next(page)).toHaveCount(1)
    await expect(next(page)).toHaveAccessibleName(`Door to ${ROOMS[after]}, the next room`)
    await next(page).focus()
    await page.keyboard.press('Enter')
    await expect(heading(page, after)).toBeVisible()
    await expect(heading(page, after)).toBeFocused()
  }
})

/** The names on the plaques, drawn on canvases that never join the page, so each drawing is noted as it is made. */
const signs = (page: Page) => page.evaluate(() => (window as unknown as { signs: string[] }).signs)
const noteSigns = (page: Page) =>
  page.addInitScript(() => {
    const noted: string[] = []
    Object.assign(window, { signs: noted })
    const original = CanvasRenderingContext2D.prototype.fillText
    CanvasRenderingContext2D.prototype.fillText = function (this: CanvasRenderingContext2D, text, x, y, max) {
      noted.push(`${text}|${this.font.includes('Silkscreen')}|${this.measureText(text).width <= (max ?? 0)}`)
      original.call(this, text, x, y, max)
    }
  })

test('a plaque over each door says where it leads', async ({ page, isMobile }) => {
  await noteSigns(page)
  await openRoom(page, 0)
  for (let room = 0; room < ROOMS.length; room++) {
    const after = ROOMS[(room + 1) % ROOMS.length]!
    await expect(heading(page, room)).toBeVisible()
    // In the pixel face, and short enough to be drawn without squeezing.
    // Small screens give the name its own line.
    for (const line of isMobile ? ['Next', after] : [`Next · ${after}`]) {
      await expect.poll(() => signs(page)).toContain(`${line}|true|true`)
    }
    await expect.poll(() => signs(page)).toContain('Rotunda|true|true')
    await page.getByRole('button', { name: /^Next room/ }).click()
  }
})

test('without WebGL the plaques fit over their doors', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : Reflect.apply(original, this, [type, ...rest])
    } as typeof original
  })
  await openRoom(page, 0, { gl: false })
  for (let room = 0; room < ROOMS.length; room++) {
    await expect(heading(page, room)).toBeVisible()
    await expect(page.locator('.door-sign')).toHaveText(['Rotunda', `Next · ${ROOMS[(room + 1) % ROOMS.length]}`])
    const fits = await page.locator('.door-sign').evaluateAll((all) => all.every((el) => el.scrollWidth <= el.clientWidth))
    expect(fits, ROOMS[room]).toBe(true)
    await page.getByRole('button', { name: /^Next room/ }).click()
  }
})

test('the doors stand clear of the work, and the mouse can use them', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A phone held upright is too narrow to show the doors beside a work')
  await openRoom(page, 1)
  const [work, left, right] = await Promise.all(
    [page.locator('.target[aria-current]'), home(page), next(page)].map(async (target) => (await target.boundingBox())!),
  )
  expect(left!.x + left!.width).toBeLessThan(work!.x)
  expect(right!.x).toBeGreaterThan(work!.x + work!.width)
  await page.mouse.click(left!.x + left!.width / 2, left!.y + left!.height / 2)
  await expect(page.getByRole('button', { name: 'Enter Light & Lens, room 2 of 5' })).toBeFocused()
  await enterRoom(page, 1)
  const box = (await next(page).boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await expect(heading(page, 2)).toBeVisible()
})

test('a door swings before the camera walks, and rapid clicks change nothing', async ({ page }) => {
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  const rest = await cameraAtRest(page)
  // The first door by its place, since the clicks below try to make another one current.
  await record(page, '.lobby .target:first-child')
  await page.evaluate(() => {
    const enter = document.querySelector<HTMLElement>('.hud-enter')!
    enter.click()
    enter.click()
    document.querySelectorAll<HTMLElement>('.lobby .target')[3]!.click()
    enter.dispatchEvent(new KeyboardEvent('keydown', { key: '4', bubbles: true, cancelable: true }))
    enter.click()
  })
  await expect(heading(page, 0)).toBeVisible()
  await expect(page.locator('.portal')).toHaveCount(0)
  const seen = await samples(page)
  const phases = seen.map((sample) => sample.phase).filter((phase, i, all) => phase && phase !== all[i - 1])
  expect(phases).toEqual(['open', 'cover', 'reveal'])
  const opening = seen.filter((sample) => sample.phase === 'open')
  expect(opening.every((sample) => sample.title === 'Loeb 3D Gallery')).toBe(true)
  const swing = opening.filter((sample) => sample.t < opening[0]!.t + 300)
  expect(Math.max(...swing.map((sample) => sample.width))).toBeLessThan(rest * 1.02)
  // Then the door comes steadily closer, never in one jump.
  expect(Math.max(...opening.map((sample) => sample.width))).toBeGreaterThan(rest * 2)
})

test('turning between works is damped, and settles square to the work', async ({ page }) => {
  await openRoom(page, 0)
  await page.keyboard.press('ArrowRight')
  await atRest(page)
  await cameraAtRest(page)
  const [work, stage] = await Promise.all(
    ['.target[aria-current]', '.stage'].map(async (query) => (await page.locator(query).boundingBox())!),
  )
  expect(Math.abs(work!.x + work!.width / 2 - (stage!.x + stage!.width / 2))).toBeLessThan(1.5)
})

test('keyboard focus turns the camera to a door, and back', async ({ page }) => {
  await openRoom(page, 0)
  await page.locator('.target[aria-current]').focus()
  await page.keyboard.press('Tab')
  await expect(home(page)).toBeFocused()
  const offCenter = () =>
    home(page).evaluate((el) => {
      const box = el.getBoundingClientRect()
      return Math.abs(box.left + box.width / 2 - innerWidth / 2)
    })
  await expect.poll(offCenter).toBeLessThan(2)
  await page.keyboard.press('Tab')
  await expect(next(page)).toBeFocused()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(page.locator('.target[aria-current]')).toBeFocused()
  await expect.poll(offCenter).toBeGreaterThan(50)
})

test('leaving from the close view closes the drawer and still arrives', async ({ page }) => {
  await openRoom(page, 4)
  await page.keyboard.press('3')
  await atRest(page)
  await page.getByRole('button', { name: 'Provenance', exact: true }).click()
  await page.getByRole('button', { name: 'Next room, Landscape' }).click()
  await expect(heading(page, 0)).toBeVisible()
  await expect(roomStatus(page)).toContainText('work 1 of 5')
})

test('Escape steps back: first the panel, then the room', async ({ page }) => {
  await openRoom(page, 3)
  await page.getByRole('button', { name: 'Index', exact: true }).click()
  await page.keyboard.press('Escape')
  await expect(heading(page, 3)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Enter Cross cultural, room 4 of 5' })).toBeFocused()
})

test('losing the 3D view while a door opens does not strand the visitor', async ({ page }) => {
  await openRoom(page, 0)
  await page.getByRole('button', { name: /^Next room/ }).click()
  await loseContext(page)
  await expect(heading(page, 1)).toBeVisible()
  await expect(page.locator('.portal')).toHaveCount(0)
  await expect(page.locator('main')).not.toHaveAttribute('inert')
})

test('reduced motion cuts: no wide opening, no swing, no walk', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  const first = await boxWidth(page, '.target[aria-current]')
  expect(await cameraAtRest(page)).toBeCloseTo(first, 0)
  await record(page, '.target[aria-current]')
  await page.getByRole('button', { name: 'Enter room' }).click()
  await expect(heading(page, 0)).toBeVisible()
  await expect(webgl(page)).toBeAttached()
  await next(page).focus()
  await page.keyboard.press('Enter')
  await expect(heading(page, 1)).toBeVisible()
  await page.getByRole('button', { name: 'Return to Rotunda' }).click()
  await expect(page.getByRole('button', { name: 'Enter Light & Lens, room 2 of 5' })).toBeFocused()
  expect((await samples(page)).filter((sample) => sample.phase)).toEqual([])
})

test('without WebGL the doors still swing and lead on', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : Reflect.apply(original, this, [type, ...rest])
    } as typeof original
  })
  await openRoom(page, 0, { gl: false })
  await expect(home(page)).toHaveCount(1)
  await next(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.room-door .door-leaf[data-open]')).toHaveCount(1)
  await expect(heading(page, 1)).toBeVisible()
  await home(page).focus()
  await page.keyboard.press('Enter')
  await expect(page.locator('.hud-title')).toHaveText('Light & Lens')
})

test('the camera spring never overshoots and takes the short way round', ({}, info) => {
  test.skip(info.project.name !== 'desktop', 'Runs once: it needs no browser')
  const state = still(0)
  let last = 0
  let steps = 0
  while (stepSpring(state, 1, 1 / 60, 0.36, 0.0005)) {
    expect(state.value).toBeGreaterThanOrEqual(last)
    expect(state.value).toBeLessThanOrEqual(1)
    last = state.value
    expect(++steps).toBeLessThan(120)
  }
  expect(state).toEqual({ value: 1, speed: 0 })
  expect(nearestTurn(0, 4.8, 5)).toBe(5)
  expect(nearestTurn(-0.5, 4, 5)).toBe(4.5)
  expect(nearestTurn(2, 1.5, 5)).toBe(2)
})

test('the room bar keeps its four buttons on one line on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Phones only')
  await openRoom(page, 0)
  for (const width of [360, 375, 412]) {
    await page.setViewportSize({ width, height: 800 })
    const tops = await page.locator('.room .site-bar > .quiet').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top))
    expect(new Set(tops).size, `${width} px`).toBe(1)
  }
})
