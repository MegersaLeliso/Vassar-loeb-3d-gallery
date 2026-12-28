import type { RoomId } from './manifest.ts'
import type { RoomItem } from './roomSchema.ts'

/** Longest side of a small copy, in pixels. The list of works shows them 160 high, so this stays sharp on phones. */
export const THUMB_SIDE = 480

/** Folder inside each room's folder that holds the small copies. */
export const THUMB_FOLDER = 'thumbs'

export interface Thumbnail {
  /** Relative to public/. */
  path: string
  width: number
  height: number
  /** False when the work's own file is already this small, and is used itself. */
  copy: boolean
}

/** The small picture of a work. A repeat uses its original's. */
export function getThumbnail(roomId: RoomId, item: RoomItem): Thumbnail {
  const [folder, file] = (item.reuseOf ?? `${roomId}/${item.file}`).split('/') as [string, string]
  const { width, height } = item
  const scale = THUMB_SIDE / Math.max(width, height)
  if (scale >= 1) return { path: `assets/rooms/${folder}/${file}`, width, height, copy: false }
  return {
    path: `assets/rooms/${folder}/${THUMB_FOLDER}/${file.replace(/\.\w+$/, '.webp')}`,
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    copy: true,
  }
}
