import { useEffect, useState } from 'react'
import { PortalTransition } from './components/PortalTransition.tsx'
import { RoomView } from './components/RoomView.tsx'
import { RotundaLobby } from './components/RotundaLobby.tsx'
import { loadAllRooms, type RoomId } from './data/manifest.ts'
import type { RoomMeta } from './data/roomSchema.ts'
import { usePrefersReducedMotion } from './hooks/usePrefersReducedMotion.ts'
import { useRoomHandoff } from './hooks/useRoomHandoff.ts'

export default function App() {
  const [rooms, setRooms] = useState<Partial<Record<RoomId, RoomMeta>>>({})
  const [error, setError] = useState<string>()
  const reducedMotion = usePrefersReducedMotion()
  const { room, from, fromLobby, handoff, leaving, timing, go, onThreshold } = useRoomHandoff(reducedMotion)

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

  return (
    <>
      {room ? (
        <RoomView
          key={room}
          roomId={room}
          rooms={rooms}
          error={error}
          reducedMotion={reducedMotion}
          fromLobby={fromLobby}
          leavingTo={leaving ? { room: handoff!.to } : undefined}
          onGo={go}
          onThreshold={onThreshold}
        />
      ) : (
        <RotundaLobby
          rooms={rooms}
          returnFrom={from}
          reducedMotion={reducedMotion}
          entering={leaving ? handoff!.to : undefined}
          onEnterRoom={go}
          onThreshold={onThreshold}
        />
      )}
      {handoff && <PortalTransition handoff={handoff} timing={timing} />}
    </>
  )
}
