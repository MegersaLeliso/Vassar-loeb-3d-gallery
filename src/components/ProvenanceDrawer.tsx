import { describeWork } from '../data/describeWork.ts'
import { FIELD_LABELS, getFact, isSmallFile, type Inspection } from '../data/inspection.ts'
import { getReusedRoom, getRoomLabel } from '../data/manifest.ts'
import type { RoomItem } from '../data/roomSchema.ts'
import { FactList, type Fact } from './FactList.tsx'
import { SlideOver } from './SlideOver.tsx'

interface Props {
  id: string
  open: boolean
  item?: RoomItem
  inspection: Inspection
  onLoupe: () => void
  onBooklet: () => void
  onClose: () => void
}

const FIELDS = ['artist', 'date', 'medium', 'dimensions', 'accessionNumber', 'exhibition'] as const

const link = (href: string | null, text: string) =>
  href ? (
    <a href={href} target="_blank" rel="noreferrer">
      {text} (opens in a new tab)
    </a>
  ) : (
    'Not found yet'
  )

/** Shows what is recorded and what is still unknown. Never fills a gap. */
export function ProvenanceDrawer({ id, open, item, inspection, onLoupe, onBooklet, onClose }: Props) {
  return (
    <SlideOver id={id} title="Provenance" side="right" open={open} onClose={onClose}>
      {item && <Details {...{ item, inspection, onLoupe, onBooklet }} />}
    </SlideOver>
  )
}

function Details({
  item,
  inspection,
  onLoupe,
  onBooklet,
}: Pick<Props, 'inspection' | 'onLoupe' | 'onBooklet'> & { item: RoomItem }) {
  const reusedRoom = getReusedRoom(item)
  const work = [item.artist, item.title].filter(Boolean).join(', ')
  const label = describeWork(item)
  const captions: Fact[] = []
  if (item.captionCredit) captions.push(['Credit in the source caption', item.captionCredit])
  if (item.captionCopyright) captions.push(['Copyright in the source caption', item.captionCopyright])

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
      <FactList facts={FIELDS.map((field) => [FIELD_LABELS[field], getFact(item, field), !item[field]])} />

      <h3>Source</h3>
      <FactList
        facts={[
          ...captions,
          ['Page', link(item.sourcePageUrl, 'Source page'), !item.sourcePageUrl],
          ['Image', link(item.sourceUrl, 'Source image'), !item.sourceUrl],
          ['File shown here', `${item.width} × ${item.height} pixels${isSmallFile(item) ? ', a small copy' : ''}`],
        ]}
      />
    </div>
  )
}
