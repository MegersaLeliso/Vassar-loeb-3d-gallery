import type { WorkLabel } from '../data/describeWork.ts'
import { getWorkImageUrl, type RoomId } from '../data/manifest.ts'
import type { RoomItem } from '../data/roomSchema.ts'
import { CatalogueSpreadViewer, type Spread } from './CatalogueSpreadViewer.tsx'

interface Props {
  roomId: RoomId
  title: string
  note?: string
  items: readonly RoomItem[]
  describe: (item: RoomItem) => WorkLabel
  /** The work to open at. */
  start: number
  reducedMotion: boolean
  onClose: () => void
}

/** A book of the room's works, one to a spread, after a contents spread. */
export function Catalogue({ roomId, title, note, items, describe, start, reducedMotion, onClose }: Props) {
  const contents: Spread = {
    key: 'contents',
    status: 'Contents',
    title,
    first: (
      <>
        <h2 className="page-title">{title}</h2>
        {note && <p>{note}</p>}
      </>
    ),
    second: (
      <ul>
        {items.map((item) => (
          <li key={item.id}>{describe(item).title}</li>
        ))}
      </ul>
    ),
  }
  const works = items.map((item, index): Spread => {
    const work = describe(item)
    return {
      key: item.id,
      status: `Work ${index + 1} of ${items.length}`,
      title: work.title,
      plate: true,
      first: (
        <>
          <h2 className="page-title">{work.title}</h2>
          <p>{work.details}</p>
          {item.medium && <p>{item.medium}</p>}
          {item.dimensions && <p>{item.dimensions}</p>}
          {item.accessionNumber && <p>{item.accessionNumber}</p>}
        </>
      ),
      second: <img src={getWorkImageUrl(roomId, item)} alt={item.altText} width={item.width} height={item.height} />,
    }
  })
  return (
    <CatalogueSpreadViewer
      label={`${title} catalogue`}
      closeLabel="Close catalogue"
      spreads={[contents, ...works]}
      start={start + 1}
      reducedMotion={reducedMotion}
      onClose={onClose}
    />
  )
}
