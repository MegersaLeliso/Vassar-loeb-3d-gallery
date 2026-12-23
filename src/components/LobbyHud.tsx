import { getRoomLabel, LOBBY_MANIFEST, type RoomId } from '../data/manifest.ts'
import { getRoomNote } from '../data/describeWork.ts'
import type { RoomMeta } from '../data/roomSchema.ts'

interface Props {
  active: number
  rooms: Partial<Record<RoomId, RoomMeta>>
  onEnter: () => void
}

export function LobbyHud({ active, rooms, onEnter }: Props) {
  const { roomId } = LOBBY_MANIFEST.doors[active]!
  const title = getRoomLabel(roomId, rooms[roomId])
  const note = getRoomNote(rooms[roomId])
  return (
    <div className="hud">
      <div className="hud-room">
        <p className="hud-title pixel">{title}</p>
        {note && <p className="hud-note">{note}</p>}
      </div>
      <p className="visually-hidden" role="status">
        {`${title}, room ${active + 1} of ${LOBBY_MANIFEST.doors.length}.${note ? ` ${note}.` : ''}`}
      </p>
      <button type="button" className="hud-enter action pixel" onClick={onEnter}>
        Enter room
      </button>
    </div>
  )
}
