// Checks every room's meta.json and the lobby manifest against the files on disk. Any mismatch exits 1.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { imageSize } from 'image-size'
import { getLobbyDoor, LOBBY_IMAGES, LOBBY_MANIFEST, ROOM_IDS } from '../data/manifest.ts'
import { parseRoomMeta } from '../data/roomSchema.ts'
import { getThumbnail, THUMB_FOLDER } from '../data/thumbnails.ts'

const PUBLIC = resolve(import.meta.dirname, '../../public')
const ROOMS = join(PUBLIC, 'assets/rooms')
const IMAGE = /\.(jpe?g|png|webp)$/i

const errors = []

function readJson(path, label) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    errors.push(`${label}: ${error.message}`)
  }
}

const listImages = (dir) => (existsSync(dir) ? readdirSync(dir).filter((name) => IMAGE.test(name)) : [])

// Rooms
const items = new Map()
const roomFiles = []
const folders = readdirSync(ROOMS, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name)
for (const name of folders) {
  if (!ROOM_IDS.includes(name)) errors.push(`${name}: folder is not listed in ROOM_IDS`)
}

for (const roomId of new Set([...ROOM_IDS, ...folders])) {
  const dir = join(ROOMS, roomId)
  const onDisk = listImages(dir)
  roomFiles.push(...onDisk.map((name) => `assets/rooms/${roomId}/${name}`))
  const raw = readJson(join(dir, 'meta.json'), `${roomId}/meta.json`)
  if (raw === undefined) continue

  let room
  try {
    room = parseRoomMeta(raw, `${roomId}/meta.json`)
  } catch (error) {
    errors.push(error.message)
    continue
  }

  if (room.id !== roomId) errors.push(`${roomId}: meta.json id is "${room.id}"`)
  const door = getLobbyDoor(roomId)
  if (door?.image !== room.doorImage) {
    errors.push(`${roomId}: doorImage "${room.doorImage}" does not match LOBBY_MANIFEST "${door?.image}"`)
  }

  for (const file of onDisk) {
    if (!room.items.some((item) => item.file === file)) errors.push(`${roomId}/${file}: on disk but not in meta.json`)
  }

  for (const item of room.items) {
    const label = `${roomId}/${item.file}`
    items.set(label, item)

    // Compare against the listing, so a case difference fails here as it would on a Linux host.
    if (!onDisk.includes(item.file)) {
      errors.push(`${label}: in meta.json but not on disk`)
    } else {
      const data = readFileSync(join(dir, item.file))
      if (item.reuseOf) {
        const original = join(ROOMS, item.reuseOf)
        if (item.reuseOf === label) errors.push(`${label}: reuseOf points to itself`)
        else if (!existsSync(original)) errors.push(`${label}: reuseOf target ${item.reuseOf} is not on disk`)
        else if (!data.equals(readFileSync(original))) errors.push(`${label}: differs from reuseOf target ${item.reuseOf}`)
      }
      if (data.length !== item.bytes) errors.push(`${label}: bytes is ${item.bytes}, file has ${data.length}`)
      try {
        const { width, height, type } = imageSize(data)
        const format = type === 'jpg' ? 'jpeg' : type
        if (width !== item.width || height !== item.height) {
          errors.push(`${label}: size is ${item.width}x${item.height}, file is ${width}x${height}`)
        }
        if (format !== item.format) errors.push(`${label}: format is ${item.format}, file is ${format}`)
        const extension = item.file.split('.').pop().toLowerCase().replace('jpg', 'jpeg')
        if (extension !== format) errors.push(`${label}: extension does not match its ${format} contents`)
      } catch (error) {
        errors.push(`${label}: unreadable image (${error.message})`)
      }
    }
  }
}

// Small copies for the list of works. They are made by `npm run thumbnails`, never by hand.
const thumbs = new Set()
for (const [label, item] of items) {
  const { path, width, height, copy } = getThumbnail(label.split('/')[0], item)
  if (!copy || thumbs.has(path)) continue
  thumbs.add(path)
  const file = join(PUBLIC, path)
  if (!existsSync(file)) {
    errors.push(`${label}: has no small copy; run npm run thumbnails`)
    continue
  }
  const size = imageSize(readFileSync(file))
  if (size.type !== 'webp' || size.width !== width || size.height !== height) {
    errors.push(`${path}: is ${size.type} ${size.width}x${size.height}, expected webp ${width}x${height}; run npm run thumbnails`)
  }
}
for (const roomId of folders) {
  for (const name of listImages(join(ROOMS, roomId, THUMB_FOLDER))) {
    const path = `assets/rooms/${roomId}/${THUMB_FOLDER}/${name}`
    if (!thumbs.has(path)) errors.push(`${path}: is a small copy of no work`)
  }
}

// A repeat must point at a work that is itself listed, and is not a repeat too.
for (const [label, item] of items) {
  const { reuseOf } = item
  if (!reuseOf) continue
  const original = items.get(reuseOf)
  if (!original) errors.push(`${label}: reuseOf target ${reuseOf} is not in meta.json`)
  else if (original.reuseOf) errors.push(`${label}: reuseOf target ${reuseOf} is itself a repeat`)
  for (const key of ['captionCredit', 'captionCopyright']) {
    if (original && item[key] !== original[key]) errors.push(`${label}: ${key} differs from reuseOf target ${reuseOf}`)
  }
}

// Lobby
const lobbyFiles = listImages(join(PUBLIC, 'assets/lobby')).map((name) => `assets/lobby/${name}`)
if (LOBBY_MANIFEST.doors.map((d) => d.roomId).join() !== ROOM_IDS.join()) {
  errors.push('LOBBY_MANIFEST: needs one door per room, in ROOM_IDS order')
}
for (const path of LOBBY_IMAGES) {
  if (!lobbyFiles.includes(path)) errors.push(`${path}: in LOBBY_MANIFEST but not on disk`)
}
for (const path of lobbyFiles) {
  if (!LOBBY_IMAGES.includes(path)) errors.push(`${path}: on disk but not in LOBBY_MANIFEST`)
}

if (errors.length) console.log(`Mismatches (${errors.length}):\n${errors.map((e) => `  x ${e}`).join('\n')}\n`)
console.log(
  `${folders.length} rooms, ${roomFiles.length} room images, ${thumbs.size} small copies, ${lobbyFiles.length} lobby images: ` +
    `${errors.length} mismatches`,
)
process.exitCode = errors.length ? 1 : 0
