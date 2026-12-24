import { BoxGeometry, CanvasTexture, CylinderGeometry, SRGBColorSpace } from 'three'

/**
 * Shared dimensions of the white-box hall, in meters. The middle of the round floor is the origin,
 * bay 0 faces -z, and each following bay is one step to the right.
 */
export const HALL = {
  radius: 6.2,
  height: 4.7,
  /** Depth of the openings between bays, and of the lobby doorways. */
  recess: 0.6,
  /** Camera height, and its distance behind the middle of the room at a bay. Leaves 4.4 m to the wall behind. */
  eye: 2.25,
  back: 1.8,
} as const

/**
 * The establishing pose, near the middle of the room. The lens is wide enough to hold the doors either side,
 * up to a limit that keeps the edges from stretching. `from` is where the camera glides in from.
 */
export const CENTER = { back: 2.6, y: 2.05, reach: 1.2, maxLens: 0.7, from: 4.3 } as const
/** The same on the first visit, from further back and with a wider lens. Leaves 2.6 m to the wall behind. */
export const WELCOME = { back: 3.6, y: 2.05, reach: 1.32, maxLens: 0.78, from: 4.6 } as const

export const DOORWAY = { arc: (24 * Math.PI) / 180, height: 3.6 } as const

/** The doors inside a room. They stand in the recesses either side of the first work. */
export const ROOM_DOOR = { width: 1.5, height: 2.75, distance: HALL.radius + 0.18, depth: 0.12 } as const

/** The doors in the lobby. The leaf nearly fills the doorway, so its casing covers the cut edge of the curved wall. */
export const LOBBY_DOOR = {
  width: 2 * HALL.radius * Math.sin(DOORWAY.arc / 2) - 0.1,
  height: DOORWAY.height - 0.04,
  distance: HALL.radius * Math.cos(DOORWAY.arc / 2) - 0.02,
} as const

/** How far the leaf swings, toward the visitor. Past a right angle, so it leans away from the way through. */
export const LEAF_OPEN = (94 * Math.PI) / 180
/** The handles stand this far out from the middle of the leaf. */
const REACH = 0.1
/**
 * The nearest any part of the leaf comes to the middle of the way through, from where it stands at `angle`.
 * The hinge is on the left edge, half a door from the middle.
 */
export function leafClearance(width: number, angle: number) {
  const hinge = -width / 2
  const xs = [0, width].flatMap((along) => [-REACH, REACH].map((off) => hinge + Math.cos(angle) * along + Math.sin(angle) * off))
  return Math.min(...xs) <= 0 && Math.max(...xs) >= 0 ? 0 : Math.min(...xs.map(Math.abs))
}

/** The white frame round a hinged door. */
export const CASING = 0.09
/** The boards over the room doors. `type` is the size of the lettering. */
export interface PlaqueSize {
  width: number
  height: number
  type: number
}
const PLAQUE: PlaqueSize = { width: 2.1, height: 0.32, type: 0.135 }
/** For small screens: the name on a line of its own, and as large as the recess allows. */
const LARGE_PLAQUE: PlaqueSize = { width: 2.4, height: 0.72, type: 0.23 }
/** White trim between casing and board. It lifts the name clear of the open leaf, whose near edge looks taller. */
export const FRIEZE = 0.12

/** What the wide view must keep in frame at the facing wall. */
export interface HallView {
  width: number
  height: number
  /** The curve of each bay. The rest of its share of the circle is the recess beside it. */
  arc: number
}

export const LOBBY_VIEW: HallView = { width: 5, height: 6.8, arc: (48 * Math.PI) / 180 }
export const ROOM_VIEW: HallView = { width: 4.7, height: 6.2, arc: (46 * Math.PI) / 180 }

/** On a stage of this size in pixels. Below 100 pixels to the meter the small lettering could not be read. */
export const plaqueSize = (width: number, height: number) =>
  Math.min(height / ROOM_VIEW.height, width / ROOM_VIEW.width) < 100 ? LARGE_PLAQUE : PLAQUE

/** Half the height of the view at one meter, for a bay and for the establishing pose. */
export const bayLens = (view: HallView, aspect: number) =>
  Math.max(view.height, view.width / aspect) / 2 / (HALL.radius + HALL.back)
export const centerLens = (view: HallView, aspect: number, { maxLens, reach }: typeof CENTER | typeof WELCOME) =>
  Math.max(bayLens(view, aspect) * 1.1, Math.min(maxLens, reach / aspect))

export const COLORS = {
  plaster: '#f4f6f5',
  jamb: '#cfd6d3',
  floor: '#dde2e0',
  ceiling: '#eceFee',
  ink: '#1f2b29',
  brass: '#c9a24a',
  background: '#f3f5f4',
} as const

/** Part of a cylinder centered on the facing direction, meant to be seen from inside (BackSide). */
export function arcGeometry(radius: number, height: number, arc: number, center = 0) {
  const segments = Math.max(4, Math.ceil(arc / 0.05))
  return new CylinderGeometry(radius, radius, height, segments, 1, true, Math.PI - center - arc / 2, arc)
}

export const boxGeometry = (width: number, height: number, depth: number) => new BoxGeometry(width, height, depth)

/** A soft-edged rectangle. `margin` is the share of each side that fades out. */
export function softShadowTexture(margin = 0.16) {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  const inset = size * margin
  // Draw the box off-canvas, so only its blurred shadow lands on the texture.
  context.shadowColor = 'rgb(18 40 36)'
  context.shadowBlur = inset
  context.shadowOffsetX = size * 2
  context.fillRect(inset - size * 2, inset, size - inset * 2, size - inset * 2)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}
