import { describeWork } from '../data/describeWork.ts'
import type { Inspection } from '../data/inspection.ts'
import { getReusedRoom, getRoomLabel } from '../data/manifest.ts'
import type { RoomItem } from '../data/roomSchema.ts'
import { SlideOver } from './SlideOver.tsx'
import { WorkFacts } from './WorkFacts.tsx'

interface Props {
  id: string
  open: boolean
  item?: RoomItem
  /** Address of the work's plain page. */
  page?: string
  inspection: Inspection
  onLoupe: () => void
  onBooklet: () => void
  onClose: () => void
}

/** Shows what is recorded and what is still unknown. Never fills a gap. */
export function ProvenanceDrawer({ id, open, item, page, inspection, onLoupe, onBooklet, onClose }: Props) {
  return (
    <SlideOver id={id} title="Provenance" side="right" open={open} onClose={onClose}>
      {item && <Details {...{ item, page, inspection, onLoupe, onBooklet }} />}
    </SlideOver>
  )
}

function Details({
  item,
  page,
  inspection,
  onLoupe,
  onBooklet,
}: Pick<Props, 'page' | 'inspection' | 'onLoupe' | 'onBooklet'> & { item: RoomItem }) {
  const reusedRoom = getReusedRoom(item)
  const work = [item.artist, item.title].filter(Boolean).join(', ')
  const label = describeWork(item)

  return (
    <div className="provenance">
      <p className="provenance-title">{label.title}</p>
      {(inspection.loupe || inspection.spreads) && (
        <div className="provenance-actions">
          {inspection.loupe && (
            <button type="button" className="action" onClick={onLoupe}>
              Look closer
            </button>
          )}
          {inspection.spreads && (
            <button type="button" className="action" onClick={onBooklet}>
              Open booklet
            </button>
          )}
        </div>
      )}
      {label.awaitingRecord && <p className="provenance-flag">The museum record for this work has not been confirmed yet.</p>}
      {reusedRoom && <p>{[`Also shown in ${getRoomLabel(reusedRoom)}`, work].filter(Boolean).join(' — ')}</p>}
      {page && (
        <p>
          <a href={page} target="_blank" rel="noreferrer">
            Page for this work (opens in a new tab)
          </a>
        </p>
      )}
      <WorkFacts item={item} />
    </div>
  )
}
