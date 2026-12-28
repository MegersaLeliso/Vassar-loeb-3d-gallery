import type { ReactNode } from 'react'

/** What every plain page needs to know about where it is served. */
export interface Site {
  /** Address of the gallery itself. */
  home: string
  /** Address of the page that lists every work. */
  works: string
  stylesheet: string
}

interface Props extends Site {
  title: string
  description: string
  /** Full addresses, which link previews need. */
  url: string
  image: { url: string; width: number; height: number; alt: string }
  /** The page is itself the list of works, so it does not link to it. */
  isList?: boolean
  children: ReactNode
}

/** A plain document. It is drawn when the site is built, so it needs no script and no 3D. */
export function Page({ home, works, stylesheet, title, description, url, image, isList, children }: Props) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
        <title>{`${title} | Loeb 3D Gallery`}</title>
        <meta name="description" content={description} />
        <meta name="theme-color" content="#f3f5f4" />
        <link rel="canonical" href={url} />
        <link rel="icon" href={`${home}favicon.png`} sizes="48x48" type="image/png" />
        <link rel="icon" href={`${home}favicon.svg`} sizes="any" type="image/svg+xml" />
        <link rel="apple-touch-icon" href={`${home}apple-touch-icon.png`} />
        <link rel="stylesheet" href={stylesheet} />
        <meta property="og:type" content="website" />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:url" content={url} />
        <meta property="og:image" content={image.url} />
        <meta property="og:image:width" content={String(image.width)} />
        <meta property="og:image:height" content={String(image.height)} />
        <meta property="og:image:alt" content={image.alt} />
        <meta name="twitter:card" content="summary_large_image" />
      </head>
      <body>
        <header className="page-bar">
          <p className="pixel">Loeb 3D Gallery</p>
          <nav aria-label="Gallery">
            {!isList && <a href={works}>All works</a>}
            <a href={home}>Enter the 3D gallery</a>
          </nav>
        </header>
        {children}
      </body>
    </html>
  )
}
