import { getRoomSlug } from './address.ts'
import { parseRoomMeta, type RoomItem, type RoomMeta } from './roomSchema.ts'

export const ROOM_IDS = [
  'room-01-landscape',
  'room-02-light-lens',
  'room-03-bodies-memory',
  'room-04-cross-cultural',
  'room-05-scale-space',
] as const

export type RoomId = (typeof ROOM_IDS)[number]

export interface LobbyDoor {
  roomId: RoomId
  /** Working name shown until meta.json has a confirmed title. */
  label: string
  image: string
}

/** Image paths are relative to public/. Turn them into URLs with getAssetUrl. */
export const LOBBY_MANIFEST = {
  hero: 'assets/lobby/hero-pavilion.webp',
  doors: [
    { roomId: 'room-01-landscape', label: 'Landscape', image: 'assets/lobby/door-01-landscape.jpg' },
    { roomId: 'room-02-light-lens', label: 'Light & Lens', image: 'assets/lobby/door-02-light-lens.jpeg' },
    { roomId: 'room-03-bodies-memory', label: 'Bodies memory', image: 'assets/lobby/door-03-bodies-memory.jpg' },
    { roomId: 'room-04-cross-cultural', label: 'Cross cultural', image: 'assets/lobby/door-04-cross-cultural.jpg' },
    { roomId: 'room-05-scale-space', label: 'Scale & Space', image: 'assets/lobby/door-05-monumental.jpg' },
  ],
} as const satisfies {
  hero: string
  doors: readonly LobbyDoor[]
}

/** Every lobby image: the hero, then the five doors. */
export const LOBBY_IMAGES: readonly string[] = [LOBBY_MANIFEST.hero, ...LOBBY_MANIFEST.doors.map((door) => door.image)]

const DOOR_BY_ROOM = Object.fromEntries(LOBBY_MANIFEST.doors.map((door) => [door.roomId, door])) as Record<
  RoomId,
  LobbyDoor
>

export function getLobbyDoor(roomId: RoomId): LobbyDoor {
  return DOOR_BY_ROOM[roomId]
}

/** URL for a path relative to public/, respecting Vite's `base` setting. */
export function getAssetUrl(path: string): string {
  return import.meta.env.BASE_URL + path.split('/').map(encodeURIComponent).join('/')
}

/** URL for a file inside a room folder, such as an item's `file`. */
export function getRoomAssetUrl(roomId: RoomId, file: string): string {
  return getAssetUrl(`assets/rooms/${roomId}/${file}`)
}

async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
  const response = await fetch(url, { signal })
  // Vite and most static hosts answer a missing file with index.html and status 200.
  if (!response.ok || response.headers.get('content-type')?.includes('text/html')) {
    throw new Error(`Could not load ${url} (status ${response.status})`)
  }
  return response.json()
}

export async function loadRoomManifest(roomId: RoomId, signal?: AbortSignal): Promise<RoomMeta> {
  const url = getRoomAssetUrl(roomId, 'meta.json')
  const room = parseRoomMeta(await fetchJson(url, signal), url)
  if (room.id !== roomId) throw new Error(`${url} has id "${room.id}", expected "${roomId}"`)
  return room
}

/** Loads every room in ROOM_IDS order. Rejects if any room fails. */
export function loadAllRooms(signal?: AbortSignal): Promise<RoomMeta[]> {
  return Promise.all(ROOM_IDS.map((id) => loadRoomManifest(id, signal)))
}

/** The room whose image a work intentionally repeats, if it does. */
export const getReusedRoom = (item: RoomItem) => item.reuseOf?.split('/')[0] as RoomId | undefined

/** The work a repeat was taken from, once its room has loaded. */
export function getOriginal(item: RoomItem, rooms: Partial<Record<RoomId, RoomMeta>>): RoomItem | undefined {
  const file = item.reuseOf?.split('/')[1]
  return rooms[getReusedRoom(item)!]?.items.find((other) => other.file === file)
}

/** Path of a work's image, relative to public/. A repeat uses the original file. */
export const getWorkImagePath = (roomId: RoomId, item: RoomItem) => `assets/rooms/${item.reuseOf ?? `${roomId}/${item.file}`}`

/** A work's image. A repeat loads the original file, so the browser fetches and caches it once. */
export const getWorkImageUrl = (roomId: RoomId, item: RoomItem) => getAssetUrl(getWorkImagePath(roomId, item))

/** Path of the page that lists every work. */
export const WORKS_PATH = 'works/'

/**
 * Path of a work's plain page. It is made from ids, not titles, so correcting a fact never breaks a link.
 * A repeat has no page of its own: ask for its original's.
 */
export const getWorkPagePath = (roomId: RoomId, item: RoomItem) => `${WORKS_PATH}${getRoomSlug(roomId)}/${item.id}/`

/** The confirmed room title, or the door's working name until one is confirmed. */
export function getRoomLabel(roomId: RoomId, room?: RoomMeta): string {
  return room?.title ?? getLobbyDoor(roomId).label
}
