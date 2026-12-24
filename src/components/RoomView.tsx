import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { describeWork, getRoomNote } from '../data/describeWork.ts'
import { getRoomDoors } from '../data/doors.ts'
import { getInspection } from '../data/inspection.ts'
import { getOriginal, getRoomLabel, getWorkImageUrl, type RoomId } from '../data/manifest.ts'
import { useDoorFallback } from '../hooks/useDoorFallback.ts'
import { useRingScroll } from '../hooks/useRingScroll.ts'
import type { RoomMeta } from '../data/roomSchema.ts'
import type { Passage } from '../scene/passage.ts'
import { ArtworkLoupe } from './ArtworkLoupe.tsx'
import { Catalogue } from './Catalogue.tsx'
import { ProvenanceDrawer } from './ProvenanceDrawer.tsx'
import { RoomStage } from './RoomStage.tsx'
import { SlideOver } from './SlideOver.tsx'
import { WorkBooklet } from './WorkBooklet.tsx'

/** Slides over the room, which stays usable. */
type Panel = 'index' | 'provenance'
/** Covers the room, and any open panel, until it is closed. */
type Overlay = 'catalogue' | 'loupe' | 'booklet'

interface Props {
  roomId: RoomId
  /** Rooms still loading are missing. */
  rooms: Partial<Record<RoomId, RoomMeta>>
  error?: string
  reducedMotion: boolean
  /** Mounted under the view being left. It takes focus once it is the only one. */
  arriving: boolean
  /** The walk that leads here. */
  arrival?: Passage
  /** Set while the visitor walks out: the room ahead, or none for the Rotunda. Input is ignored from then on. */
  departure?: { room?: RoomId; passage: Passage }
  onGo: (to?: RoomId) => void
  /** The visitor is through the open door. */
  onThreshold: () => void
  /** There will be no walk through it. */
  onStall: () => void
}

/** Owns the current work and the open panel. The stage, Index, drawer and catalogue all follow them. */
export function RoomView(props: Props) {
  const { roomId, rooms, error, reducedMotion, arriving, arrival, departure, onGo, onThreshold, onStall } = props
  const room = rooms[roomId]
  // Two rooms are mounted for as long as a walk between them takes.
  const [indexId, provenanceId] = [`${roomId}-index`, `${roomId}-provenance`]
  const [panel, setPanel] = useState<Panel>()
  const [overlay, setOverlay] = useState<Overlay>()
  const heading = useRef<HTMLHeadingElement>(null)
  const opener = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!arriving) heading.current?.focus({ preventScroll: true })
  }, [arriving])
  useEffect(() => {
    if (panel) return
    opener.current?.focus({ preventScroll: true })
    opener.current = null
  }, [panel])

  const title = getRoomLabel(roomId, room)
  const note = getRoomNote(room)
  const doors = useMemo(() => getRoomDoors(roomId), [roomId])
  const [home, next] = doors
  const leaving = departure && (departure.room ? next : home).variant
  const items = room?.items ?? []
  const count = items.length
  const ring = useRingScroll({ count, reducedMotion, paused: leaving !== undefined, free: true })
  const selected = ring.active
  const item = items[selected]
  const inspection = item ? getInspection(item, getOriginal(item, rooms)) : { loupe: false }

  // Before the works have loaded there is no hall, and so no door to wait for.
  useDoorFallback(leaving !== undefined && !room, false, onStall)

  const open = (next: Panel, work = selected) => {
    if (!panel) opener.current = document.activeElement as HTMLElement
    // The camera moves in on this work, which the visitor may be standing beside.
    if (next === 'provenance') ring.jumpTo(work)
    setPanel(next)
  }

  const close = () => setPanel(undefined)
  const closeOverlay = () => setOverlay(undefined)

  const toggle = (next: Panel) => (panel === next ? close() : open(next))

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Escape') (panel ? close : () => onGo())()
    else if (event.key === 'ArrowRight') ring.step(1)
    else if (event.key === 'ArrowLeft') ring.step(-1)
    else if (/^[1-9]$/.test(event.key) && Number(event.key) <= count) ring.jumpTo(Number(event.key) - 1)
    else if (event.key === 'Home' && count) ring.jumpTo(0)
    else if (event.key === 'End' && count) ring.jumpTo(count - 1)
    else return
    event.preventDefault()
  }

  return (
    <main className="room" inert={leaving !== undefined} onKeyDown={handleKeyDown}>
      <div className="site-bar">
        <p className="site-name pixel">Loeb 3D Gallery</p>
        <button type="button" className="quiet" onClick={() => onGo()}>
          Return to Rotunda
        </button>
        <button
          type="button"
          className="quiet"
          aria-label={`Next room, ${getRoomLabel(next.targetRoom!, rooms[next.targetRoom!])}`}
          onClick={() => onGo(next.targetRoom)}
        >
          Next room
        </button>
        <button
          type="button"
          className="quiet"
          aria-expanded={panel === 'index'}
          aria-controls={indexId}
          onClick={() => toggle('index')}
        >
          Index
        </button>
        <button type="button" className="quiet" disabled={!item} onClick={() => setOverlay('catalogue')}>
          Catalogue
        </button>
      </div>

      <div className="room-body">
        {room ? (
          <RoomStage
            roomId={roomId}
            items={items}
            describe={describeWork}
            ring={ring}
            reducedMotion={reducedMotion}
            // Leaving by a door ends the close view, so the camera has room to turn.
            close={panel === 'provenance' && !leaving}
            doors={doors}
            leaving={leaving}
            arrival={arrival}
            departure={departure?.passage}
            onDoor={(door) => onGo(door.targetRoom)}
            onThreshold={onThreshold}
            onStall={onStall}
            onOpen={(index) => {
              // A click on the wall or label focuses nothing itself, so closing would have nowhere to return to.
              ring.targets.current[index]?.focus({ preventScroll: true })
              open('provenance', index)
            }}
          />
        ) : (
          <p className="room-message" role={error ? 'alert' : undefined}>
            {error ? 'The works in this room could not be loaded. Reload the page to try again.' : 'Loading works…'}
          </p>
        )}
        <SlideOver id={indexId} title="Index" side="left" open={panel === 'index' && !leaving} onClose={close}>
          <ol className="index-list">
            {items.map((entry, index) => {
              const work = describeWork(entry)
              return (
                <li key={entry.id}>
                  <button type="button" aria-current={index === selected ? 'true' : undefined} onClick={() => ring.jumpTo(index)}>
                    <span className="index-title">{work.title}</span>
                    <span>{work.details}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        </SlideOver>
        <ProvenanceDrawer
          id={provenanceId}
          open={panel === 'provenance' && !leaving}
          item={item}
          inspection={inspection}
          onLoupe={() => setOverlay('loupe')}
          onBooklet={() => setOverlay('booklet')}
          onClose={close}
        />
      </div>

      <div className="room-strip">
        <div className="room-name">
          <h1 ref={heading} className="pixel" tabIndex={-1}>
            {title}
          </h1>
          {note && <p>{note}</p>}
        </div>
        {item && (
          <>
            <p className="visually-hidden" role="status">
              {`${describeWork(item).title}, work ${selected + 1} of ${count}`}
            </p>
            <button type="button" className="quiet" onClick={() => ring.step(-1)}>
              Previous
            </button>
            <button type="button" className="quiet" onClick={() => ring.step(1)}>
              Next
            </button>
            <button
              type="button"
              className="quiet"
              aria-expanded={panel === 'provenance'}
              aria-controls={provenanceId}
              onClick={() => toggle('provenance')}
            >
              Provenance
            </button>
          </>
        )}
      </div>

      {overlay === 'catalogue' && (
        <Catalogue
          roomId={roomId}
          title={title}
          note={note}
          items={items}
          describe={describeWork}
          start={selected}
          reducedMotion={reducedMotion}
          onClose={closeOverlay}
        />
      )}
      {overlay === 'loupe' && item && (
        <ArtworkLoupe
          title={describeWork(item).title}
          image={getWorkImageUrl(roomId, item)}
          item={item}
          onClose={closeOverlay}
        />
      )}
      {overlay === 'booklet' && item && inspection.spreads && (
        <WorkBooklet
          title={describeWork(item).title}
          image={getWorkImageUrl(roomId, item)}
          item={item}
          spreads={inspection.spreads}
          reducedMotion={reducedMotion}
          onClose={closeOverlay}
        />
      )}
    </main>
  )
}
