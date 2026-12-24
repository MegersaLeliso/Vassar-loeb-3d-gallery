import type { Page } from '@playwright/test'
import { coast, damp, stepSpring } from '../src/scene/spring.ts'
import { atRest, cameraAtRest, drawer, expect, openRoom, roomStatus, stopped, test, touch, webgl } from './fixtures.ts'

/** Bays per second, as in HallCanvas.tsx. */
const TOP_TURN = 1.9

/** Records where the camera faces in every frame, in bays that keep counting past the last one. */
const record = (page: Page) =>
  page.evaluate(() => {
    const path: [t: number, heading: number][] = []
    const frame = (t: number) => {
      path.push([t, Number(document.querySelector<HTMLElement>('.hall-canvas canvas')!.dataset.heading)])
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    Object.assign(window, { path })
  })
const recorded = (page: Page) => page.evaluate(() => (window as unknown as { path: [number, number][] }).path)
const heading = (page: Page) => page.locator('.hall-canvas canvas').evaluate((el) => Number((el as HTMLElement).dataset.heading))
/** How far a heading is from the nearest bay. */
const offBay = (at: number) => Math.abs(at - Math.round(at))

/** One way only, and never faster than the camera may turn, so nothing snapped. A drawn frame counts for at most 1/30 s. */
function expectSmooth(path: [number, number][], way: 1 | -1) {
  for (let i = 1; i < path.length; i++) {
    const step = (path[i]![1] - path[i - 1]![1]) * way
    const frames = Math.max(1, Math.ceil((path[i]![0] - path[i - 1]![0]) / 16.7))
    expect(step).toBeGreaterThan(-0.0005)
    expect(step).toBeLessThan((TOP_TURN / 30) * frames + 0.001)
  }
}

/** One gesture along the room, of about this many screen pixels. */
async function scroll(page: Page, isMobile: boolean, pixels: number) {
  if (isMobile) {
    const from = pixels > 0 ? 600 : 250
    return touch(page, [{ from: { x: 200, y: from }, to: { x: 200, y: from - pixels } }], 20)
  }
  await page.mouse.move(640, 400)
  const notches = Math.abs(Math.round(pixels / 50))
  for (let i = 0; i < notches; i++) {
    await page.mouse.wheel(0, 50 * Math.sign(pixels))
    await page.waitForTimeout(40)
  }
}

test('scrolling is one continuous move that rests where the visitor stops', async ({ page, isMobile }) => {
  await openRoom(page, 0)
  await record(page)
  await scroll(page, isMobile, 250)
  await stopped(page)
  const rest = await heading(page)
  expect(rest).toBeGreaterThan(0.3)
  // Between two works, and it stays there.
  await page.waitForTimeout(700)
  expect(await heading(page)).toBe(rest)
  expectSmooth(await recorded(page), 1)
})

test('passing works on the way does not slow the camera', async ({ page, isMobile }) => {
  test.skip(isMobile, 'A steady speed needs a wheel')
  await openRoom(page, 0)
  await record(page)
  await scroll(page, false, 1500)
  await stopped(page)
  const path = await recorded(page)
  expectSmooth(path, 1)
  expect(path.at(-1)![1]).toBeGreaterThan(3)
  // Speed over a tenth of a second, from the first work passed to the last. A detent would show as a dip.
  const speeds = path
    .map(([t, at], i) => ({ at, speed: i < 6 ? 0 : ((at - path[i - 6]![1]) * 1000) / (t - path[i - 6]![0]) }))
    .filter(({ at }) => at > 0.7 && at < 2.3)
    .map(({ speed }) => speed)
  expect(speeds.length).toBeGreaterThan(10)
  expect(Math.min(...speeds)).toBeGreaterThan(Math.max(...speeds) * 0.55)
})

test('scrolling back over the seam of the ring is as smooth as anywhere else', async ({ page, isMobile }) => {
  await openRoom(page, 0)
  await record(page)
  for (let i = 0; i < 2; i++) await scroll(page, isMobile, -250)
  await stopped(page)
  expect(await heading(page)).toBeLessThan(-0.8)
  await expect(roomStatus(page)).toContainText(/work [345] of 5/)
  expectSmooth(await recorded(page), -1)
})

for (const by of ['wheel', 'press'] as const) {
  test(`a ${by} takes over from a move to another work at once`, async ({ page, isMobile }) => {
    test.skip(by === 'wheel' && isMobile, 'Phones have no wheel')
    await openRoom(page, 0)
    if (!isMobile) await page.mouse.move(640, 400)
    await record(page)
    await page.keyboard.press('3')
    await expect.poll(() => heading(page), { intervals: [20] }).toBeGreaterThan(0.4)
    if (by === 'wheel') await page.mouse.wheel(0, 20)
    else if (isMobile) await touch(page, [{ from: { x: 200, y: 400 }, to: { x: 200, y: 398 } }], 2)
    else await page.mouse.down()
    const taken = await heading(page)
    await stopped(page)
    const rest = await heading(page)
    // It slows down from its own speed, short of the work it was going to, and does not go there later.
    expect(rest).toBeLessThan(Math.min(1.95, taken + 0.6))
    await page.waitForTimeout(500)
    expect(await heading(page)).toBe(rest)
    expectSmooth(await recorded(page), 1)
    // A tap that stops the room opens nothing, such as a door that was passing.
    if (isMobile) await expect(page.locator('.view')).toHaveCount(1)
  })
}

test('the wheel turns the camera from a door that has keyboard focus', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Phones have no wheel')
  await openRoom(page, 0)
  await page.locator('.target[aria-current]').focus()
  await page.keyboard.press('Shift')
  await page.locator('[data-door="next"]').focus()
  await expect.poll(async () => offBay(await heading(page))).toBeGreaterThan(0.45)
  await cameraAtRest(page)
  const door = await heading(page)
  await record(page)
  await scroll(page, false, 100)
  await stopped(page)
  expect(await heading(page)).toBeGreaterThan(door + 0.15)
  expectSmooth(await recorded(page), 1)
})

test('a sideways drag moves the room with the finger', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Touch only')
  await openRoom(page, 0)
  await record(page)
  await touch(page, [{ from: { x: 300, y: 400 }, to: { x: 160, y: 402 } }], 14)
  await stopped(page)
  const rest = await heading(page)
  expect(rest).toBeGreaterThan(0.3)
  expect(rest).toBeLessThan(1.3)
  expectSmooth(await recorded(page), 1)
})

test('Previous, Next and the Index still arrive squarely on a work', async ({ page, isMobile }) => {
  await openRoom(page, 0)
  await scroll(page, isMobile, 150)
  await stopped(page)
  const from = await heading(page)
  expect(offBay(from)).toBeGreaterThan(0.05)
  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await atRest(page)
  expect(await heading(page)).toBeCloseTo(Math.floor(from + 0.15) + 1, 1)
  await page.getByRole('button', { name: 'Previous', exact: true }).click()
  await atRest(page)
  await page.getByRole('button', { name: 'Index', exact: true }).click()
  await page.getByRole('complementary', { name: 'Index' }).getByRole('listitem').nth(3).getByRole('button').click()
  await atRest(page)
  await expect(roomStatus(page)).toContainText('work 4 of 5')
})

test('Provenance moves in squarely from between two works, and scrolling on moves out again', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The drawer covers the lower half of a phone')
  await openRoom(page, 0)
  const width = () => cameraAtRest(page)
  await scroll(page, false, 150)
  await stopped(page)
  await page.getByRole('button', { name: 'Provenance', exact: true }).click()
  await expect(drawer(page)).toBeVisible()
  await atRest(page)
  const close = await width()
  await page.mouse.move(400, 400)
  await page.mouse.wheel(0, 180)
  await stopped(page)
  expect(offBay(await heading(page))).toBeGreaterThan(0.3)
  expect(await width()).toBeLessThan(close)
})

test('with reduced motion a scroll shows whole works only', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Runs once, with a wheel')
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openRoom(page, 0)
  await record(page)
  await scroll(page, false, 300)
  await page.waitForTimeout(400)
  expect([...new Set((await recorded(page)).map(([, at]) => at))]).toEqual([0, 1])
  await expect(webgl(page)).toBeAttached()
})

test('damping is the same at any frame rate, and comes to rest', ({}, info) => {
  test.skip(info.project.name !== 'desktop', 'Runs once: it needs no browser')
  const after = (rate: number) => {
    let value = 0
    for (let i = 0; i < rate / 2; i++) value = damp(value, 1, 7, 1 / rate, 0.0001)
    return value
  }
  expect(after(30)).toBeCloseTo(after(120), 6)
  let value = 1
  for (let i = 0; i < 120; i++) value = damp(value, 0, 7, 1 / 60, 0.002)
  expect(value).toBe(0)

  // Taken over at full speed, the camera stops at the place given to it without passing it.
  const state = { value: 0, speed: TOP_TURN }
  const goal = coast(TOP_TURN, 0.46)
  for (let i = 0; i < 600 && stepSpring(state, goal, 1 / 60, 0.36, 0.0005); i++) expect(state.value).toBeLessThanOrEqual(goal + 1e-9)
  expect(state).toEqual({ value: goal, speed: 0 })
})
