import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { MathUtils, Vector3, type PerspectiveCamera } from 'three'
import { bayLens, CENTER, centerLens, COLORS, HALL, WELCOME, type HallView } from './hall.ts'
import { CROSSING, ENTRANCE, stepPassage, stepWalk, type Passage, type PassagePose } from './passage.ts'
import { atRest, damp, frameTime, nearestTurn, settle, stepCapped, stepSpring, type Spring } from './spring.ts'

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
  /** Where the camera faces, in bays, and how fast it turns. Written by the scene once it draws. */
  seen?: RefObject<Spring | undefined>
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
  /** How far from the middle of the room the doorway stands. */
  plane: number
  /** The visitor is leaving by this door, so the camera also walks through it. */
  departure?: Passage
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
  /** The walk that leads into this view. Its camera follows that until it stands at the establishing pose. */
  arrival?: Passage
  /** The doorway fills the screen, so the next view can take over. */
  onThreshold: () => void
  /** The next view was not drawn in time to walk into it. */
  onStall: () => void
}

/** Seconds, roughly, for each kind of move. */
const EASE = { move: 0.45, look: 0.36, orbit: 0.46, glide: 0.8 }
/** Bays per second. The camera never turns faster. */
const TOP_TURN = 1.9
/**
 * Meters the camera draws back while it turns, so it swings through the room and not along the wall. It follows the
 * speed of the turn and not the bays passed, so a long sweep eases out once and in once.
 */
const DRAW_BACK = 0.5
/** How quickly the drawing back follows the speed, per second. Slower than the notches of a mouse wheel. */
const PACE_LAMBDA = 7
/** Bays from the middle of a work at which a close view starts to let go of it, and has let go. */
const LET_GO = [0.08, 0.4] as const
/** Meters per second at which the camera comes into the first view. */
const ENTRY_SPEED = 2.2
/** Bays off the door's axis within which the leaf may start to swing, and the camera to walk. */
const FACING = 0.08
const SQUARE = 0.004
/** Meters before the doorway over which the old view's bars give way to the new one's. */
const HANDOVER = 2.5
const LABEL_MS = 350
/** Bays from the middle of a work between which its label fades. Short, so few places to stop leave it half faded. */
const LABEL_FADE = [0.36, 0.44] as const
/** How far past one image pixel per screen pixel the close view may go. */
const MAX_ZOOM = 1.6

const NEAR = 0.1

const corner = new Vector3()

function CameraRig(props: RigProps) {
  const { position, seen, moved, targets, overlay, reducedMotion, view, rects, focus, label, selected } = props
  const { doors, doorTargets, aim, hold, wide, arrival, labelled, onFacing, onThreshold, onStall } = props
  const invalidate = useThree((state) => state.invalidate)
  /** look is where the camera faces and orbit is where it stands, both in bays. Orbit trails, so it travels an arc. */
  const pose = useRef<Record<'look' | 'orbit' | 'distance' | 'y' | 'lens' | 'shiftX' | 'shiftY', Spring>>(undefined)
  /** wait: not on screen yet. carried: following the walk through the door. center: holding the establishing pose. glide: on the way to a bay. */
  const intro = useRef<'wait' | 'carried' | 'center' | 'glide' | 'done'>(hold === undefined ? 'done' : 'wait')
  const heldSince = useRef(0)
  /** The heading then. A resize can shift it by a rounding error, which is not the visitor moving. */
  const openedAt = useRef(0)
  /** The last goal for the turn. New ones are unwrapped against it, so the ring's seam never reverses the camera. */
  const turn = useRef<number>(undefined)
  const faced = useRef<number>(undefined)
  const crossed = useRef(false)
  /** Speed of the turn, 0 to 1, smoothed. */
  const drift = useRef(0)

  useEffect(() => {
    moved.current = () => invalidate()
    return () => {
      moved.current = undefined
      if (seen) seen.current = undefined
    }
  }, [invalidate, moved, seen])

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
    const departure = reducedMotion ? undefined : aim?.departure
    const leaving = departure !== undefined
    const carrier = reducedMotion ? undefined : arrival

    const dt = frameTime(delta)
    const goal = { distance: overview, y: HALL.eye as number, lens: tan, shiftX: 0, shiftY: 0 }
    if (focus) {
      const { target, density, insetRight, insetBottom } = focus
      const forHeight = (target.height * 1.6) / (2 * tan * (1 - insetBottom / height))
      const forWidth = (target.width * 1.2) / (2 * tan * aspect * (1 - insetRight / width))
      const forSharpness = height / (2 * tan * MAX_ZOOM * density)
      const close = Math.min(overview, Math.max(forHeight, forWidth, forSharpness) + HALL.radius - target.distance)
      // Scrolling on from a close view draws the camera back before it passes the gap to the next work.
      const off = Math.abs(position.current - Math.round(position.current))
      const away = aim ? 0 : MathUtils.smoothstep(off, ...LET_GO)
      goal.distance = MathUtils.lerp(close, overview, away)
      goal.y = MathUtils.lerp(target.centerY - 0.15, HALL.eye, away)
      goal.shiftX = insetRight / 2
      goal.shiftY = insetBottom / 2
    }
    const speed = Math.min(1, Math.abs(pose.current?.look.speed ?? 0) / TOP_TURN)
    const pace = (drift.current = reducedMotion ? 0 : damp(drift.current, speed, PACE_LAMBDA, dt, 0.002))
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
    if (seen) seen.current = current.look
    const before = turn.current ?? current.look.value
    let heading = nearestTurn(aim ? aim.at : position.current, before, count)
    // Many quick turns leave the camera laps behind. Whole laps look the same, so it need not travel them.
    heading -= count * Math.trunc((heading - current.look.value) / count)
    turn.current = heading

    if (intro.current === 'wait' && overlay) {
      intro.current = 'center'
      heldSince.current = performance.now()
      openedAt.current = heading
      if (carrier && carrier.phase !== 'fade') intro.current = 'carried'
      else if (!reducedMotion && !carrier) current.distance.speed = -ENTRY_SPEED
    }
    const acted = focus !== undefined || aim !== undefined || Math.abs(heading - openedAt.current) > 0.02
    if (intro.current === 'carried') {
      const { phase } = carrier!
      // Once through the door the visitor may turn away, and the springs take over from the speed of the walk.
      if (phase === 'crossed' && acted) {
        carrier!.phase = 'arrived'
        intro.current = 'glide'
      } else if (phase === 'arrived' || phase === 'fade') {
        intro.current = 'center'
        heldSince.current = performance.now()
      }
    }
    if (intro.current === 'center') {
      const limit = reducedMotion && hold !== Infinity ? 0 : hold!
      if (acted || performance.now() - heldSince.current >= limit) intro.current = 'glide'
    }
    const centered = intro.current !== 'glide' && intro.current !== 'done'
    if (centered) Object.assign(goal, center)

    if (leaving) {
      // The camera only turns to face the door, stepping back first from a close view to clear the walls.
      goal.distance = Math.max(current.distance.value, HALL.radius)
      goal.y = current.y.value
      goal.lens = current.lens.value
    }

    const zoom = intro.current !== 'done' ? EASE.glide : EASE.move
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
    let moving = leaving || intro.current === 'carried' || (intro.current === 'center' && hold !== Infinity) || pace > 0
    for (const [key, to, ease, near] of moves) {
      if (reducedMotion) settle(current[key], to)
      // Until it is on screen the view waits at its start, so none of the way in is missed.
      else if (intro.current === 'wait' || intro.current === 'carried') continue
      else if (key === 'look' || key === 'orbit') {
        if (stepCapped(current[key], to, dt, ease, near, TOP_TURN)) moving = true
      }
      else if (stepSpring(current[key], to, dt, ease, near)) moving = true
    }
    if (!moving && intro.current === 'glide') intro.current = 'done'
    // For tests, which must not click on something still in motion.
    state.gl.domElement.dataset.camera = moving ? 'moving' : 'rest'
    state.gl.domElement.dataset.heading = current.look.value.toFixed(4)
    /** Page pixels of the canvas, since the two views' stages are not the same size. */
    const page = departure || intro.current === 'carried' ? state.gl.domElement.getBoundingClientRect() : undefined
    const middle = page && { x: page.left + width / 2, y: page.top + height / 2 }
    /** Puts the camera where the walk is, and keeps its speed for whatever comes next. */
    const follow = (walk: PassagePose, doorway: number) => {
      const at = {
        distance: HALL.radius - (doorway - walk.ahead),
        y: walk.y,
        lens: height / 2 / walk.focal,
        shiftX: middle!.x - walk.centerX,
        shiftY: middle!.y - walk.centerY,
      }
      for (const key of ['distance', 'y', 'lens', 'shiftX', 'shiftY'] as const) {
        current[key].speed = dt ? (at[key] - current[key].value) / dt : 0
        current[key].value = at[key]
      }
    }
    let near = NEAR

    if (departure) {
      const off = Math.max(Math.abs(heading - current.look.value), Math.abs(heading - current.orbit.value))
      const back = Math.abs(goal.distance - current.distance.value)
      const here = {
        ahead: aim!.plane - (HALL.radius - current.distance.value),
        y: current.y.value,
        focal: height / 2 / current.lens.value,
        centerX: middle!.x - current.shiftX.value,
        centerY: middle!.y - current.shiftY.value,
      }
      const settled = off < SQUARE && back < 0.02 && Math.abs(current.shiftX.value) < 1 && Math.abs(current.shiftY.value) < 1
      stepPassage(departure, dt, here, off < FACING && back < 0.3, settled)
      const { phase, pose: walk } = departure
      if (phase === 'walk' || phase === 'crossed') {
        // The hole in this canvas reaches every edge by the crossing, so holding here a frame or two is not seen.
        follow({ ...walk!, ahead: Math.max(walk!.ahead, CROSSING * 0.75) }, aim!.plane)
        const gone = MathUtils.clamp(1 - (walk!.ahead - CROSSING) / HANDOVER, 0, 1)
        state.gl.domElement.closest<HTMLElement>('.view')?.style.setProperty('--gone', String(gone))
      }
      if (!crossed.current && (phase === 'crossed' || phase === 'fade')) {
        crossed.current = true
        if (phase === 'crossed') onThreshold()
        else onStall()
      }
      state.gl.domElement.dataset.passage = phase
      state.gl.domElement.dataset.ahead = walk!.ahead.toFixed(3)
    }

    if (intro.current === 'carried') {
      const walk = carrier!
      walk.to = {
        ahead: opening.back - ENTRANCE,
        y: opening.y,
        focal: height / 2 / center.lens,
        centerX: middle!.x,
        centerY: middle!.y,
      }
      // The old view moves the walk on for as long as it is there.
      if (walk.phase === 'crossed' && !walk.stepped) stepWalk(walk, dt)
      walk.stepped = false
      if (walk.pose) {
        follow(walk.pose, -ENTRANCE)
        // Nothing on this side of the doorway is part of the view through it.
        near = Math.max(NEAR, walk.pose.ahead)
      }
      state.gl.domElement.dataset.passage = walk.phase
      state.gl.domElement.dataset.ahead = (walk.pose?.ahead ?? 0).toFixed(3)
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
    camera.near = near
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
          // Under the work, or as low as it can hang and still be read whole.
          plaque.style.transform = `translate(${middle}px, min(${bottom + 14}px, ${height - 4}px - 100%)) translateX(-50%)`
          // Fades in once the visitor has come to a stop in the room.
          const shown = intro.current === 'center' ? Math.min(1, (performance.now() - heldSince.current) / LABEL_MS) : 1
          plaque.style.opacity = String(
            leaving || intro.current === 'carried' ? 0 : shown * (1 - MathUtils.smoothstep(off, ...LABEL_FADE)) * Math.max(0, 1 - pace * 3),
          )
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
      camera={{ near: NEAR, far: 40 }}
      style={{ pointerEvents: clickable ? 'auto' : 'none' }}
    >
      <color attach="background" args={[COLORS.background]} />
      <ContextWatch onLost={onLost} />
      <CameraRig {...rig} onLost={onLost} />
      {children}
    </Canvas>
  )
}
