import { FIELD_LABELS, getFact } from '../data/inspection.ts'
import type { CatalogueSpread, RoomItem } from '../data/roomSchema.ts'
import { CatalogueSpreadViewer, type Spread } from './CatalogueSpreadViewer.tsx'
import { FactList } from './FactList.tsx'
import { Locator } from './Locator.tsx'

interface Props {
  title: string
  image: string
  item: RoomItem
  spreads: readonly CatalogueSpread[]
  reducedMotion: boolean
  onClose: () => void
}

/** The whole image, or a region of it. The inner svg clips to the region at any page shape. */
function Plate({ image, item, spread, label }: { image: string; item: RoomItem; spread: CatalogueSpread; label: string }) {
  const { x, y, width, height } = spread.region ?? { x: 0, y: 0, width: item.width, height: item.height }
  return (
    <svg className="plate" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <svg width={width} height={height} viewBox={`${x} ${y} ${width} ${height}`}>
        <image href={image} width={item.width} height={item.height} />
      </svg>
    </svg>
  )
}

/** One work's own spreads: details of its image beside notes and recorded facts. */
export function WorkBooklet({ title, image, item, spreads, reducedMotion, onClose }: Props) {
  const pages = spreads.map((spread, index): Spread => ({
    key: String(index),
    status: `Spread ${index + 1} of ${spreads.length}`,
    title: spread.title,
    plate: true,
    first: (
      <>
        <div className="page-notes">
          <h2 className="page-title">{spread.title}</h2>
          {spread.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
        {spread.fields && (
          <FactList facts={spread.fields.map((field) => [FIELD_LABELS[field], getFact(item, field), !item[field]])} />
        )}
        {spread.region && <Locator image={image} item={item} region={spread.region} />}
      </>
    ),
    second: <Plate image={image} item={item} spread={spread} label={`${title}: ${spread.title}`} />,
  }))
  return (
    <CatalogueSpreadViewer
      label={`${title} booklet`}
      closeLabel="Close booklet"
      spreads={pages}
      reducedMotion={reducedMotion}
      onClose={onClose}
    />
  )
}
