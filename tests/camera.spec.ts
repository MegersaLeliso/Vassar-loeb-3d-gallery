import type { Page } from '@playwright/test'
import { atRest as still, stepCapped } from '../src/scene/spring.ts'
import { atRest, cameraAtRest, enterRoom, expect, openRoom, ROOMS, test, turn, webgl } from './fixtures.ts'

interface Frame {
  t: number
  view: string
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
      const css = document.querySelector('.scene')
      frames.push({
        t: performance.now(),
        view: document.querySelector('h1')?.textContent ?? '',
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
  await page.waitForTimeout(1500)
  const center = (await front(page))!.width
  // Both doors, and the works to either side.
  if (!isMobile) expect(await inView(page, '.webgl [data-door]')).toBe(2)
  const near = await cameraAtRest(page)
  expect(near).toBeGreaterThan(center * 1.2)
  if (!isMobile) expect(await inView(page, '.webgl [data-door]')).toBe(2)
  const frames = await footage(page)
  expect(frames.some((frame) => frame.view === 'Landscape' && frame.gl)).toBe(true)
  // The other hall is framed differently, so a glimpse of it would read as a jump.
  expect(frames.filter((frame) => frame.css)).toEqual([])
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

/** Follows the front work of the next view, first through the doorway and then past it. */
const track = (page: Page) =>
  page.evaluate(() => {
    const steps: Step[] = []
    const shoot = () => {
      const view = [...document.querySelectorAll('.view')].at(-1)!
      const canvas = view.querySelector<HTMLElement>('canvas')
      const box = view.querySelector('.webgl .target[aria-current]')?.getBoundingClientRect()
      const portal = document.querySelector('.portal')
      steps.push({
        t: performance.now(),
        phase: canvas?.dataset.passage,
        ahead: Number(canvas?.dataset.ahead),
        views: document.querySelectorAll('.view').length,
        edges: box && box.width > 1 ? [box.left, box.right, box.top, box.bottom] : undefined,
        cover: portal ? getComputedStyle(portal).backgroundColor : 'none',
      })
      requestAnimationFrame(shoot)
    }
    shoot()
    Object.assign(window, { steps })
  })
interface Step {
  t: number
  phase?: string
  ahead: number
  views: number
  edges?: number[]
  cover: string
}

for (const [name, from, button, to] of [
  ['the Rotunda to a room', undefined, 'Enter room', ROOMS[0]!],
  ['a room to the next', 0, /^Next room/, ROOMS[1]!],
  ['a room to the Rotunda', 2, 'Return to Rotunda', 'Loeb 3D Gallery'],
] as const) {
  test(`from ${name} the camera follows one path, with no cut and no cover`, async ({ page }) => {
    if (from === undefined) {
      await page.goto('/')
      await expect(webgl(page)).toBeAttached()
      await cameraAtRest(page)
    } else await openRoom(page, from)
    await track(page)
    await page.getByRole('button', { name: button }).click()
    await expect(page.getByRole('heading', { level: 1, name: to })).toBeVisible()
    await expect.poll(() => page.locator('.hall-canvas canvas').getAttribute('data-passage')).toBe('arrived')
    const steps = await page.evaluate(() => (window as unknown as { steps: Step[] }).steps)
    // Nothing is ever drawn over the views.
    expect([...new Set(steps.map(({ cover }) => cover))].filter((cover) => cover !== 'none')).toEqual(['rgba(0, 0, 0, 0)'])

    const walk = steps.filter(({ phase }) => phase === 'walk' || phase === 'crossed')
    // The next view is already there while the old one is, and carries on without it.
    expect(walk[0]!.views).toBe(2)
    expect(walk.at(-1)!.views).toBe(1)
    const { width, height } = page.viewportSize()!
    for (let i = 1; i < walk.length; i++) {
      const [a, b] = [walk[i - 1]!, walk[i]!]
      // Always forward, never faster than the walk allows, whatever the machine is doing. One drawn frame is at most 1/30 s.
      expect(b.ahead).toBeLessThanOrEqual(a.ahead)
      const frames = Math.max(1, Math.ceil((b.t - a.t) / 16.7))
      expect(a.ahead - b.ahead).toBeLessThan(0.3 * frames)
      // The work ahead only ever grows, by a little at a time, also where one view hands over to the other.
      expect(a.edges && b.edges).toBeTruthy()
      a.edges!.forEach((edge, side) => {
        const share = Math.abs(b.edges![side]! - edge) / (side < 2 ? width : height)
        expect(share).toBeLessThan(0.012 * frames)
      })
    }
  })
}

test('turning away while still walking in carries on without a jump', async ({ page }) => {
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  await enterRoomNow(page)
  await film(page)
  await expect(page.locator('.hall-canvas canvas')).toHaveAttribute('data-passage', 'crossed')
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => turn(page)).toBe(288)
  await cameraAtRest(page)
  const screen = page.viewportSize()!.width
  expect(largestStep(await footage(page), screen)).toBeLessThan(isPhone(screen) ? 0.12 : 0.05)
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
  // Watched every frame, because the glide that follows is short.
  await page.waitForFunction(() => !document.querySelector('.portal') && document.querySelector('.room .webgl[data-ready]'))
}
