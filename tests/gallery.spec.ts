import type { Page } from '@playwright/test'
import { atRest, ROOMS, drawer, enterRoom, expect, loseContext, openRoom, roomStatus, stopped, test, touch, turn, webgl } from './fixtures.ts'

test('lobby scrolls round and settles on a door', async ({ page, isMobile }) => {
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  if (isMobile) await touch(page, [{ from: { x: 200, y: 560 }, to: { x: 200, y: 160 } }])
  else {
    await page.mouse.move(640, 400)
    await page.mouse.wheel(0, 440)
  }
  await expect(page.locator('.hud-title')).not.toHaveText('Landscape')
  // At rest it always faces a door squarely.
  await atRest(page)
})

test('room scrolls on to other works, and arrows wrap', async ({ page, isMobile }) => {
  await openRoom(page, 0)
  await expect(roomStatus(page)).toContainText('work 1 of 5')
  if (isMobile) {
    await touch(page, [{ from: { x: 200, y: 560 }, to: { x: 200, y: 160 } }])
    await expect(roomStatus(page)).not.toContainText('work 1 of 5')
    await stopped(page)
    const before = await turn(page)
    await touch(page, [{ from: { x: 320, y: 330 }, to: { x: 90, y: 335 } }], 6)
    await stopped(page)
    expect(await turn(page)).toBeGreaterThan(before + 40)
  } else {
    await page.mouse.move(640, 400)
    await page.mouse.wheel(0, 440)
    await expect(roomStatus(page)).toContainText('work 2 of 5')
    await expect.poll(() => turn(page)).toBe(72)
    for (let i = 0; i < 2; i++) {
      await page.keyboard.press('ArrowLeft')
      await atRest(page)
    }
    await expect(roomStatus(page)).toContainText('work 5 of 5')
  }
})

test('a turn that is interrupted still arrives', async ({ page }) => {
  await openRoom(page, 4)
  await page.keyboard.press('3')
  await expect.poll(() => turn(page)).toBeGreaterThan(5)
  // What a browser does when focus or a screen reader lands on a bay that is out of view.
  await page.locator('.target').nth(2).evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await expect.poll(() => turn(page)).toBe(144)
  await expect(roomStatus(page)).toContainText('work 3 of 5')
  // The ring must also be free again afterwards.
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => turn(page)).toBe(216)
})

test('Index drawer opens, travels and closes', async ({ page }) => {
  await openRoom(page, 3)
  const button = page.getByRole('button', { name: 'Index', exact: true })
  await button.click()
  await expect(button).toHaveAttribute('aria-expanded', 'true')
  const index = page.getByRole('complementary', { name: 'Index' })
  await expect(index.getByRole('listitem')).toHaveCount(5)
  await index.getByRole('button', { name: /Rice Inflation Satire/ }).click()
  await expect(roomStatus(page)).toContainText('work 2 of 5')
  await page.keyboard.press('Escape')
  await expect(button).toHaveAttribute('aria-expanded', 'false')
  await expect(button).toBeFocused()
})

test('Return to Rotunda faces the door just left', async ({ page }) => {
  await openRoom(page, 2)
  await page.getByRole('button', { name: 'Return to Rotunda' }).click()
  await expect(page.locator('.hud-title')).toHaveText('Bodies memory')
  await expect(page.getByRole('button', { name: 'Enter Bodies memory, room 3 of 5' })).toBeFocused()
})

test('clicking the bare wall of a bay opens its provenance', async ({ page }) => {
  await openRoom(page, 0)
  await page.keyboard.press('2')
  await atRest(page)
  const work = (await page.locator('.target[aria-current]').boundingBox())!
  const wall = { x: work.x + work.width / 2, y: work.y - 25 }
  // The 3D scene itself must take this click, not a button or label laid over it.
  expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.tagName, wall)).toBe('CANVAS')
  await page.mouse.click(wall.x, wall.y)
  await expect(drawer(page)).toBeVisible()
  await expect(roomStatus(page)).toContainText('work 2 of 5')
  await expect.poll(async () => (await page.locator('.target[aria-current]').boundingBox())!.width).not.toBe(work.width)
  await page.keyboard.press('Escape')
  await expect(page.locator('.target[aria-current]')).toBeFocused()
})

/** Every work now has a record, so a made-up gap is served to one test only. The real files are not changed. */
async function withMissingRecord(page: Page) {
  await page.route('**/room-01-landscape/meta.json', async (route) => {
    const response = await route.fetch()
    const room = await response.json()
    for (const key of ['title', 'artist', 'date', 'medium', 'dimensions', 'accessionNumber', 'exhibition']) room.items[0][key] = null
    await route.fulfill({ response, json: room })
  })
}

test('a work with no museum record says so', async ({ page }) => {
  await withMissingRecord(page)
  await openRoom(page, 0)
  // The wall stays quiet. The full notice is in the drawer.
  await expect(page.locator('.wall-label')).toHaveText('Work 1Draft label')
  await expect(page.locator('.room-name p')).toHaveText('1\u00a0museum record needed')
  await page.locator('.wall-label').click()
  await expect(drawer(page)).toContainText('Work awaiting museum record')
  await expect(drawer(page)).toContainText('The museum record for this work has not been confirmed yet.')
  await expect(drawer(page).locator('dd', { hasText: 'Not confirmed' })).toHaveCount(6)
  await page.keyboard.press('Escape')
  await expect(drawer(page)).toBeHidden()
})

test('the two replacement works show their facts and leave gaps as gaps', async ({ page }) => {
  const fact = (name: string) => drawer(page).locator('dt', { hasText: name }).locator('xpath=../dd')
  const works = [
    { room: 0, title: /^Looking through the Snow Tunnel/, artist: 'Mark Klett (American, b. 1952)', number: '1983.42', size: '16 x 19 7/8 in. (40.6 x 50.5 cm)' },
    { room: 3, title: 'Irises', artist: 'Waichi Hayashi (Japanese, b. 1951)', number: '1991.12.20', size: 'Not confirmed' },
  ]
  for (const { room, title, artist, number, size } of works) {
    await openRoom(page, room)
    await page.locator('.wall-label').click()
    await expect(drawer(page).getByText(title, { exact: true })).toBeVisible()
    await expect(fact('Artist')).toHaveText(artist)
    await expect(fact('Accession number')).toHaveText(number)
    await expect(fact('Dimensions')).toHaveText(size)
    await expect(drawer(page)).not.toContainText('has not been confirmed yet.')
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Index', exact: true }).click()
    const index = page.getByRole('complementary', { name: 'Index' })
    await expect(index.getByRole('listitem')).toHaveCount(5)
    await expect(index.getByRole('listitem').first()).toContainText(title)
  }
})

test('the drawer quotes the caption credit as plain text, and leaves out what a caption lacks', async ({ page }) => {
  const names = () => drawer(page).locator('dt').allTextContents()
  const fact = (name: string) => drawer(page).locator('dt', { hasText: name }).locator('xpath=../dd')
  await openRoom(page, 0)
  await page.getByRole('button', { name: 'Provenance', exact: true }).click()
  await expect(fact('Credit in the source caption')).toHaveText('Museum purchase')
  expect(await names()).not.toContain('Copyright in the source caption')
  await page.keyboard.press('5')
  await expect(fact('Copyright in the source caption')).toHaveText('© Lisa Sanditz')
  await expect(fact('Credit in the source caption')).toHaveText('Purchase, gift of Mrs. Frederick Ferris Thompson, by exchange')
})

test('the gallery neither loads nor shows any rights status', async ({ page }) => {
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url()))
  await openRoom(page, 3)
  await page.getByRole('button', { name: 'Provenance', exact: true }).click()
  await expect(drawer(page)).toContainText('Irises')
  await expect(page.locator('body')).not.toContainText(/rights|pending verification|not permission/i)
  await page.getByRole('button', { name: 'Open booklet' }).click()
  await expect(page.getByRole('dialog', { name: /booklet/ })).not.toContainText(/rights|pending/i)
  expect(asked.some((url) => url.endsWith('/meta.json'))).toBe(true)
  expect(asked.filter((url) => url.includes('rights'))).toEqual([])
})

test('no room asks for a museum record or shows a retired work', async ({ page }) => {
  // Ten walks through a door.
  test.setTimeout(120_000)
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  for (const [index, name] of ROOMS.entries()) {
    await enterRoom(page, index)
    await expect(page.locator('.room-name p')).toHaveCount(0)
    await page.getByRole('button', { name: 'Index', exact: true }).click()
    await expect(page.getByRole('complementary', { name: 'Index' })).not.toContainText(/awaiting museum record|Tiger|Voyage/)
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Return to Rotunda' }).click()
    await expect(page.locator('.hud-title')).toHaveText(name)
    await expect(page.locator('.hud')).not.toContainText('needed')
    // The room and the lobby are both on the page until the walk ends.
    await expect(page.locator('.portal')).toHaveCount(0)
    await expect(webgl(page)).toBeAttached()
  }
})

test('a reused work names the room it repeats and loads the original file once', async ({ page }) => {
  const images: string[] = []
  page.on('request', (request) => {
    if (/chronostasia|multi-part/.test(request.url())) images.push(request.url().split('/').slice(-2).join('/'))
  })
  await openRoom(page, 4)
  await page.keyboard.press('3')
  await expect(roomStatus(page)).toContainText('Time – (B), work 3 of 5')
  await atRest(page)
  await page.getByRole('button', { name: 'Open details for Time – (B)' }).click()
  await expect(drawer(page)).toContainText('Also shown in Cross cultural — Kenji Nakahashi, Time – (B)')
  await expect(drawer(page)).not.toContainText('slot 03')
  await expect(drawer(page)).toContainText('2022.42.15')
  expect(new Set(images)).toEqual(new Set(['room-04-cross-cultural/05-chronostasia-global.jpg']))
})

test('loupe zooms and pans inside its limits and leaves the room alone', async ({ page, isMobile }) => {
  await openRoom(page, 0)
  await page.keyboard.press('2')
  await expect.poll(() => turn(page)).toBe(72)
  await page.getByRole('button', { name: 'Provenance', exact: true }).click()
  await page.getByRole('button', { name: 'Look closer' }).click()
  const loupe = page.getByRole('dialog', { name: /close view/ })
  const image = loupe.locator('img')
  const stage = loupe.locator('.loupe-stage')
  await expect(stage).toHaveCSS('touch-action', 'none')
  const box = (await stage.boundingBox())!
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  const width = async () => (await image.boundingBox())!.width
  const start = await width()

  if (isMobile) {
    await touch(page, [
      { from: { x: middle.x - 40, y: middle.y }, to: { x: middle.x - 170, y: middle.y } },
      { from: { x: middle.x + 40, y: middle.y }, to: { x: middle.x + 170, y: middle.y } },
    ])
  } else {
    await page.mouse.move(middle.x, middle.y)
    await page.mouse.wheel(0, -500)
  }
  await expect.poll(width).toBeGreaterThan(start * 1.5)

  // Dragged far past its edge, the image still covers the stage.
  const drag = { from: { x: box.x + 30, y: middle.y }, to: { x: box.x + box.width - 10, y: middle.y } }
  for (let i = 0; i < 4; i++) {
    if (isMobile) await touch(page, [drag])
    else {
      await page.mouse.move(drag.from.x, drag.from.y)
      await page.mouse.down()
      await page.mouse.move(drag.to.x, drag.to.y, { steps: 5 })
      await page.mouse.up()
    }
  }
  await expect.poll(async () => Math.round((await image.boundingBox())!.x - box.x)).toBe(0)

  await stage.focus()
  await page.keyboard.press('ArrowRight')
  await expect.poll(async () => Math.round((await image.boundingBox())!.x - box.x)).toBe(-80)
  await page.keyboard.press('0')
  await expect.poll(async () => Math.round(await width())).toBe(Math.round(start))

  await page.keyboard.press('Escape')
  await expect(loupe).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Look closer' })).toBeFocused()
  expect(await turn(page)).toBe(72)
})

test('loupe flags a very small file', async ({ page }) => {
  await openRoom(page, 0)
  await page.keyboard.press('4')
  await atRest(page)
  await page.getByRole('button', { name: 'Provenance', exact: true }).click()
  await page.getByRole('button', { name: 'Look closer' }).click()
  await expect(page.getByRole('dialog')).toContainText('Small file, 240 × 162 pixels')
})

test('loupe says when its image is still loading', async ({ page }) => {
  let finish = () => {}
  const held = new Promise<void>((resolve) => {
    finish = resolve
  })
  await page.route('**/room-01-landscape/03-poughkeepsie-infra.jpg', async (route) => {
    await held
    await route.continue()
  })
  await openRoom(page, 0)
  await page.keyboard.press('3')
  await atRest(page)
  await page.getByRole('button', { name: 'Provenance', exact: true }).click()
  await page.getByRole('button', { name: 'Look closer' }).click()
  const loading = page.getByRole('dialog').getByText('Loading image…')
  await expect(loading).toBeVisible()
  finish()
  await expect(loading).toHaveCount(0)
  await page.keyboard.press('Escape')
})

test('catalogue and booklet turn their spreads', async ({ page }) => {
  await openRoom(page, 3)
  await page.getByRole('button', { name: 'Catalogue', exact: true }).click()
  const catalogue = page.getByRole('dialog', { name: 'Cross cultural catalogue' })
  await expect(catalogue.getByRole('status')).toHaveText('Work 1 of 5: Irises')
  await expect(catalogue.getByRole('img', { name: /^Print of irises/ })).toBeVisible()
  await catalogue.getByRole('button', { name: 'Next page' }).click()
  await expect(catalogue.locator('.leaf')).toBeAttached()
  await expect(catalogue.getByRole('status')).toHaveText(/^Work 2 of 5: Rice Inflation Satire/)
  await expect(catalogue.locator('.leaf')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Catalogue', exact: true })).toBeFocused()

  await page.getByRole('button', { name: 'Provenance', exact: true }).click()
  await page.getByRole('button', { name: 'Open booklet' }).click()
  const booklet = page.getByRole('dialog', { name: /booklet/ })
  await page.keyboard.press('End')
  await expect(booklet.getByRole('status')).toHaveText('Spread 5 of 5: Records')
  await expect(booklet).toContainText('No conservation or archival notes are on file')
  // Escape closes one layer at a time.
  await page.keyboard.press('Escape')
  await expect(booklet).toHaveCount(0)
  await expect(drawer(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(drawer(page)).toBeHidden()
  await expect(page.locator('.room')).toBeVisible()
})

test('reduced motion turns pages and bays at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openRoom(page, 3)
  // Every frame is recorded, so even a short glide would show up as a position between the two bays.
  await page.evaluate(() => {
    const seen = new Set<string>()
    const scroller = document.querySelector<HTMLElement>('.scroller')!
    const record = () => {
      seen.add(scroller.style.getPropertyValue('--turn'))
      requestAnimationFrame(record)
    }
    record()
    Object.assign(window, { turnsSeen: () => [...seen] })
  })
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => turn(page)).toBe(72)
  await page.waitForTimeout(500)
  expect(await page.evaluate(() => (window as unknown as { turnsSeen: () => string[] }).turnsSeen())).toEqual(['0deg', '72deg'])
  await page.getByRole('button', { name: 'Catalogue', exact: true }).click()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page.locator('.leaf')).toHaveCount(0)
  await expect(page.getByRole('dialog').getByRole('status')).toContainText('Work 3 of 5')
})

test('a lost context falls back at once, then recovers', async ({ page }) => {
  await openRoom(page, 1)
  await page.keyboard.press('2')
  await expect.poll(() => turn(page)).toBe(72)
  await loseContext(page)
  await expect(page.locator('.room .bay')).toHaveCount(5)
  await expect(webgl(page)).toHaveCount(0)
  await expect(roomStatus(page)).toContainText('work 2 of 5')
  // The fallback is complete, not a waiting screen.
  await page.getByRole('button', { name: 'Provenance', exact: true }).click()
  await expect(drawer(page)).toBeVisible()

  await expect(webgl(page)).toBeAttached()
  await expect(page.locator('.room .bay')).toHaveCount(0)
  expect(await turn(page)).toBe(72)
  await expect(drawer(page)).toBeVisible()
})

test('repeated context loss stays on the fallback until the next view', async ({ page }) => {
  await openRoom(page, 1)
  for (let i = 0; i < 3; i++) {
    await expect(webgl(page)).toBeAttached()
    await loseContext(page)
    await expect(webgl(page)).toHaveCount(0)
  }
  await page.waitForTimeout(5000)
  await expect(page.locator('.webgl')).toHaveCount(0)
  await page.getByRole('button', { name: 'Return to Rotunda' }).click()
  await expect(webgl(page)).toBeAttached()
})

test('without WebGL everything still works', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type.startsWith('webgl') ? null : Reflect.apply(original, this, [type, ...rest])
    } as typeof original
  })
  const scripts: string[] = []
  page.on('request', (request) => scripts.push(request.url()))
  await openRoom(page, 3, { gl: false })
  await expect(page.locator('.room .bay')).toHaveCount(5)
  expect(scripts.filter((url) => /scene-/.test(url))).toEqual([])

  await page.getByRole('button', { name: 'Index', exact: true }).click()
  const index = page.getByRole('complementary', { name: 'Index' })
  await index.getByRole('button', { name: /Mandala of the Luminous One/ }).click()
  await expect.poll(() => turn(page)).toBe(144)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: /^Open details for Mandala/ }).click()
  await expect(drawer(page)).toContainText('Mandala of the Luminous One')
  await page.getByRole('button', { name: 'Look closer' }).click()
  await expect(page.getByRole('dialog', { name: /close view/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Catalogue', exact: true }).click()
  await expect(page.getByRole('dialog', { name: /catalogue/ })).toBeVisible()
})

test('a slow far image does not hold up the room', async ({ page }) => {
  let finish = () => {}
  const held = new Promise<void>((resolve) => {
    finish = resolve
  })
  // Two bays away from the first work, so it is among the last to load.
  await page.route('**/room-01-landscape/03-poughkeepsie-infra.jpg', async (route) => {
    await held
    await route.continue()
  })
  await openRoom(page, 0)
  const arrived = page.waitForResponse(/03-poughkeepsie-infra/)
  finish()
  await arrived
  await page.keyboard.press('3')
  await expect(roomStatus(page)).toContainText('work 3 of 5')
})

// Checks the end result. The renderer also frees textures when it closes, so a fault in our own reference
// counting would not show here: refCache.spec.ts covers that.
test('every closed view gives its GPU memory back', async ({ page }) => {
  await page.addInitScript(() => {
    const contexts: { gl: WebGL2RenderingContext; live: Record<string, number> }[] = []
    const proto = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: unknown[]) => unknown>
    const count = (gl: WebGL2RenderingContext, kind: string, by: number) => {
      let entry = contexts.find((other) => other.gl === gl)
      if (!entry) contexts.push((entry = { gl, live: {} }))
      entry.live[kind] = (entry.live[kind] ?? 0) + by
    }
    for (const kind of ['Buffer', 'Program', 'VertexArray', 'Texture']) {
      const create = proto[`create${kind}`]!
      const remove = proto[`delete${kind}`]!
      proto[`create${kind}`] = function (this: WebGL2RenderingContext, ...args) {
        count(this, kind, 1)
        return create.apply(this, args)
      }
      proto[`delete${kind}`] = function (this: WebGL2RenderingContext, ...args) {
        if (args[0]) count(this, kind, -1)
        return remove.apply(this, args)
      }
    }
    Object.assign(window, { gpu: () => contexts.map(({ gl, live }) => ({ lost: gl.isContextLost(), ...live })) })
  })
  await page.goto('/')
  // Rooms 4 and 5 share the Chronostasia image, so visit both ways round.
  for (const room of [3, 4, 3]) {
    await expect(webgl(page)).toBeAttached()
    await enterRoom(page, room)
    await page.getByRole('button', { name: 'Return to Rotunda' }).click()
    // The room stays until its door has been walked through.
    await expect(page.getByRole('heading', { level: 1, name: 'Loeb 3D Gallery' })).toBeVisible()
  }
  await expect(webgl(page)).toBeAttached()
  type Usage = { lost: boolean; Buffer: number; Program: number; VertexArray: number; Texture: number }
  const usage = () => page.evaluate(() => (window as unknown as { gpu: () => Usage[] }).gpu())
  await expect.poll(async () => (await usage()).filter((context) => !context.lost).length).toBe(1)
  const closed = (await usage()).filter((context) => context.lost)
  expect(closed.length).toBeGreaterThanOrEqual(6)
  for (const context of closed) {
    expect(context).toMatchObject({ Buffer: 0, Program: 0, VertexArray: 0 })
    // Three.js keeps four 1-pixel placeholders for the life of a context. No artwork may remain.
    expect(context.Texture).toBeLessThanOrEqual(4)
  }
})

test('the lobby bar shows only the room and the way in, and the keys still reach every room', async ({ page }) => {
  await page.goto('/')
  await expect(webgl(page)).toBeAttached()
  await expect(page.locator('.hud').getByRole('button')).toHaveText(['Enter room'])
  await expect(page.getByRole('navigation')).toHaveCount(0)
  for (const [index, name] of ROOMS.entries()) {
    await page.keyboard.press(String(index + 1))
    await expect(page.locator('.hud-title')).toHaveText(name)
    // Focus moves with the ring, and only the door in front is a tab stop.
    await expect(page.getByRole('button', { name: `Enter ${name}, room ${index + 1} of 5` })).toBeFocused()
    await expect(page.locator('.lobby .target[tabindex="0"]')).toHaveCount(1)
  }
  await atRest(page)
  await page.keyboard.press('ArrowRight')
  await expect(page.getByRole('button', { name: 'Enter Landscape, room 1 of 5' })).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(page.getByRole('button', { name: 'Enter Scale & Space, room 5 of 5' })).toBeFocused()
})

test('See close-ups opens the booklet of the work in front in one step', async ({ page }) => {
  await openRoom(page, 3)
  const button = page.getByRole('button', { name: 'See close-ups' })
  const booklet = page.getByRole('dialog', { name: /booklet/ })
  await button.click()
  await expect(booklet).toHaveAccessibleName(/Irises/)
  await page.keyboard.press('Escape')
  await expect(booklet).toHaveCount(0)
  // Nothing else was opened on the way, so the visitor is back in the room.
  await expect(drawer(page)).toHaveCount(0)
  await expect(button).toBeFocused()

  await page.getByRole('button', { name: 'Next', exact: true }).click()
  await expect(roomStatus(page)).toContainText('work 2 of 5')
  await button.click()
  await expect(booklet).toHaveAccessibleName(/Rice Inflation/)
  await page.goBack()
  await expect(booklet).toHaveCount(0)
  await expect(roomStatus(page)).toContainText('work 2 of 5')
})

test('the title of the open page is a heading in the booklet and the catalogue', async ({ page }) => {
  await openRoom(page, 3)
  await page.getByRole('button', { name: 'See close-ups' }).click()
  const heading = page.getByRole('dialog').getByRole('heading', { level: 2 })
  await expect(heading).toHaveText('The whole print')
  await page.keyboard.press('End')
  // One heading at rest: the leaf in the air is hidden from screen readers, and gone once it lands.
  await expect(heading).toHaveText('Records')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Catalogue', exact: true }).click()
  await expect(heading).toHaveText('Irises')
})

test("a repeat opens its original's booklet from the room", async ({ page }) => {
  await openRoom(page, 4)
  await page.keyboard.press('3')
  await expect(roomStatus(page)).toContainText('Time – (B), work 3 of 5')
  await page.getByRole('button', { name: 'See close-ups' }).click()
  await expect(page.getByRole('dialog', { name: /booklet/ }).getByRole('status')).toHaveText(/^Spread 1 of 5: The whole/)
})

test('the buttons under the hall share one line', async ({ page, isMobile }) => {
  await openRoom(page, 0)
  for (const width of isMobile ? [320, 360, 412, 576] : [577, 600, 704, 705, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 })
    const tops = await page.locator('.room-strip button').evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top))
    expect(tops, `at ${width}`).toHaveLength(4)
    expect(new Set(tops).size, `at ${width}`).toBe(1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
  }
})

test('the small picture says where the close-up sits, and only close-ups have one', async ({ page }) => {
  await openRoom(page, 3)
  await page.getByRole('button', { name: 'See close-ups' }).click()
  const booklet = page.getByRole('dialog', { name: /booklet/ })
  const small = booklet.getByRole('img', { name: /^The whole picture\. The close-up is/ })
  await expect(booklet.getByRole('status')).toHaveText(/The whole print$/)
  await expect(small).toHaveCount(0)
  for (const place of ['lower left', 'lower right', 'lower right']) {
    await page.keyboard.press('ArrowRight')
    await expect(small).toHaveAccessibleName(`The whole picture. The close-up is at the ${place}.`)
  }
  await page.keyboard.press('ArrowRight')
  await expect(booklet.getByRole('status')).toHaveText(/Records$/)
  await expect(small).toHaveCount(0)
})

test('keys still turn the pages after a page long enough to scroll', async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 839 })
  await openRoom(page, 3)
  await page.keyboard.press('5')
  await expect(roomStatus(page)).toContainText('Time – (B), work 5 of 5')
  await page.getByRole('button', { name: 'See close-ups' }).click()
  const booklet = page.getByRole('dialog', { name: /booklet/ })
  const first = booklet.locator('.book > .page').first()
  expect(await first.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true)
  await first.focus()
  await page.keyboard.press('ArrowRight')
  await expect(booklet.locator('.leaf')).toHaveCount(0)
  await expect(booklet.getByRole('button', { name: 'Next page' })).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(booklet.getByRole('status')).toHaveText(/^Spread 3 of 5/)
  await page.keyboard.press('Escape')
  await expect(booklet).toHaveCount(0)
})

for (const [index, room] of ROOMS.entries()) {
  test(`every close-up in ${room} is marked in its place on a page that fits`, async ({ page, isMobile }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await openRoom(page, index)
    const sizes = isMobile ? [[320, 640], [375, 700], [812, 375]] : [[1280, 800], [1024, 640], [768, 480]]
    const booklet = page.getByRole('dialog', { name: /booklet/ })
    for (let work = 1; work <= 5; work++) {
      await page.keyboard.press(String(work))
      await expect(roomStatus(page)).toContainText(`work ${work} of 5`)
      await page.getByRole('button', { name: 'See close-ups' }).click()
      const status = booklet.getByRole('status')
      const count = Number((await status.textContent())!.match(/of (\d)/)![1])
      let marked = 0
      for (let spread = 2; spread < count; spread++) {
        await page.keyboard.press('ArrowRight')
        await expect(status).toHaveText(new RegExp(`^Spread ${spread} of`))
        const name = `${room}, work ${work}, ${await status.textContent()}`
        // The first page and the last have no close-up. Every page between them has.
        const found = await booklet.locator('.book > .page .locator svg').evaluate(async (svg: SVGSVGElement) => {
          const href = svg.querySelector('image')!.getAttribute('href')!
          const image = Object.assign(new Image(), { src: href })
          await image.decode()
          const box = svg.querySelector('.locator-box')!
          const plate = document.querySelector('.book .plate')!
          return {
            box: ['x', 'y', 'width', 'height'].map((side) => box.getAttribute(side)).join(' '),
            shown: plate.querySelector('svg')!.getAttribute('viewBox'),
            samePicture: href === plate.querySelector('image')!.getAttribute('href'),
            loaded: image.naturalWidth === svg.viewBox.baseVal.width && image.naturalHeight === svg.viewBox.baseVal.height,
          }
        })
        expect(found, name).toEqual({ box: found.shown, shown: found.shown, samePicture: true, loaded: true })
        for (const [width, height] of sizes) {
          await page.setViewportSize({ width: width!, height: height! })
          const over = await booklet
            .locator('.book > .page')
            .first()
            .evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight])
          expect(Math.max(...over), `${name}, at ${width} by ${height}`).toBeLessThanOrEqual(1)
        }
        marked++
      }
      expect(marked).toBeGreaterThan(0)
      await page.keyboard.press('Escape')
      await expect(booklet).toHaveCount(0)
    }
  })
}

for (const [index, room] of ROOMS.entries()) {
  test(`every work in ${room} has a booklet that opens and turns to its last page`, async ({ page }) => {
    await openRoom(page, index)
    for (let work = 1; work <= 5; work++) {
      await page.keyboard.press(String(work))
      await expect(roomStatus(page)).toContainText(`work ${work} of 5`)
      await page.getByRole('button', { name: 'Provenance', exact: true }).click()
      await page.getByRole('button', { name: 'Open booklet' }).click()
      const booklet = page.getByRole('dialog', { name: /booklet/ })
      await expect(booklet.getByRole('status')).toHaveText(/^Spread 1 of \d: ./)
      await page.keyboard.press('End')
      await expect(booklet.getByRole('status')).toHaveText(/^Spread (\d) of \1: Records$/)
      await expect(booklet).toContainText('No conservation or archival notes are on file')
      await page.keyboard.press('Escape')
      await expect(booklet).toHaveCount(0)
      await page.keyboard.press('Escape')
      await expect(drawer(page)).toHaveCount(0)
    }
  })
}
