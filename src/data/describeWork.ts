import type { RoomItem, RoomMeta } from './roomSchema.ts'

export interface WorkLabel {
  title: string
  details: string
  /** No museum record has been found, so the text describes that state, not the work. */
  awaitingRecord: boolean
}

/** Display text for a work, with plain wording where facts are unconfirmed. */
export function describeWork(item: RoomItem): WorkLabel {
  if (!item.title) {
    return {
      title: 'Work awaiting museum record',
      details: 'Facts to be confirmed',
      awaitingRecord: true,
    }
  }
  return {
    title: item.title,
    details: [item.artist, item.date].filter(Boolean).join(', ') || 'Details to be confirmed',
    awaitingRecord: false,
  }
}

/**
 * The wall plaque. A work without a museum record gets only its place in the room, so the wall stays quiet.
 * The drawer carries the full notice.
 */
export function getPlaque(work: WorkLabel, order: number): { title: string; details: string } {
  return work.awaitingRecord ? { title: `Work ${order}`, details: 'Draft label' } : work
}

/** How many of a room's works still need a museum record, if any do. */
export function getRoomNote(room?: RoomMeta): string | undefined {
  const missing = room?.items.filter((item) => describeWork(item).awaitingRecord).length ?? 0
  return missing ? `${missing}\u00a0museum ${missing === 1 ? 'record' : 'records'} needed` : undefined
}
