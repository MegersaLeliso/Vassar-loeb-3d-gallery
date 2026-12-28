import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { getAssetUrl, getRoomLabel, LOBBY_MANIFEST, WORKS_PATH, type RoomId } from '../data/manifest.ts'
import type { RoomMeta } from '../data/roomSchema.ts'
import type { Passage } from '../scene/passage.ts'
import { useDoorFallback } from '../hooks/useDoorFallback.ts'
import { RING_TURNS, useRingScroll } from '../hooks/useRingScroll.ts'
import { useWebGLScene } from '../hooks/useWebGLScene.ts'
import { LobbyHallCss } from './LobbyHallCss.tsx'
import { LobbyHud } from './LobbyHud.tsx'
import { SceneBoundary } from './SceneBoundary.tsx'

const DOORS = LOBBY_MANIFEST.doors
const COUNT = DOORS.length

interface Props {
  rooms: Partial<Record<RoomId, RoomMeta>>
  /** The room just left, so its door faces the visitor and takes focus. */
  returnFrom?: RoomId
  reducedMotion: boolean
  /** Mounted under the room being left. It takes focus once it is the only view. */
  arriving: boolean
  /** The walk that leads here. */
  arrival?: Passage
  /** The room whose door is opening. The lobby ignores input until it unmounts. */
  departure?: { room?: RoomId; passage: Passage }
  onEnterRoom: (roomId: RoomId) => void
  /** The visitor is through the open door. */
  onThreshold: () => void
  /** There will be no walk through it. */
  onStall: () => void
}

export function RotundaLobby(props: Props) {
  const { rooms, returnFrom, reducedMotion, arriving, arrival, departure, onEnterRoom, onThreshold, onStall } = props
  // Fixed once a door opens, so nothing that turns the ring can change where the visitor is going.
  const leaving = departure && DOORS.findIndex((door) => door.roomId === departure.room)
  const entering = leaving !== undefined
  const returned = DOORS.findIndex((door) => door.roomId === returnFrom)
  /** Greets the visitor once, on the first view of the lobby. Any move dismisses it. */
  const [greeting, setGreeting] = useState(returned < 0)
  const dismiss = () => setGreeting(false)
  const ring = useRingScroll({
    count: COUNT,
    initial: Math.max(0, returned),
    reducedMotion,
    paused: entering,
    onTravel: dismiss,
  })
  const { active, targets, scroller, jumpTo, step, restoreFocus } = ring
  const { scene, ready, waiting, fresh, onReady, onLost, onFail } = useWebGLScene()

  useLayoutEffect(restoreFocus, [ready, restoreFocus])
  useDoorFallback(entering, ready, onStall)

  useEffect(() => {
    if (arriving) return
    if (returned >= 0) targets.current[returned]?.focus({ preventScroll: true })
    else scroller.current!.focus({ preventScroll: true })
  }, [arriving, returned, scroller, targets])

  /** Set the moment a door is chosen, before React has rendered `entering`. The lobby always unmounts after it. */
  const locked = useRef(false)
  const enter = (index: number) => {
    if (locked.current) return
    locked.current = true
    dismiss()
    // Finish any turn first, so the door that opens is the one in front.
    ring.stop()
    onEnterRoom(DOORS[index]!.roomId)
  }

  const jump = (index: number) => {
    if (!locked.current) jumpTo(index)
  }

  const select = (index: number) => (index === active ? enter(index) : jump(index))

  /** From the middle of the room to the first door. */
  const begin = () => {
    dismiss()
    targets.current[active]?.focus({ preventScroll: true })
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (locked.current || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'ArrowRight') step(1)
    else if (event.key === 'ArrowLeft') step(-1)
    else if (/^[1-9]$/.test(event.key) && Number(event.key) <= COUNT) {
      const index = Number(event.key) - 1
      jumpTo(index)
      targets.current[index]?.focus({ preventScroll: true })
    }
    // Buttons already turn Enter and Space into clicks. This covers focus on the lobby itself.
    else if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
      if (greeting) begin()
      else enter(active)
    } else if (event.key === 'Home') jump(0)
    else if (event.key === 'End') jump(COUNT - 1)
    else {
      // Other keys, such as Page Down, scroll the ring natively.
      if (event.key !== 'Enter' && event.key !== ' ') ring.release()
      return
    }
    event.preventDefault()
  }

  return (
    <div
      {...ring.scrollerProps}
      className="lobby scroller"
      role="region"
      aria-label="Rotunda"
      tabIndex={-1}
      inert={entering}
      style={{ '--count': COUNT, '--turns': RING_TURNS } as CSSProperties}
      onKeyDown={handleKeyDown}
    >
      <div className="scroll-track">
        <div className="lobby-stage">
          <header className="site-bar">
            <h1 className="site-name pixel">Loeb 3D Gallery</h1>
            <a className="quiet" href={getAssetUrl(WORKS_PATH)}>
              All works
            </a>
          </header>
          <div className="rotunda">
            {!ready && <LobbyHallCss waiting={waiting} rooms={rooms} active={active} leaving={leaving} doors={targets} onSelect={select} />}
            {scene && (
              <div className="webgl" data-ready={ready || undefined}>
                <SceneBoundary onError={onFail}>
                  <scene.LobbyScene
                    position={ring.shown}
                    moved={ring.moved}
                    targets={targets}
                    overlay={ready}
                    reducedMotion={reducedMotion}
                    wide={returned < 0}
                    hold={fresh ? (greeting || returned >= 0 ? Infinity : 0) : undefined}
                    leaving={leaving}
                    arrival={arrival}
                    departure={departure?.passage}
                    onThreshold={onThreshold}
                    onStall={onStall}
                    onReady={onReady}
                    onLost={onLost}
                  />
                </SceneBoundary>
                {ready && (
                  <div role="group" aria-label="Room doors">
                    {DOORS.map((door, index) => {
                      const label = getRoomLabel(door.roomId, rooms[door.roomId])
                      const isActive = index === active
                      return (
                        <button
                          key={door.roomId}
                          ref={(el) => {
                            targets.current[index] = el
                          }}
                          type="button"
                          className="target"
                          tabIndex={isActive ? 0 : -1}
                          aria-current={isActive ? 'true' : undefined}
                          aria-label={isActive ? `Enter ${label}, room ${index + 1} of ${COUNT}` : `Turn to ${label}`}
                          onClick={() => select(index)}
                        />
                      )
                    })}
                  </div>
                )}
              </div>
            )}
            {returned < 0 && (
              <section className="welcome" aria-labelledby="welcome-title" inert={!greeting}>
                <h2 id="welcome-title" className="pixel">Welcome to the Frances Lehman Loeb Art Center</h2>
                <p>
                  Scroll <span className="welcome-keys">or use the arrow keys </span>to look round the five rooms.
                </p>
                <button type="button" className="action pixel" onClick={begin}>
                  Enter Gallery
                </button>
              </section>
            )}
          </div>
          <LobbyHud active={active} rooms={rooms} onEnter={() => enter(active)} />
        </div>
      </div>
    </div>
  )
}
