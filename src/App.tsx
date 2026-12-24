import { useEffect, useState } from 'react'
import { RoomView } from './components/RoomView.tsx'
import { RotundaLobby } from './components/RotundaLobby.tsx'
import { loadAllRooms, type RoomId } from './data/manifest.ts'
import type { RoomMeta } from './data/roomSchema.ts'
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

  const show = ({ room, from, passage }: View, role?: 'leaving' | 'arriving') => {
    const shared = { rooms, reducedMotion, onThreshold, onStall, arriving: role === 'arriving', arrival: passage }
    const departure = role === 'leaving' ? handoff!.next : undefined
    return (
      <div
        key={room ?? 'rotunda'}
        className="view"
        data-role={role}
        data-fade={handoff?.phase === 'fade' || undefined}
        // Not there yet as far as keyboards and screen readers are concerned.
        inert={role === 'arriving'}
        aria-hidden={role === 'arriving' || undefined}
      >
        {room ? (
          <RoomView {...shared} roomId={room} error={error} departure={departure} onGo={go} />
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
