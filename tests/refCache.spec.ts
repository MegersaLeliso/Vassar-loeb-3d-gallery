import { expect, test } from '@playwright/test'
import { createRefCache } from '../src/scene/refCache.ts'

test.skip(({ isMobile }) => isMobile, 'no browser involved')

function setup() {
  const freed: string[] = []
  let loads = 0
  const cache = createRefCache(
    async (key: string) => {
      loads++
      if (key === 'bad') throw new Error('missing')
      return key
    },
    (value) => void freed.push(value),
  )
  return { cache, freed, loads: () => loads }
}

test('a shared image survives until its last user lets go', async () => {
  const { cache, freed, loads } = setup()
  const original = cache.acquire('chronostasia')
  const repeat = cache.acquire('chronostasia')
  await original.value
  expect(loads()).toBe(1)

  original.release()
  original.release() // A second release must not count against the other user.
  await Promise.resolve()
  expect(freed).toEqual([])

  repeat.release()
  await repeat.value
  await Promise.resolve()
  expect(freed).toEqual(['chronostasia'])
  expect(cache.size()).toBe(0)
})

test('an image released while loading is freed once it arrives', async () => {
  const { cache, freed } = setup()
  const lease = cache.acquire('late')
  lease.release()
  await lease.value
  await Promise.resolve()
  expect(freed).toEqual(['late'])
})

test('a failed load is tried again by the next request', async () => {
  const { cache, freed, loads } = setup()
  const lease = cache.acquire('bad')
  await expect(lease.value).rejects.toThrow('missing')
  lease.release()
  await expect(cache.acquire('bad').value).rejects.toThrow('missing')
  expect(loads()).toBe(2)
  expect(freed).toEqual([])
})
