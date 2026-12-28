// Makes the small copies shown in the list of all works. Run it after adding or replacing a work's image.
// Needs cwebp, from Google's WebP tools (on a Mac: brew install webp). The originals are only read.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { ROOM_IDS } from '../data/manifest.ts'
import { parseRoomMeta } from '../data/roomSchema.ts'
import { getThumbnail } from '../data/thumbnails.ts'

const PUBLIC = resolve(import.meta.dirname, '../../public')
const QUALITY = '88'

for (const roomId of ROOM_IDS) {
  const dir = join(PUBLIC, 'assets/rooms', roomId)
  const { items } = parseRoomMeta(JSON.parse(readFileSync(join(dir, 'meta.json'), 'utf8')), roomId)
  for (const item of items) {
    const { path, width, height, copy } = getThumbnail(roomId, item)
    if (!copy || item.reuseOf) continue
    const out = join(PUBLIC, path)
    mkdirSync(dirname(out), { recursive: true })
    // The color profile is kept, so the copy has the colors of the original.
    const options = ['-quiet', '-metadata', 'icc', '-q', QUALITY, '-m', '6', '-sharp_yuv', '-resize', `${width}`, `${height}`]
    execFileSync('cwebp', [...options, join(dir, item.file), '-o', out], { stdio: 'inherit' })
    console.log(`${path}: ${width}x${height}, ${item.bytes} to ${statSync(out).size} bytes`)
  }
}
