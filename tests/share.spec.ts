import { expect, test } from './fixtures.ts'

// A missing file comes back as the page itself with a 200, so the type and size are checked too.
test('the icons and the link preview are real images', async ({ page, request }) => {
  await page.goto('/')
  const icons = await page.locator('link[rel="icon"], link[rel="apple-touch-icon"]').evaluateAll((links) => links.map((link) => link.getAttribute('href')!))
  expect(icons).toHaveLength(3)
  const content = (name: string) => page.locator(`meta[property="${name}"]`).getAttribute('content')
  const preview = new URL((await content('og:image'))!)
  expect(preview.origin).toBe(new URL((await content('og:url'))!).origin)

  for (const path of [...icons, preview.pathname]) {
    const response = await request.get(path)
    expect(response.headers()['content-type'], path).toMatch(/^image\//)
  }
  const size = await page.evaluate(async (src) => {
    const image = new Image()
    image.src = src
    await image.decode()
    return [image.naturalWidth, image.naturalHeight].map(String)
  }, preview.pathname)
  expect(size).toEqual([await content('og:image:width'), await content('og:image:height')])
})
