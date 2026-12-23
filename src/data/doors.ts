import { getAssetUrl, getLobbyDoor, getRoomLabel, LOBBY_MANIFEST, ROOM_IDS, type RoomId } from './manifest.ts'

export type DoorVariant = 'home' | 'next'

/** One of the two doors inside a room. */
export interface RoomDoor {
  variant: DoorVariant
  /** Where it leads. The Rotunda has no room id. */
  targetRoom?: RoomId
  /** On the plaque over it. */
  sign: string
  /** What is seen through its glass. */
  image: string
}

/** The room after this one. The last leads back round to the first. */
export const getNextRoom = (roomId: RoomId): RoomId => ROOM_IDS[(ROOM_IDS.indexOf(roomId) + 1) % ROOM_IDS.length]!

/** Home stands to the left of the first work, and the next room to its right. */
export function getRoomDoors(roomId: RoomId): readonly [home: RoomDoor, next: RoomDoor] {
  const next = getNextRoom(roomId)
  return [
    { variant: 'home', sign: 'Rotunda', image: getAssetUrl(LOBBY_MANIFEST.hero) },
    { variant: 'next', targetRoom: next, sign: `Next · ${getRoomLabel(next)}`, image: getAssetUrl(getLobbyDoor(next).image) },
  ]
}
