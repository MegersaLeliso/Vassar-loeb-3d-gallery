import type { CatalogueSpread, RoomItem, SpreadField } from './roomSchema.ts'

export const FIELD_LABELS: Record<SpreadField, string> = {
  title: 'Title',
  artist: 'Artist',
  date: 'Date',
  medium: 'Medium',
  dimensions: 'Dimensions',
  accessionNumber: 'Accession number',
  exhibition: 'Exhibition',
}

export const NOT_CONFIRMED = 'Not confirmed'

/** A recorded fact in full, or a plain statement that it is missing. */
export function getFact(item: RoomItem, field: SpreadField): string {
  const value = item[field]
  if (!value) return NOT_CONFIRMED
  return field === 'artist' && item.artistInfo ? `${value} (${item.artistInfo})` : value
}

/** Below this many pixels on its longer side, an image has little more to show up close. */
const SMALL_FILE_PX = 700

export const isSmallFile = ({ width, height }: RoomItem) => Math.max(width, height) < SMALL_FILE_PX

export interface Inspection {
  loupe: boolean
  spreads?: readonly CatalogueSpread[]
}

/** How a work can be looked at. A repeat follows its original unless it says otherwise. */
export function getInspection(item: RoomItem, original?: RoomItem): Inspection {
  const source = item.inspectionMode ? item : (original ?? item)
  return {
    loupe: source.inspectionMode !== 'wall',
    spreads: source.inspectionMode === 'booklet' ? source.catalogueSpreads : undefined,
  }
}
