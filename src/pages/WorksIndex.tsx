import { describeWork } from '../data/describeWork.ts'
import type { RoomItem } from '../data/roomSchema.ts'
import { Page, type Site } from './Page.tsx'

interface Props {
  site: Site
  /** Full addresses, which link previews need. */
  pageUrl: string
  previewUrl: string
  rooms: readonly { label: string; works: readonly { item: RoomItem; href: string; image: { src: string; width: number; height: number } }[] }[]
}

/** Every work, room by room, in the order it hangs. A work in two rooms is listed in both, with one page. */
export function WorksIndex({ site, pageUrl, previewUrl, rooms }: Props) {
  return (
    <Page
      {...site}
      isList
      title="All works"
      description={`Every work in the gallery, room by room: ${rooms.map(({ label }) => label).join(', ')}.`}
      url={pageUrl}
      // The gallery's own link preview, as in index.html.
      image={{ url: previewUrl, width: 1200, height: 630, alt: 'A round white lobby with three framed doors, titled Loeb 3D Gallery.' }}
    >
      <main className="works">
        <h1 className="pixel">All works</h1>
        {rooms.map(({ label, works }) => (
          <section key={label} aria-label={label}>
            <h2 className="pixel">{label}</h2>
            <ul>
              {works.map(({ item, href, image }) => {
                const { title, details } = describeWork(item)
                return (
                  <li key={item.id}>
                    <a href={href}>
                      {/* The title beside it names the link, and the work's page describes the image. */}
                      <img {...image} alt="" loading="lazy" />
                      <span className="works-title">{title}</span>
                    </a>
                    <p>{details}</p>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </main>
    </Page>
  )
}
