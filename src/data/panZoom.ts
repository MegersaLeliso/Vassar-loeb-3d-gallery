/** Pure geometry for the loupe. Scale is screen pixels per image pixel. x and y place the image's corner. */
export interface View {
  scale: number
  x: number
  y: number
}

export interface Bounds {
  stageWidth: number
  stageHeight: number
  imageWidth: number
  imageHeight: number
}

/** The furthest any image is enlarged when it first opens, so tiny files are not blown up to fill the screen. */
const MAX_START = 2
const MAX_SCALE = 3

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

export function getLimits({ stageWidth, stageHeight, imageWidth, imageHeight }: Bounds) {
  const min = Math.min(stageWidth / imageWidth, stageHeight / imageHeight, MAX_START)
  return { min, max: Math.max(MAX_SCALE, min * 1.5) }
}

/** Centers an image smaller than the stage, and stops a larger one from leaving a gap at any edge. */
const place = (offset: number, size: number, stage: number) =>
  size <= stage ? (stage - size) / 2 : clamp(offset, stage - size, 0)

export function clampView(view: View, bounds: Bounds): View {
  const { min, max } = getLimits(bounds)
  const scale = clamp(view.scale, min, max)
  return {
    scale,
    x: place(view.x, bounds.imageWidth * scale, bounds.stageWidth),
    y: place(view.y, bounds.imageHeight * scale, bounds.stageHeight),
  }
}

export const fitView = (bounds: Bounds): View => clampView({ scale: 0, x: 0, y: 0 }, bounds)

export const isFit = (view: View, bounds: Bounds) => view.scale <= getLimits(bounds).min * 1.001

/** Zooms while the point (px, py) of the stage stays over the same spot in the image. */
export function zoomAt(view: View, bounds: Bounds, factor: number, px: number, py: number): View {
  const { min, max } = getLimits(bounds)
  const scale = clamp(view.scale * factor, min, max)
  const ratio = scale / view.scale
  return clampView({ scale, x: px - (px - view.x) * ratio, y: py - (py - view.y) * ratio }, bounds)
}

export const panBy = (view: View, bounds: Bounds, dx: number, dy: number): View =>
  clampView({ ...view, x: view.x + dx, y: view.y + dy }, bounds)
