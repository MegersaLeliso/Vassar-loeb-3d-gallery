import type { Page } from '@playwright/test'
import { atRest as still, stepCapped } from '../src/scene/spring.ts'
import { atRest, cameraAtRest, enterRoom, expect, openRoom, ROOMS, test, turn, webgl } from './fixtures.ts'

interface Frame {
  t: number
  view: string
  /** Opacity of the light between views. 0 when there is none. */
  light: number
  /** The CSS hall can be seen. */
  css: boolean
  gl: boolean
  /** Left and right edge of each work or door in view, by its place round the room. */
  edges: ([number, number] | null)[]
}

/** Records what is on screen in every frame. */
const film = (page: Page) =>
  page.evaluate(() => {
    const frames: Frame[] = []
    const shoot = () => {
      const light = document.querySelector('.portal')
      const css = document.querySelector('.scene')
      frames.push({
        t: performance.now(),
        view: document.querySelector('h1')?.textContent ?? '',
        light: light && (light as HTMLElement).dataset.phase !== 'open' ? Number(getComputedStyle(light).opacity) : 0,
        css: css !== null && getComputedStyle(css).opacity !== '0',
        gl: document.querySelector('.webgl[data-ready]') !== null,
        edges: [...document.querySelectorAll('.webgl .target:not([data-door])')].map((el) => {
          const box = el.getBoundingClientRect()
          return box.width > 1 ? [box.left, box.right] : null
        }),
      })
      requestAnimationFrame(shoot)
    }
    shoot()
    Object.assign(window, { frames })
  })
const footage = (page: Page) => page.evaluate(() => (window as unknown as { frames: Frame[] }).frames)

/**
 * The largest step any edge near the middle of the screen makes between two drawn frames, as a share of the
 * screen's width, scaled to 60 frames a second so that a busy machine does not look like a jump.
 */
function largestStep(frames: Frame[], screen: number) {
  let worst = 0
  for (let i = 1; i < frames.length; i++) {
    const [a, b] = [frames[i - 1]!, frames[i]!]
    if (a.view !== b.view || !a.gl || !b.gl) continue
    b.edges.forEach((edge, index) => {
      const old = a.edges[index]
      if (!edge || !old) return
      for (const side of [0, 1] as const) {
        if (old[side] < 0 || old[side] > screen || edge[side] < 0 || edge[side] > screen) continue
        worst = Math.max(worst, Math.abs(edge[side] - old[side]) / screen / Math.max(1, (b.t - a.t) / 16.7))
      }
    })
  }
  return worst
}

const front = (page: Page) => page.locator('.webgl .target[aria-current]').boundingBox()
const inView = async (page: Page, selector: string) => {
  const width = page.viewportSize()!.width
  const boxes = await page.locator(selector).evaluateAll((all) => all.map((el) => el.getBoundingClientRect().toJSON() as DOMRect))
  return boxes.filter((box) => box.width > 1 && box.right > 0 && box.left < width).length
}

test('the lobby stays on its view from the middle until the visitor turns', async ({ page, isMobile }) => {
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  await cameraAtRest(page)
  const center = (await front(page))!.width
  if (!isMobile) expect(await inView(page, '.webgl .target')).toBe(3)
  await page.waitForTimeout(1200)
  expect((await front(page))!.width).toBeCloseTo(center, 0)
  await page.keyboard.press('2')
  await atRest(page)
  expect(await cameraAtRest(page)).toBeGreaterThan(center * 1.2)
})

test('a room opens from its middle, then glides to the first work', async ({ page, isMobile }) => {
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  await film(page)
  await page.getByRole('button', { name: 'Enter room' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Landscape' })).toBeVisible()
  await expect(webgl(page)).toBeAttached()
  await page.waitForTimeout(1300)
  const center = (await front(page))!.width
  // Both doors, and the works to either side.
  if (!isMobile) expect(await inView(page, '.webgl [data-door]')).toBe(2)
  const near = await cameraAtRest(page)
  expect(near).toBeGreaterThan(center * 1.2)
  if (!isMobile) expect(await inView(page, '.webgl [data-door]')).toBe(2)
  const frames = await footage(page)
  expect(frames.some((frame) => frame.view === 'Landscape' && frame.gl)).toBe(true)
  // The other hall is framed differently, so a glimpse of it would read as a jump.
  expect(frames.filter((frame) => frame.css && frame.light < 1)).toEqual([])
})

test('turning, wrapping and changing direction never jump', async ({ page }) => {
  await openRoom(page, 0)
  await film(page)
  // Back past the seam of the ring, reversed at once, then the longest jump, interrupted halfway.
  for (const key of ['ArrowLeft', 'ArrowLeft', 'ArrowRight', 'ArrowRight', 'ArrowRight']) {
    await page.keyboard.press(key)
    await page.waitForTimeout(120)
  }
  await page.keyboard.press('4')
  await page.waitForTimeout(350)
  await page.keyboard.press('2')
  await expect.poll(() => turn(page)).toBe(72)
  await cameraAtRest(page)
  const screen = page.viewportSize()!.width
  expect(largestStep(await footage(page), screen)).toBeLessThan(isPhone(screen) ? 0.12 : 0.05)
})

test('going to a door and back to a work never jumps', async ({ page }) => {
  await openRoom(page, 0)
  await page.keyboard.press('3')
  await atRest(page)
  await cameraAtRest(page)
  await film(page)
  await page.locator('.target[aria-current]').focus()
  await page.getByRole('button', { name: 'Door to the Rotunda' }).focus()
  await page.keyboard.press('Shift')
  await page.waitForTimeout(250)
  await page.keyboard.press('5')
  await page.waitForTimeout(250)
  await page.keyboard.press('1')
  await atRest(page)
  await cameraAtRest(page)
  const screen = page.viewportSize()!.width
  expect(largestStep(await footage(page), screen)).toBeLessThan(isPhone(screen) ? 0.12 : 0.05)
})

test('input during the opening hold ends it without a jump', async ({ page }) => {
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  await enterRoomNow(page)
  await film(page)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => turn(page)).toBe(72)
  await cameraAtRest(page)
  const screen = page.viewportSize()!.width
  expect(largestStep(await footage(page), screen)).toBeLessThan(isPhone(screen) ? 0.12 : 0.05)
})

test('the light covers the only cut, between two views', async ({ page }) => {
  await openRoom(page, 0)
  await film(page)
  await page.getByRole('button', { name: /^Next room/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: ROOMS[1]! })).toBeVisible()
  await cameraAtRest(page)
  const frames = await footage(page)
  const cut = frames.findIndex((frame) => frame.view === ROOMS[1])
  expect(frames[cut - 1]!.light).toBeGreaterThan(0.95)
  expect(frames.slice(cut).filter((frame) => frame.css && frame.light < 1)).toEqual([])
})

test('reduced motion opens rooms on the first work, with no glide', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  await enterRoom(page, 0)
  await film(page)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => turn(page)).toBe(72)
  await page.waitForTimeout(400)
  const poses = new Set((await footage(page)).map((frame) => JSON.stringify(frame.edges.map((edge) => edge?.map(Math.round)))))
  expect(poses.size).toBeLessThanOrEqual(2)
})

test('a long turn is a steady sweep', ({}, info) => {
  test.skip(info.project.name !== 'desktop', 'Runs once: it needs no browser')
  const state = still(0)
  let last = 0
  for (let i = 0; i < 600 && stepCapped(state, 3, 1 / 60, 0.36, 0.0005, 1.9); i++) {
    expect(state.value - last).toBeLessThanOrEqual(1.9 / 60 + 1e-9)
    expect(state.value).toBeGreaterThanOrEqual(last)
    last = state.value
  }
  expect(state).toEqual({ value: 3, speed: 0 })
})

function isPhone(width: number) {
  return width < 600
}

async function enterRoomNow(page: Page) {
  await page.getByRole('button', { name: 'Enter room' }).click()
  await expect(page.locator('main.room')).toBeVisible()
  await expect(webgl(page)).toBeAttached()
  await expect(page.locator('.portal')).toHaveCount(0)
}
