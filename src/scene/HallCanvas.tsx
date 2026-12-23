import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { bayLens, CENTER, centerLens, COLORS, HALL, WELCOME, type HallView } from './hall.ts'
import { atRest, frameTime, nearestTurn, settle, stepCapped, stepSpring, type Spring } from './spring.ts'

/** A flat rectangle in a bay, which a DOM element is laid over. */
export interface TargetRect {
  width: number
  height: number
  centerY: number
  distance: number
}

/** What the scene needs from the page around it. */
export interface SceneLink {
  /** Current place round the ring, in bays. Written by the scroller, read every frame. */
  position: RefObject<number>
  /** The scene puts its redraw function here, for the scroller to call. */
  moved: RefObject<(() => void) | undefined>
  /** One element per bay, kept over its target. Null entries are skipped. */
  targets: RefObject<(HTMLElement | null)[]>
  /** False while the page still shows the CSS hall, whose elements must be left alone. */
  overlay: boolean
  reducedMotion: boolean
  onReady: () => void
  onLost: () => void
}

export interface Focus {
  target: TargetRect
  /** Image pixels per meter, which limits how close the camera goes. */
  density: number
  /** Pixels covered by the open drawer. */
  insetRight: number
  insetBottom: number
}

/** A door the camera may turn to and walk through. */
export interface DoorSpot {
  rect: TargetRect
  /** Its place round the ring, in bays. Half a bay is the recess between two of them. */
  at: number
}

/** Where the camera should look instead of the current bay. */
export interface Aim {
  at: number
  /** The visitor is leaving by this door, so the camera also walks through it. */
  leaving: boolean
}

interface RigProps extends SceneLink {
  view: HallView
  rects: readonly TargetRect[]
  focus?: Focus
  /** Kept under the target of the bay it describes, `labelled`. */
  label?: RefObject<HTMLElement | null>
  labelled?: number
  /** The camera has come to face another bay. */
  onFacing?: (index: number) => void
  selected?: number
  /** Doors besides the bays, each with an element kept over it. */
  doors?: readonly DoorSpot[]
  doorTargets?: RefObject<(HTMLElement | null)[]>
  aim?: Aim
  /**
   * Set when the view opens on the establishing pose: how long it is held, in ms, unless the visitor acts first.
   * Infinity holds it until they do.
   */
  hold?: number
  /** Opens on the first visit's wider pose. */
  wide?: boolean
  /** The camera is about to pass the threshold, so the next view can take over. */
  onThreshold: () => void
}

/** Seconds, roughly, for each kind of move. */
const EASE = { move: 0.45, look: 0.36, orbit: 0.46, glide: 0.8, walk: 0.7 }
/** Bays per second. The camera never turns faster. */
const TOP_TURN = 1.9
/**
 * Meters the camera draws back while it turns, so it swings through the room and not along the wall. It follows the
 * speed of the turn and not the bays passed, so a long sweep eases out once and in once.
 */
const DRAW_BACK = 0.5
/** Meters per second at which the camera comes into a view, carrying on the walk through the door. */
const ENTRY_SPEED = 2.2
/** How long a door swings before the camera follows. Counted in drawn frames, like the swing itself. */
const SWING_SECONDS = 0.42
/** Bays off the door's axis within which the camera may start walking. */
const FACING = 0.08
/** Meters before the doorway at which the next view starts to take over. */
const THRESHOLD = 1.5
/** How far past one image pixel per screen pixel the close view may go. */
const MAX_ZOOM = 1.6

const corner = new Vector3()

function CameraRig(props: RigProps) {
  const { position, moved, targets, overlay, reducedMotion, view, rects, focus, label, selected } = props
  const { doors, doorTargets, aim, hold, wide, labelled, onFacing, onThreshold } = props
  const invalidate = useThree((state) => state.invalidate)
  /** look is where the camera faces and orbit is where it stands, both in bays. Orbit trails, so it travels an arc. */
  const pose = useRef<Record<'look' | 'orbit' | 'distance' | 'y' | 'lens' | 'shiftX' | 'shiftY', Spring>>(undefined)
  /** wait: not on screen yet. center: holding the establishing pose. glide: on the way to a bay. */
  const intro = useRef<'wait' | 'center' | 'glide' | 'done'>(hold === undefined ? 'done' : 'wait')
  const heldSince = useRef(0)
  /** The heading then. A resize can shift it by a rounding error, which is not the visitor moving. */
  const openedAt = useRef(0)
  /** The last goal for the turn. New ones are unwrapped against it, so the ring's seam never reverses the camera. */
  const turn = useRef<number>(undefined)
  const swung = useRef(0)
  const faced = useRef<number>(undefined)
  const crossed = useRef(false)

  useEffect(() => {
    moved.current = () => invalidate()
    return () => {
      moved.current = undefined
    }
  }, [invalidate, moved])

  // Anything that changes what the camera should do needs a new frame.
  useEffect(() => invalidate(), [invalidate, focus, overlay, reducedMotion, rects, selected, labelled, aim, hold])

  useFrame((state, delta) => {
    const camera = state.camera as PerspectiveCamera
    const { width, height } = state.size
    if (!width || !height) return
    const count = rects.length
    const aspect = width / height
    const overview = HALL.radius + HALL.back
    const tan = bayLens(view, aspect)
    const leaving = aim?.leaving === true && !reducedMotion

    const goal = { distance: overview, y: HALL.eye as number, lens: tan, shiftX: 0, shiftY: 0 }
    if (focus) {
      const { target, density, insetRight, insetBottom } = focus
      const forHeight = (target.height * 1.6) / (2 * tan * (1 - insetBottom / height))
      const forWidth = (target.width * 1.2) / (2 * tan * aspect * (1 - insetRight / width))
      const forSharpness = height / (2 * tan * MAX_ZOOM * density)
      goal.distance = Math.min(overview, Math.max(forHeight, forWidth, forSharpness) + HALL.radius - target.distance)
      goal.y = target.centerY - 0.15
      goal.shiftX = insetRight / 2
      goal.shiftY = insetBottom / 2
    }
    const pace = Math.min(1, Math.abs(pose.current?.look.speed ?? 0) / TOP_TURN)
    if (!aim) goal.distance += DRAW_BACK * pace

    const opening = wide ? WELCOME : CENTER
    const center = { distance: HALL.radius + opening.back, y: opening.y as number, lens: centerLens(view, aspect, opening) }
    const opens = intro.current === 'wait'
    const start = opens ? center : goal
    pose.current ??= {
      look: atRest(position.current),
      orbit: atRest(position.current),
      distance: atRest(opens && !reducedMotion ? HALL.radius + opening.from : start.distance),
      y: atRest(start.y),
      lens: atRest(start.lens),
      shiftX: atRest(0),
      shiftY: atRest(0),
    }
    const current = pose.current
    const before = turn.current ?? current.look.value
    let heading = nearestTurn(aim ? aim.at : position.current, before, count)
    // Many quick turns leave the camera laps behind. Whole laps look the same, so it need not travel them.
    heading -= count * Math.trunc((heading - current.look.value) / count)
    turn.current = heading

    if (intro.current === 'wait' && overlay) {
      intro.current = 'center'
      heldSince.current = performance.now()
      openedAt.current = heading
      if (!reducedMotion) current.distance.speed = -ENTRY_SPEED
    }
    if (intro.current === 'center') {
      const acted = focus !== undefined || aim !== undefined || Math.abs(heading - openedAt.current) > 0.02
      const limit = reducedMotion && hold !== Infinity ? 0 : hold!
      if (acted || performance.now() - heldSince.current >= limit) intro.current = 'glide'
    }
    const centered = intro.current === 'wait' || intro.current === 'center'
    if (centered) Object.assign(goal, center)

    const dt = frameTime(delta)
    swung.current = leaving ? swung.current + dt : 0
    if (leaving) {
      goal.y = 1.75
      // The lens keeps still while the door swings. Zooming would look like walking.
      if (swung.current <= SWING_SECONDS) goal.lens = current.lens.value
      const facing = Math.abs(heading - current.look.value) < FACING && Math.abs(heading - current.orbit.value) < FACING
      if (facing && swung.current > SWING_SECONDS) goal.distance = -0.1
      // A close view steps back first, so the camera turns clear of the walls.
      else goal.distance = Math.max(current.distance.value, HALL.radius)
    }

    const zoom = leaving ? EASE.walk : intro.current !== 'done' ? EASE.glide : EASE.move
    const moves = [
      ['look', heading, EASE.look, 0.0005],
      ['orbit', heading, EASE.orbit, 0.0005],
      ['distance', goal.distance, zoom, 0.004],
      ['y', goal.y, zoom, 0.003],
      ['lens', goal.lens, zoom, 0.0005],
      ['shiftX', goal.shiftX, EASE.move, 0.25],
      ['shiftY', goal.shiftY, EASE.move, 0.25],
    ] as const
    // Nothing is drawn before the view is on screen, or while a hold has no end, unless something moves.
    let moving = leaving || (intro.current === 'center' && hold !== Infinity)
    for (const [key, to, ease, near] of moves) {
      if (reducedMotion) settle(current[key], to)
      // Until it is on screen the view waits at its start, so none of the way in is missed.
      else if (intro.current === 'wait') continue
      else if (key === 'look' || key === 'orbit') {
        if (stepCapped(current[key], to, dt, ease, near, TOP_TURN)) moving = true
      }
      else if (stepSpring(current[key], to, dt, ease, near)) moving = true
    }
    if (!moving && intro.current === 'glide') intro.current = 'done'
    // For tests, which must not click on something still in motion.
    state.gl.domElement.dataset.camera = moving ? 'moving' : 'rest'
    if (leaving && !crossed.current && current.distance.value < THRESHOLD) {
      crossed.current = true
      onThreshold()
    }

    // The camera stands on one heading and looks at the wall on another. At rest they are the same.
    const step = (Math.PI * 2) / count
    const stand = current.orbit.value * step
    const face = current.look.value * step
    const out = HALL.radius - current.distance.value
    const reach = Math.max(HALL.radius, out + 1)
    camera.position.set(Math.sin(stand) * out, current.y.value, -Math.cos(stand) * out)
    const dx = Math.sin(face) * reach - camera.position.x
    const dz = -Math.cos(face) * reach - camera.position.z
    camera.rotation.set(0, -Math.atan2(dx, -dz), 0)
    camera.fov = MathUtils.radToDeg(Math.atan(current.lens.value)) * 2
    camera.aspect = aspect
    camera.setViewOffset(width, height, current.shiftX.value, current.shiftY.value, width, height)
    camera.updateMatrixWorld()

    /** Lays an element over a rectangle in the scene and returns where it went. */
    const place = (element: HTMLElement, rect: TargetRect, angle: number) => {
      let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity]
      let behind = false
      for (const sx of [-0.5, 0.5]) {
        for (const sy of [-0.5, 0.5]) {
          const x = sx * rect.width
          corner.set(
            Math.cos(angle) * x + Math.sin(angle) * rect.distance,
            rect.centerY + sy * rect.height,
            Math.sin(angle) * x - Math.cos(angle) * rect.distance,
          )
          corner.applyMatrix4(camera.matrixWorldInverse)
          if (corner.z > -0.2) behind = true
          corner.applyMatrix4(camera.projectionMatrix)
          left = Math.min(left, ((corner.x + 1) / 2) * width)
          right = Math.max(right, ((corner.x + 1) / 2) * width)
          top = Math.min(top, ((1 - corner.y) / 2) * height)
          bottom = Math.max(bottom, ((1 - corner.y) / 2) * height)
        }
      }
      // Moved out of view, not hidden, so every bay and door stays reachable by keyboard and screen reader.
      if (behind || right < 0 || left > width) {
        element.style.transform = 'translate(-200vw, 0)'
        element.style.width = element.style.height = '1px'
      } else {
        element.style.transform = `translate(${left}px, ${top}px)`
        element.style.width = `${right - left}px`
        element.style.height = `${bottom - top}px`
      }
      return { middle: (left + right) / 2, bottom }
    }

    if (overlay) {
      const bay = Math.round(current.look.value)
      const ahead = ((bay % count) + count) % count
      if (ahead !== faced.current) {
        faced.current = ahead
        onFacing?.(ahead)
      }
      rects.forEach((rect, index) => {
        const element = targets.current[index]
        if (!element) return
        const { middle, bottom } = place(element, rect, index * step)
        const plaque = index === labelled ? label?.current : null
        if (plaque) {
          const off = Math.abs(nearestTurn(index, current.look.value, count) - current.look.value)
          plaque.style.transform = `translate(${middle}px, ${bottom + 14}px) translateX(-50%)`
          plaque.style.opacity = String(leaving ? 0 : Math.min(1, Math.max(0, 1.05 - off * 5)) * Math.max(0, 1 - pace * 3))
        }
      })
      doors?.forEach(({ rect, at }, index) => {
        const element = doorTargets?.current[index]
        if (element) place(element, rect, at * step)
      })
    }
    if (moving) invalidate()
  })

  return null
}

function ContextWatch({ onLost }: { onLost: () => void }) {
  const canvas = useThree((state) => state.gl.domElement)
  useEffect(() => {
    const handleLost = (event: Event) => {
      event.preventDefault()
      onLost()
    }
    canvas.addEventListener('webglcontextlost', handleLost)
    // Removed before React Three Fiber releases the context itself on unmount.
    return () => canvas.removeEventListener('webglcontextlost', handleLost)
  }, [canvas, onLost])
  return null
}

/** Reports ready once the scene, with its textures, has been drawn. Render it after they load. */
export function ReadySignal({ onReady }: { onReady: () => void }) {
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => {
    invalidate()
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(onReady)
    })
    return () => cancelAnimationFrame(frame)
  }, [invalidate, onReady])
  return null
}

/** Draws only when something moves. Decorative to assistive tech: the DOM elements over it carry the content. */
export function HallCanvas({
  children,
  onLost,
  clickable = false,
  ...rig
}: RigProps & { clickable?: boolean; children: ReactNode }) {
  return (
    <Canvas
      className="hall-canvas"
      aria-hidden="true"
      flat
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ near: 0.1, far: 40 }}
      style={{ pointerEvents: clickable ? 'auto' : 'none' }}
    >
      <color attach="background" args={[COLORS.background]} />
      <ContextWatch onLost={onLost} />
      <CameraRig {...rig} onLost={onLost} />
      {children}
    </Canvas>
  )
}
