import { FIELD_LABELS, getFact, isSmallFile } from '../data/inspection.ts'
import type { RoomItem } from '../data/roomSchema.ts'
import { FactList, type Fact } from './FactList.tsx'

const FIELDS = ['artist', 'date', 'medium', 'dimensions', 'accessionNumber', 'exhibition'] as const

const link = (href: string | null, text: string) =>
  href ? (
    <a href={href} target="_blank" rel="noreferrer">
      {text} (opens in a new tab)
    </a>
  ) : (
    'Not found yet'
  )

/** A work's recorded facts and where they come from, in the drawer and on its page. Never fills a gap. */
export function WorkFacts({ item, heading: Heading = 'h3' }: { item: RoomItem; heading?: 'h2' | 'h3' }) {
  const captions: Fact[] = []
  if (item.captionCredit) captions.push(['Credit in the source caption', item.captionCredit])
  if (item.captionCopyright) captions.push(['Copyright in the source caption', item.captionCopyright])

  return (
    <>
      <FactList facts={FIELDS.map((field) => [FIELD_LABELS[field], getFact(item, field), !item[field]])} />

      <Heading>Source</Heading>
      <FactList
        facts={[
          ...captions,
          ['Page', link(item.sourcePageUrl, 'Source page'), !item.sourcePageUrl],
          ['Image', link(item.sourceUrl, 'Source image'), !item.sourceUrl],
          ['File shown here', `${item.width} × ${item.height} pixels${isSmallFile(item) ? ', a small copy' : ''}`],
        ]}
      />
    </>
  )
}
