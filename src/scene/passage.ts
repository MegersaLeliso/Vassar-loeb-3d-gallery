/**
 * One walk through a door, shared by the view being left and the view being entered.
 * Both are drawn at once: the doorway is a hole in the first, and the second shows through it. They read the same
 * pose every frame, so the camera follows one path from the old room to the middle of the new one.
 *
 * turn: the camera squares up to the door.   swing: the leaf opens, and the camera stands still.
 * beat: a pause, with the next room in sight. walk: one eased path through the doorway.
 * crossed: the same path, with the old view gone. arrived: standing at the establishing pose.
 * fade: a view could not be drawn in time, so the page cross-fades instead.
 */
export type PassagePhase = 'turn' | 'swing' | 'beat' | 'walk' | 'crossed' | 'arrived' | 'fade'

/** A camera pose both views understand: meters to the doorway, and a lens and center in pixels of the page. */
export interface PassagePose {
  /** Meters to the doorway. Negative once through it. */
  ahead: number
  y: number
  /** Focal length. */
  focal: number
  centerX: number
  centerY: number
}

export interface Passage {
  phase: PassagePhase
  /** Seconds of drawn frames in this phase. The walk keeps counting when it crosses. */
  t: number
  /** How far the leaf has opened, 0 to 1. */
  swing: number
  /** How far the picture behind the leaf has given way to the real view, 0 to 1. */
  reveal: number
  pose?: PassagePose
  from?: PassagePose
  /** The establishing pose, set by the new view once it is drawn. */
  to?: PassagePose
  /** The old view has moved the walk on in this frame, so the new one must not. */
  stepped: boolean
}

export const createPassage = (): Passage => ({ phase: 'turn', t: 0, swing: 0, reveal: 0, stepped: false })

/** Seconds. */
export const PASSAGE = { swing: 0.7, beat: 0.2, reveal: 0.35, walk: 2.6, patience: 2 } as const
/** Meters behind the middle of the new view at which its side of the doorway stands. */
export const ENTRANCE = 4.6
/** Meters before the doorway at which it fills the screen, so the old view can go unseen. */
export const CROSSING = 0.2

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const mix = (a: number, b: number, share: number) => a + (b - a) * share

/** Fast at first, then slowing to a stop. */
export const swingEase = (u: number) => 1 - (1 - clamp(u)) ** 2.5
/** Starts and ends at rest, with the longer half spent slowing down. */
export function walkEase(u: number) {
  const w = 1 - (1 - clamp(u)) ** 1.3
  return w * w * (3 - 2 * w)
}

export function mixPose(from: PassagePose, to: PassagePose, share: number): PassagePose {
  return {
    ahead: mix(from.ahead, to.ahead, share),
    y: mix(from.y, to.y, share),
    // In proportion, so the picture never seems to zoom at one end.
    focal: from.focal * (to.focal / from.focal) ** share,
    centerX: mix(from.centerX, to.centerX, share),
    centerY: mix(from.centerY, to.centerY, share),
  }
}

function enter(passage: Passage, phase: PassagePhase) {
  passage.phase = phase
  passage.t = 0
}

/** Moves the walk on. Either view may do it, whichever is still there. */
export function stepWalk(passage: Passage, dt: number) {
  passage.t += dt
  passage.pose = mixPose(passage.from!, passage.to!, walkEase(passage.t / PASSAGE.walk))
  if (passage.phase === 'walk' && passage.pose.ahead <= CROSSING) passage.phase = 'crossed'
  if (passage.phase === 'crossed' && passage.t >= PASSAGE.walk) passage.phase = 'arrived'
}

/** One frame of the old view's side. `facing`: near enough square to the door. `settled`: exactly, and standing still. */
export function stepPassage(passage: Passage, dt: number, here: PassagePose, facing: boolean, settled: boolean) {
  const { phase } = passage
  if (phase === 'arrived' || phase === 'fade') return
  passage.stepped = true
  if (phase === 'walk' || phase === 'crossed') return stepWalk(passage, dt)
  passage.pose = here
  if (phase === 'turn') {
    if (facing) enter(passage, 'swing')
    return
  }
  passage.t += dt
  if (passage.to) passage.reveal = clamp(passage.reveal + dt / PASSAGE.reveal)
  if (phase === 'swing') {
    passage.swing = swingEase(passage.t / PASSAGE.swing)
    if (passage.t >= PASSAGE.swing) enter(passage, 'beat')
  } else if (passage.t >= PASSAGE.beat && settled && passage.reveal === 1) {
    enter(passage, 'walk')
    passage.from = here
  } else if (passage.t >= PASSAGE.patience) enter(passage, 'fade')
}
