import { WorkFacts } from '../components/WorkFacts.tsx'
import { describeWork } from '../data/describeWork.ts'
import type { RoomItem } from '../data/roomSchema.ts'
import { Page, type Site } from './Page.tsx'

export interface PageLink {
  title: string
  href: string
}

interface Props {
  site: Site
  item: RoomItem
  /** Every wall the work hangs on, its own room's first. */
  walls: readonly { room: string; href: string }[]
  image: string
  /** Full addresses, which link previews need. */
  pageUrl: string
  imageUrl: string
  previous: PageLink
  next: PageLink
}

/** One work: its image, its recorded facts and where they come from. */
export function WorkPage({ site, item, walls, image, pageUrl, imageUrl, previous, next }: Props) {
  const work = describeWork(item)
  const alt = item.altText || work.title
  return (
    <Page
      {...site}
      title={item.artist ? `${work.title}, ${item.artist}` : work.title}
      description={[work.details, item.medium, item.altText].filter(Boolean).join('. ')}
      url={pageUrl}
      image={{ url: imageUrl, width: item.width, height: item.height, alt }}
    >
      <main className="work">
        <a className="work-image" href={image} aria-label={`Open the image of ${work.title} by itself`}>
          <img src={image} alt={alt} width={item.width} height={item.height} />
        </a>
        <div className="work-text">
          <h1>{work.title}</h1>
          <p>{work.details}</p>
          {walls.map(({ room, href }) => (
            <p key={href}>
              <a className="wall-link" href={href}>{`See it on the wall in ${room}`}</a>
            </p>
          ))}
          {item.description && <p>{item.description}</p>}
          <WorkFacts item={item} heading="h2" />
        </div>
      </main>
      <nav className="page-nav" aria-label="Other works">
        <a href={previous.href} rel="prev">{`Previous: ${previous.title}`}</a>
        <a href={next.href} rel="next">{`Next: ${next.title}`}</a>
      </nav>
    </Page>
  )
}
