import { useEffect, useState } from 'react'
import { RoomView } from './components/RoomView.tsx'
import { RotundaLobby } from './components/RotundaLobby.tsx'
import { describeWork } from './data/describeWork.ts'
import { getRoomLabel, loadAllRooms, type RoomId } from './data/manifest.ts'
import type { RoomMeta } from './data/roomSchema.ts'
import { usePlace } from './hooks/place.ts'
import { usePrefersReducedMotion } from './hooks/usePrefersReducedMotion.ts'
import { useRoomHandoff, type View } from './hooks/useRoomHandoff.ts'

export default function App() {
  const [rooms, setRooms] = useState<Partial<Record<RoomId, RoomMeta>>>({})
  const [error, setError] = useState<string>()
  const reducedMotion = usePrefersReducedMotion()
  const { view, handoff, go, onThreshold, onStall } = useRoomHandoff(reducedMotion)

  // The lobby works without this data, so it never waits for it.
  useEffect(() => {
    const controller = new AbortController()
    loadAllRooms(controller.signal).then(
      (list) => setRooms(Object.fromEntries(list.map((item) => [item.id, item]))),
      (reason: unknown) => {
        if (controller.signal.aborted) return
        console.error(reason)
        setError(String(reason))
      },
    )
    return () => controller.abort()
  }, [])

  // Names the entry in the browser's history, as well as the tab.
  const place = usePlace()
  const placeRoom = place.room && rooms[place.room]
  const placeWork = placeRoom?.items.find((item) => item.id === place.work)
  const title = [placeWork && describeWork(placeWork).title, place.room && getRoomLabel(place.room, placeRoom), 'Loeb 3D Gallery']
    .filter(Boolean)
    .join(' · ')
  useEffect(() => {
    document.title = title
  }, [title])

  const show = ({ key, visit, room, work, from, passage }: View, role?: 'leaving' | 'arriving') => {
    const shared = { rooms, reducedMotion, onThreshold, onStall, arriving: role === 'arriving', arrival: passage }
    const { passage: walk, room: ahead } = (role === 'leaving' && handoff?.next) || {}
    // Back and Forward lead through no door, so the view left behind only fades.
    const departure = walk && { room: ahead, passage: walk }
    return (
      <div
        key={key}
        className="view"
        data-role={role}
        data-fade={handoff?.phase === 'fade' || undefined}
        // Not there yet, or already left, as far as keyboards and screen readers are concerned.
        inert={role === 'arriving' || (role === 'leaving' && !departure)}
        aria-hidden={role === 'arriving' || undefined}
      >
        {room ? (
          <RoomView {...shared} roomId={room} visit={visit} work={work} error={error} departure={departure} onGo={go} />
        ) : (
          <RotundaLobby {...shared} returnFrom={from} departure={departure} onEnterRoom={go} />
        )}
      </div>
    )
  }

  return (
    <>
      {show(view, handoff && 'leaving')}
      {handoff && show(handoff.next, 'arriving')}
      {/* Catches clicks while a door is open. It is never seen. */}
      {handoff && <div className="portal" data-phase={handoff.phase} aria-hidden="true" />}
    </>
  )
}
