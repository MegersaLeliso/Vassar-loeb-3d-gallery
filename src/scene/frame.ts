import type { RoomItem } from '../data/roomSchema.ts'
import { HALL } from './hall.ts'

const MAX_WIDTH = 2.7
const MAX_HEIGHT = 2.1
/** Image pixels per meter of wall. Small files hang smaller, so they stay reasonably sharp. */
const MIN_DENSITY = 140
const BORDER = 0.035
const CENTER_Y = 2.42

/** Reads "54 x 42 in." as height by width, the order museums use. Null if it is not two plain numbers. */
export function parseAspect(dimensions: string | null): number | null {
  const match = dimensions?.match(/^\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(?:in\.?|cm|mm|m)?\s*$/i)
  if (!match) return null
  const [height, width] = [Number(match[1]), Number(match[2])]
  return height > 0 && width > 0 ? width / height : null
}

export interface Frame {
  /** The opening of the frame. Its proportions are locked to the work. */
  width: number
  height: number
  /** The image inside it, never cropped or stretched. */
  imageWidth: number
  imageHeight: number
  outerWidth: number
  outerHeight: number
  centerY: number
  /** How far the flat frame stands from the middle of the room, so its edges just clear the curved wall. */
  distance: number
  /** Image pixels per meter. */
  density: number
}

/**
 * Recorded dimensions set the frame's proportions. Without them the image's own proportions do.
 * Size on the wall is not to scale: almost no work has confirmed dimensions, so none is shown as if it did.
 */
export function getFrame(item: RoomItem): Frame {
  const natural = item.width / item.height
  const aspect = parseAspect(item.dimensions) ?? natural
  const width = Math.min(MAX_WIDTH, MAX_HEIGHT * aspect, item.width / MIN_DENSITY)
  const height = width / aspect
  const imageWidth = Math.min(width, height * natural)
  const outerWidth = width + BORDER * 2
  return {
    width,
    height,
    imageWidth,
    imageHeight: imageWidth / natural,
    outerWidth,
    outerHeight: height + BORDER * 2,
    centerY: CENTER_Y,
    distance: Math.sqrt(HALL.radius ** 2 - (outerWidth / 2) ** 2) - 0.03,
    density: item.width / imageWidth,
  }
}
