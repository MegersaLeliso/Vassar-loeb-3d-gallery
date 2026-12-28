import { ROOM_IDS, type RoomId } from './manifest.ts'

/** A room's name in addresses. */
export const getRoomSlug = (roomId: RoomId) => roomId.replace(/^room-\d+-/, '')

/** Address of a room, or of one work on its wall, relative to the site's base. Empty for the Rotunda. */
export function getHallAddress(roomId?: RoomId, workId?: string): string {
  if (!roomId) return ''
  const query = new URLSearchParams({ room: getRoomSlug(roomId) })
  if (workId) query.set('work', workId)
  return `?${query}`
}

/** The room and work an address names. A room that does not exist leads to the Rotunda. */
export function readHallAddress(search: string): { room?: RoomId; work?: string } {
  const query = new URLSearchParams(search)
  const room = ROOM_IDS.find((id) => getRoomSlug(id) === query.get('room'))
  return room ? { room, work: query.get('work') ?? undefined } : {}
}
