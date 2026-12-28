import { drawer, expect, openRoom, ROOMS, roomStatus, test, webgl } from './fixtures.ts'

const FIRST = '/works/landscape/01-snow-tunnel/'

test('every work has a page of its own, in one ring of links', async ({ page }) => {
  const seen: string[] = []
  await page.goto(FIRST)
  for (;;) {
    seen.push(new URL(page.url()).pathname)
    await expect(page.getByRole('heading', { level: 1 })).not.toBeEmpty()
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', new RegExp(`${seen.at(-1)}$`))
    const image = page.locator('.work-image img')
    await expect(image).not.toHaveAttribute('alt', '')
    // The size in the page is the size of the file.
    expect(await image.evaluate((img: HTMLImageElement) => img.decode().then(() => [img.naturalWidth, img.naturalHeight]))).toEqual(
      [await image.getAttribute('width'), await image.getAttribute('height')].map(Number),
    )
    await page.getByRole('link', { name: /^Next:/ }).click()
    await expect(page).not.toHaveURL(new RegExp(`${seen.at(-1)}$`))
    if (new URL(page.url()).pathname === FIRST) break
    expect(seen.length).toBeLessThan(30)
  }
  // Time – (B) hangs in two rooms and has one page.
  expect(new Set(seen).size).toBe(24)
})

test('the lobby leads to a page of all works, which links to every one', async ({ page }) => {
  await page.goto('/')
  // Leaving sooner would cancel the 3D hall's download, which counts as a failed request.
  await expect(webgl(page)).toBeAttached()
  await page.getByRole('link', { name: 'All works' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/works\/$/)
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(ROOMS)
  const links = page.locator('.works li a')
  await expect(links).toHaveCount(25)
  const paths = await links.evaluateAll((all) => all.map((link) => link.getAttribute('href')!))
  expect(new Set(paths).size).toBe(24)
  for (const [index, path] of paths.entries()) {
    const response = await page.request.get(path)
    // A missing page would come back as the gallery, with a 200.
    expect(await response.text(), path).toContain(`${path}"`)
    await links.nth(index).scrollIntoViewIfNeeded()
    await expect.poll(() => links.nth(index).locator('img').evaluate((img: HTMLImageElement) => img.naturalWidth), path).toBeGreaterThan(0)
  }
  await links.filter({ hasText: 'Irises' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Irises')
  await page.getByRole('link', { name: 'All works' }).click()
  await expect(page).toHaveURL(/\/works\/$/)
  await page.getByRole('link', { name: 'Enter the 3D gallery' }).click()
  await expect(webgl(page)).toBeAttached()
})

test('the page of all works loads small copies, each the size the page says', async ({ page }) => {
  await page.goto('/works/')
  const images = page.locator('.works img')
  await expect(images).toHaveCount(25)
  const all = await images.evaluateAll((list) =>
    Promise.all(
      (list as HTMLImageElement[]).map(async (img) => {
        // Asked for now, since most are below the fold and wait to be scrolled to.
        const file = await fetch(img.src)
        const copy = new Image()
        copy.src = img.src
        await copy.decode()
        return {
          src: img.getAttribute('src')!,
          bytes: (await file.blob()).size,
          said: [img.getAttribute('width'), img.getAttribute('height')].map(Number),
          real: [copy.naturalWidth, copy.naturalHeight],
        }
      }),
    ),
  )
  for (const { src, said, real } of all) {
    expect(real, src).toEqual(said)
    expect(Math.max(...real), src).toBeLessThanOrEqual(480)
  }
  // Time – (B) is listed twice and loaded once.
  const files = new Map(all.map(({ src, bytes }) => [src, bytes]))
  expect(files.size).toBe(24)
  expect([...files.values()].reduce((sum, bytes) => sum + bytes, 0)).toBeLessThan(1_000_000)
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })
  test('the page of all works fits narrow screens', async ({ page }) => {
    await page.goto('/works/')
    for (const width of [320, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 })
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `at ${width}`).toBeLessThanOrEqual(width)
    }
  })
  test('a page shows the recorded facts and says which are missing', async ({ page }) => {
    await page.goto('/works/scale-space/04-environmental-water/')
    const fact = (name: string) => page.locator('dt', { hasText: name }).locator('xpath=../dd')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Photo of Artist’s Desk')
    await expect(fact('Artist')).toHaveText('Not confirmed')
    await expect(fact('Date')).toHaveText('2024')
    await expect(page.locator('script')).toHaveCount(0)
    await expect(page.locator('body')).toHaveCSS('margin', '0px')
    await expect(page.locator('.pixel')).toHaveCSS('font-family', /Silkscreen/)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  })
})

test('the drawer links to the page, and a repeat links to its original', async ({ page, context }) => {
  await openRoom(page, 4)
  await page.getByRole('button', { name: 'Provenance', exact: true }).click()
  const link = drawer(page).getByRole('link', { name: 'Page for this work' })
  await expect(link).toHaveAttribute('href', '/works/scale-space/01-institutional-critique/')
  await page.keyboard.press('3')
  await expect(roomStatus(page)).toContainText('Time – (B)')
  await expect(link).toHaveAttribute('href', '/works/cross-cultural/05-chronostasia-global/')
  const opened = context.waitForEvent('page')
  await link.click()
  const work = await opened
  await expect(work.getByRole('heading', { level: 1 })).toHaveText('Time – (B)')
  // It hangs on two walls, and the page leads to both.
  const walls = work.getByRole('link', { name: /^See it on the wall in/ })
  await expect(walls).toHaveText(['See it on the wall in Cross cultural', 'See it on the wall in Scale & Space'])
  await walls.last().click()
  await expect(work).toHaveURL(/\/\?room=scale-space&work=03-multi-part-form$/)
  await expect(roomStatus(work)).toHaveText('Time – (B), work 3 of 5')
  await expect(webgl(work)).toBeAttached()
})
