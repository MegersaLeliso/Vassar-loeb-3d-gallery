import { useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState, type DependencyList } from 'react'
import { SRGBColorSpace, TextureLoader, type Texture } from 'three'
import { createRefCache, type Lease } from './refCache.ts'

interface Disposable {
  dispose: () => void
}

/** Registers a geometry or material for disposal and returns it. */
export type Own = <T extends Disposable>(resource: T) => T

/**
 * Builds GPU resources and frees every one of them when the inputs change or the scene unmounts.
 * Three.js never does this by itself, and a room switch would otherwise leak the last room.
 * Textures loaded from files are not owned this way: they can be shared, so textureCache counts their users.
 */
export function useOwned<T>(build: (own: Own) => T, deps: DependencyList): T {
  const [value, owned] = useMemo(() => {
    const list: Disposable[] = []
    const result = build((resource) => {
      list.push(resource)
      return resource
    })
    return [result, list] as const
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(() => () => owned.forEach((resource) => resource.dispose()), [owned])
  return value
}

const loader = new TextureLoader()

const textureCache = createRefCache<Texture>(
  async (url) => {
    const texture = await loader.loadAsync(url)
    texture.colorSpace = SRGBColorSpace
    return texture
  },
  (texture) => texture.dispose(),
)

const PARALLEL_LOADS = 2

/** Undefined while loading, null if the image could not be loaded. */
export type LoadedTexture = Texture | null | undefined

/**
 * Loads images as textures, nearest first, a couple at a time. `distance` says how far an image is from the
 * visitor now, and is asked again before each load, so turning to a far bay moves it to the front.
 */
export function useProgressiveTextures(
  urls: readonly string[],
  distance: (index: number) => number,
): readonly LoadedTexture[] {
  const gl = useThree((state) => state.gl)
  const [textures, setTextures] = useState<readonly LoadedTexture[]>(() => urls.map(() => undefined))
  const nearest = useRef(distance)
  useEffect(() => {
    nearest.current = distance
  })
  const key = urls.join('\n')

  useEffect(() => {
    let live = true
    const list = key.split('\n')
    const waiting = new Set(list.keys())
    const leases: Lease<Texture>[] = []

    const work = async () => {
      while (live && waiting.size) {
        const index = [...waiting].reduce((a, b) => (nearest.current(b) < nearest.current(a) ? b : a))
        waiting.delete(index)
        const lease = textureCache.acquire(list[index]!)
        leases.push(lease)
        const texture = await lease.value.catch(() => {
          if (live) console.error(`Could not load the image ${list[index]}`)
          return null
        })
        if (!live) return
        if (texture) texture.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy())
        setTextures((current) => list.map((_, i) => (i === index ? texture : current[i])))
      }
    }
    for (let i = 0; i < PARALLEL_LOADS; i++) void work()

    return () => {
      live = false
      leases.forEach((lease) => lease.release())
    }
  }, [gl, key])

  return textures
}

/** Bays between two places on the ring, the short way round. */
export function ringDistance(a: number, b: number, count: number) {
  const apart = Math.abs(a - b) % count
  return Math.min(apart, count - apart)
}
