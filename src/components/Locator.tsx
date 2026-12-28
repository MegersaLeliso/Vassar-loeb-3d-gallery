import type { CSSProperties } from 'react'
import type { CatalogueSpread } from '../data/roomSchema.ts'

type Region = NonNullable<CatalogueSpread['region']>
interface Size {
  width: number
  height: number
}

const third = (at: number, [low, middle, high]: readonly [string, string, string]) => (at < 0.38 ? low : at > 0.62 ? high : middle)

/** Where a region sits in its image, in words worked out from its numbers. */
function getPlace(region: Region, { width, height }: Size) {
  const row = (region.y + region.height / 2) / height
  if (region.width >= width * 0.75) return `across the ${third(row, ['upper part', 'middle', 'lower part'])}`
  const column = (region.x + region.width / 2) / width
  const place = `${third(row, ['upper', 'middle', 'lower'])} ${third(column, ['left', 'center', 'right'])}`
  return place === 'middle center' ? 'in the middle' : `at the ${place}`
}

/** The whole image, small, with a box around the part shown as a close-up. */
export function Locator({ image, item, region }: { image: string; item: Size; region: Region }) {
  const { width, height } = item
  const box = { x: region.x, y: region.y, width: region.width, height: region.height }
  return (
    <figure className="locator" style={{ '--ratio': width / height } as CSSProperties}>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`The whole picture. The close-up is ${getPlace(region, item)}.`}>
        <image href={image} width={width} height={height} />
        {/* A dark line inside a white one shows on any picture. */}
        <rect className="locator-edge" {...box} />
        <rect className="locator-box" {...box} />
      </svg>
      <figcaption>Where this close-up sits</figcaption>
    </figure>
  )
}
