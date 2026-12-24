import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { getPlaque, type WorkLabel } from '../data/describeWork.ts'
import type { DoorVariant, RoomDoor } from '../data/doors.ts'
import { getRoomLabel, type RoomId } from '../data/manifest.ts'
import type { RoomItem } from '../data/roomSchema.ts'
import type { Passage } from '../scene/passage.ts'
import { useDoorFallback } from '../hooks/useDoorFallback.ts'
import { RING_TURNS, type RingScroll } from '../hooks/useRingScroll.ts'
import { useWebGLScene } from '../hooks/useWebGLScene.ts'
import { RoomHallCss } from './RoomHallCss.tsx'
import { SceneBoundary } from './SceneBoundary.tsx'

interface Props {
  roomId: RoomId
  items: readonly RoomItem[]
  describe: (item: RoomItem) => WorkLabel
  ring: RingScroll
  reducedMotion: boolean
  /** The camera moves in on the current work. */
  close: boolean
  onOpen: (index: number) => void
  doors: readonly RoomDoor[]
  /** The door being left by. */
  leaving?: DoorVariant
  /** The walks that lead here and away. */
  arrival?: Passage
  departure?: Passage
  onDoor: (door: RoomDoor) => void
  onThreshold: () => void
  onStall: () => void
}

/** How long a room is seen from its middle before the camera glides to the first work. */
const CENTER_HOLD_MS = 1500

const doorLabel = ({ targetRoom }: RoomDoor) =>
  targetRoom ? `Door to ${getRoomLabel(targetRoom)}, the next room` : 'Door to the Rotunda'

/** How much of the stage the provenance drawer covers. Matches .slide-over in styles.css. */
function getInset({ width, height }: { width: number; height: number }) {
  return window.matchMedia('(max-width: 47.99rem)').matches
    ? { right: 0, bottom: height * 0.55 }
    : { right: Math.min(width, parseFloat(getComputedStyle(document.documentElement).fontSize) * 24), bottom: 0 }
}

/** One room's five bays. Scrolling travels round them, and each work is a real button over the 3D scene. */
export function RoomStage(props: Props) {
  const { roomId, items, describe, ring, reducedMotion, close, onOpen } = props
  const { doors, leaving, arrival, departure, onDoor, onThreshold, onStall } = props
  const { active, targets, guided, taken, restoreFocus } = ring
  const { scene, ready, waiting, fresh, onReady, onLost, onFail } = useWebGLScene()
  const stage = useRef<HTMLDivElement>(null)
  const label = useRef<HTMLParagraphElement>(null)
  const [inset, setInset] = useState({ right: 0, bottom: 0 })
  const [size, setSize] = useState({ width: 0, height: 0 })

  const [facingBay, setFacingBay] = useState(active)
  const doorTargets = useRef<(HTMLElement | null)[]>([])
  /** The door with keyboard focus. The camera turns to it, wherever the visitor is standing. */
  const [facing, setFacing] = useState<DoorVariant>()
  const [hovered, setHovered] = useState<DoorVariant>()

  // Scrolling on, or going to a work, ends the look at a door.
  useEffect(() => {
    taken.current = () => setFacing(undefined)
    return () => {
      taken.current = undefined
    }
  }, [taken])
  useLayoutEffect(restoreFocus, [ready, restoreFocus])
  useDoorFallback(leaving !== undefined, ready, onStall)

  useLayoutEffect(() => {
    const el = stage.current!
    const observer = new ResizeObserver(() => {
      const now = { width: el.clientWidth, height: el.clientHeight }
      setSize(now)
      setInset(getInset(now))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // The label belongs to the work the camera faces, which it reaches a little after the page has named it.
  const current = describe(items[facingBay]!)
  const plaque = getPlaque(current, items[facingBay]!.order)
  return (
    <div
      {...ring.scrollerProps}
      className="room-scroller scroller"
      role="group"
      aria-label="Works"
      tabIndex={-1}
      style={{ '--count': items.length, '--turns': RING_TURNS } as CSSProperties}
    >
      <div className="scroll-track">
        <div ref={stage} className="stage" data-close={close || undefined}>
          {!ready && (
            <RoomHallCss
              waiting={waiting}
              roomId={roomId}
              items={items}
              describe={describe}
              selected={active}
              works={targets}
              onOpen={onOpen}
              {...{ doors, leaving, doorLabel, onDoor }}
            />
          )}
          {scene && (
            <div className="webgl" data-ready={ready || undefined}>
              <SceneBoundary onError={onFail}>
                <scene.RoomScene
                  roomId={roomId}
                  items={items}
                  selected={active}
                  label={label}
                  labelled={facingBay}
                  onFacing={setFacingBay}
                  onSelect={onOpen}
                  inset={close ? inset : undefined}
                  position={ring.shown}
                  moved={ring.moved}
                  seen={ring.seen}
                  targets={targets}
                  overlay={ready}
                  {...{ doors, doorTargets, facing, leaving, arrival, departure, onThreshold, onStall }}
                  stage={size}
                  lit={leaving ?? hovered ?? facing}
                  hold={fresh ? CENTER_HOLD_MS : undefined}
                  reducedMotion={reducedMotion}
                  onReady={onReady}
                  onLost={onLost}
                />
              </SceneBoundary>
              {ready &&
                items.map((item, index) => (
                  <button
                    key={item.id}
                    ref={(el) => {
                      targets.current[index] = el
                    }}
                    type="button"
                    className="target"
                    tabIndex={index === active ? 0 : -1}
                    aria-current={index === active ? 'true' : undefined}
                    aria-label={`Open details for ${describe(item).title}`}
                    onClick={() => onOpen(index)}
                  />
                ))}
              {ready &&
                doors.map((door, index) => (
                  <button
                    key={door.variant}
                    ref={(el) => {
                      doorTargets.current[index] = el
                    }}
                    type="button"
                    className="target"
                    data-door={door.variant}
                    aria-label={doorLabel(door)}
                    onFocus={(event) => {
                      if (!event.currentTarget.matches(':focus-visible')) return
                      guided.current = true
                      setFacing(door.variant)
                    }}
                    onBlur={() => setFacing(undefined)}
                    // A finger leaves no hover behind.
                    onPointerEnter={(event) => event.pointerType === 'mouse' && setHovered(door.variant)}
                    onPointerLeave={() => setHovered(undefined)}
                    onClick={() => onDoor(door)}
                  />
                ))}
              {ready && (
                // Mouse only: the work above it is the button for keyboards and screen readers.
                <p
                  ref={label}
                  className="wall-label"
                  data-awaiting-record={current.awaitingRecord || undefined}
                  onClick={() => onOpen(facingBay)}
                >
                  <span>{plaque.title}</span>
                  <span>{plaque.details}</span>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
