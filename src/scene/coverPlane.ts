import { PlaneGeometry } from 'three'
import type { LoadedTexture } from './disposal.ts'

/** A plane whose image fills it, like object-fit: cover. The crop is in the plane, so textures stay shareable. */
export function coverPlane(width: number, height: number, texture: LoadedTexture) {
  const plane = new PlaneGeometry(width, height)
  if (!texture) return plane
  const image = texture.image as { width: number; height: number }
  const ratio = image.width / image.height / (width / height)
  const [u, v] = [Math.min(1, 1 / ratio), Math.min(1, ratio)]
  const uv = plane.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * u, 0.5 + (uv.getY(i) - 0.5) * v)
  return plane
}
