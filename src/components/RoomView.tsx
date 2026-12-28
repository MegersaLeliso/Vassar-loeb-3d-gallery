import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { describeWork, getRoomNote } from '../data/describeWork.ts'
import { getRoomDoors } from '../data/doors.ts'
import { getInspection } from '../data/inspection.ts'
import { getAssetUrl, getOriginal, getReusedRoom, getRoomLabel, getWorkImageUrl, getWorkPagePath, type RoomId } from '../data/manifest.ts'
import { useDoorFallback } from '../hooks/useDoorFallback.ts'
import { useRingScroll } from '../hooks/useRingScroll.ts'
import { closeLayer, openLayer, standAt, usePlace, type Overlay, type Panel } from '../hooks/place.ts'
import type { RoomMeta } from '../data/roomSchema.ts'
import type { Passage } from '../scene/passage.ts'
import { ArtworkLoupe } from './ArtworkLoupe.tsx'
import { Catalogue } from './Catalogue.tsx'
import { ProvenanceDrawer } from './ProvenanceDrawer.tsx'
import { RoomStage } from './RoomStage.tsx'
import { SlideOver } from './SlideOver.tsx'
import { WorkBooklet } from './WorkBooklet.tsx'

interface Props {
  roomId: RoomId
  /** This stay in the room, as place.ts knows it. */
  visit: number
  /** Id of the work to open on. The first, if there is no such work. */
  work?: string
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

/** Owns the current work. The open panel is part of the browser's history. The stage, Index, drawer and catalogue follow both. */
export function RoomView(props: Props) {
  const { roomId, visit, work, rooms, error, reducedMotion, arriving, arrival, departure, onGo, onThreshold, onStall } = props
  const room = rooms[roomId]
  // Two rooms are mounted for as long as a walk between them takes.
  const [indexId, provenanceId] = [`${roomId}-index`, `${roomId}-provenance`]
  const place = usePlace()
  // Layers restored by Back or Reload wait until the visitor has arrived.
  const { panel, overlay } = place.visit === visit && !arriving ? place : {}
  const heading = useRef<HTMLHeadingElement>(null)
  const opener = useRef<HTMLElement>(null)
  /** In a small, short window, such as at 400% zoom, the top buttons fold under one Menu button. See styles.css. */
  const [menu, setMenu] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const isFolded = () => menuButton.current!.offsetWidth > 0
  useEffect(() => {
    if (arriving) return
    if (!panel) {
      opener.current?.focus({ preventScroll: true })
      // A button in the folded menu is hidden again by now, and cannot take focus.
      if (opener.current && document.activeElement !== opener.current && isFolded()) menuButton.current!.focus({ preventScroll: true })
      opener.current = null
    }
    // On arrival, and after closing a layer that nothing on this page opened. The room's keys need focus inside it.
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true })
  }, [arriving, panel, overlay])

  const title = getRoomLabel(roomId, room)
  const note = getRoomNote(room)
  const doors = useMemo(() => getRoomDoors(roomId), [roomId])
  const [home, next] = doors
  const leaving = departure && (departure.room ? next : home).variant
  const items = room?.items ?? []
  const count = items.length
  const initial = Math.max(0, items.findIndex((entry) => entry.id === work))
  const ring = useRingScroll({ count, initial, reducedMotion, paused: leaving !== undefined, free: true })
  const selected = ring.active
  const item = items[selected]
  const itemId = item?.id
  useEffect(() => {
    if (itemId) standAt(visit, itemId)
  }, [visit, itemId])
  const original = item && getOriginal(item, rooms)
  const inspection = item ? getInspection(item, original) : { loupe: false }
  // A repeat's page is its original's, so there is no link until that room has loaded.
  const pageItem = item?.reuseOf ? original : item
  const page = item && pageItem && getAssetUrl(getWorkPagePath(getReusedRoom(item) ?? roomId, pageItem))

  // Before the works have loaded there is no hall, and so no door to wait for.
  useDoorFallback(leaving !== undefined && !room, false, onStall)

  const open = (next: Panel, work = selected) => {
    if (!panel) opener.current = document.activeElement as HTMLElement
    // The camera moves in on this work, which the visitor may be standing beside.
    if (next === 'provenance') ring.jumpTo(work)
    openLayer(visit, { panel: next })
  }

  const close = () => closeLayer(visit, 'panel')
  const cover = (next: Overlay) => openLayer(visit, { overlay: next })
  /** The menu's work is done once something in it is chosen. */
  const choose = (action: () => void) => () => {
    setMenu(false)
    action()
  }
  const closeOverlay = () => closeLayer(visit, 'overlay')

  const toggle = (next: Panel) => (panel === next ? close() : open(next))

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Escape' && menu && isFolded()) {
      setMenu(false)
      menuButton.current!.focus({ preventScroll: true })
    } else if (event.key === 'Escape') (panel ? close : () => onGo())()
    else if (event.key === 'ArrowRight') ring.step(1)
    else if (event.key === 'ArrowLeft') ring.step(-1)
    else if (/^[1-9]$/.test(event.key) && Number(event.key) <= count) ring.jumpTo(Number(event.key) - 1)
    else if (event.key === 'Home' && count) ring.jumpTo(0)
    else if (event.key === 'End' && count) ring.jumpTo(count - 1)
    else return
    event.preventDefault()
  }

  return (
    <main className="room" data-menu={menu || undefined} inert={leaving !== undefined} onKeyDown={handleKeyDown}>
      <div className="site-bar">
        <p className="site-name pixel">Loeb 3D Gallery</p>
        <button ref={menuButton} type="button" className="quiet menu-button" aria-expanded={menu} onClick={() => setMenu(!menu)}>
          Menu
        </button>
        {/* The heading below is out of sight while the bars are folded. */}
        <p className="menu-room">
          {title}
          {note && <span>{note}</span>}
        </p>
        <button type="button" className="quiet" onClick={choose(() => onGo())}>
          Return to Rotunda
        </button>
        <button
          type="button"
          className="quiet"
          aria-label={`Next room, ${getRoomLabel(next.targetRoom!, rooms[next.targetRoom!])}`}
          onClick={choose(() => onGo(next.targetRoom))}
        >
          Next room
        </button>
        <button
          type="button"
          className="quiet"
          aria-expanded={panel === 'index'}
          aria-controls={indexId}
          onClick={choose(() => toggle('index'))}
        >
          Index
        </button>
        <button type="button" className="quiet" disabled={!item} onClick={choose(() => cover('catalogue'))}>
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
          page={page}
          inspection={inspection}
          onLoupe={() => cover('loupe')}
          onBooklet={() => cover('booklet')}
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
            {/* A repeat has its original's booklet, so it waits for that room to load. */}
            <button type="button" className="quiet" disabled={!inspection.spreads} onClick={() => cover('booklet')}>
              See close-ups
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

      {overlay === 'catalogue' && item && (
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
