import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { Plugin } from 'vite'
import room1 from '../../public/assets/rooms/room-01-landscape/meta.json' with { type: 'json' }
import room2 from '../../public/assets/rooms/room-02-light-lens/meta.json' with { type: 'json' }
import room3 from '../../public/assets/rooms/room-03-bodies-memory/meta.json' with { type: 'json' }
import room4 from '../../public/assets/rooms/room-04-cross-cultural/meta.json' with { type: 'json' }
import room5 from '../../public/assets/rooms/room-05-scale-space/meta.json' with { type: 'json' }
import { getHallAddress } from '../data/address.ts'
import { describeWork } from '../data/describeWork.ts'
import { getRoomLabel, getWorkImagePath, getWorkPagePath, ROOM_IDS, WORKS_PATH, type RoomId } from '../data/manifest.ts'
import { parseRoomMeta, type RoomItem } from '../data/roomSchema.ts'
import { getThumbnail } from '../data/thumbnails.ts'
import type { Site } from './Page.tsx'
import { WorkPage, type PageLink } from './WorkPage.tsx'
import { WorksIndex } from './WorksIndex.tsx'

/** The same address as og:url in index.html. */
const SITE = 'https://vassar-loeb-3d-gallery.vercel.app'
const STYLES = 'src/pages/work.css'

const META: Record<RoomId, unknown> = {
  'room-01-landscape': room1,
  'room-02-light-lens': room2,
  'room-03-bodies-memory': room3,
  'room-04-cross-cultural': room4,
  'room-05-scale-space': room5,
}

/** The page of all works and every work's own page as HTML, by path. A work that hangs in two rooms has one page. */
export function renderWorkPages(base: string, stylesheet: string): Map<string, string> {
  const site: Site = { home: base, works: base + WORKS_PATH, stylesheet }
  const rooms = ROOM_IDS.map((id) => {
    const meta = parseRoomMeta(META[id], id)
    return { id, label: getRoomLabel(id, meta), items: meta.items }
  })
  const all = rooms.flatMap(({ id, label, items }) => items.map((item) => ({ id, item, label })))
  const works = all.filter(({ item }) => !item.reuseOf)
  const pathOf = (id: RoomId, item: RoomItem) => {
    const work = item.reuseOf ? works.find((other) => `${other.id}/${other.item.file}` === item.reuseOf) : { id, item }
    if (!work) throw new Error(`${id}/${item.id} repeats ${item.reuseOf}, which is not a work in any room.`)
    return getWorkPagePath(work.id, work.item)
  }
  const at = (index: number): PageLink => {
    const { id, item } = works.at(index % works.length)!
    return { title: describeWork(item).title, href: base + pathOf(id, item) }
  }
  const html = (page: ReactNode) => `<!doctype html>${renderToStaticMarkup(page)}`

  const pages = new Map<string, string>()
  pages.set(
    WORKS_PATH,
    html(
      <WorksIndex
        site={site}
        pageUrl={SITE + site.works}
        previewUrl={`${SITE}${base}link-preview.jpg`}
        rooms={rooms.map(({ id, label, items }) => ({
          label,
          works: items.map((item) => {
            const { path, width, height } = getThumbnail(id, item)
            return { item, href: base + pathOf(id, item), image: { src: base + path, width, height } }
          }),
        }))}
      />,
    ),
  )
  works.forEach(({ id, item, label }, index) => {
    const path = pathOf(id, item)
    const image = base + getWorkImagePath(id, item)
    const repeats = all.filter((other) => other.item.reuseOf === `${id}/${item.file}`)
    pages.set(
      path,
      html(
        <WorkPage
          site={site}
          item={item}
          walls={[{ id, item, label }, ...repeats].map((wall) => ({
            room: wall.label,
            href: base + getHallAddress(wall.id, wall.item.id),
          }))}
          image={image}
          pageUrl={SITE + base + path}
          imageUrl={SITE + image}
          previous={at(index - 1)}
          next={at(index + 1)}
        />,
      ),
    )
  })
  return pages
}

/** Adds the page of all works and a plain page for each to the build, and serves the same pages in development. */
export function workPages(): Plugin {
  let base = '/'
  return {
    name: 'work-pages',
    config: () => ({ build: { rolldownOptions: { input: { index: 'index.html', work: STYLES } } } }),
    configResolved(config) {
      base = config.base
    },
    configureServer(server) {
      const pages = renderWorkPages(base, `${base}${STYLES}?direct`)
      server.middlewares.use((request, response, next) => {
        // The project has no Node types, so the address is typed here.
        const path = ((request as { url?: string }).url ?? '').split('?')[0]!.replace(/^\/|\/?$/g, '')
        const page = pages.get(`${path}/`)
        if (!page) return next()
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        response.end(page)
      })
    },
    generateBundle(_, bundle) {
      const styles = Object.values(bundle).find((file) => file.type === 'asset' && file.names.includes('work.css'))
      if (!styles) this.error(`${STYLES} was not built, so the pages of the works would have no styles.`)
      for (const [path, source] of renderWorkPages(base, base + styles.fileName)) {
        this.emitFile({ type: 'asset', fileName: `${path}index.html`, source })
      }
    },
  }
}
