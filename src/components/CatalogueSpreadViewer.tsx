import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ModalDialog } from './ModalDialog.tsx'

export interface Spread {
  key: string
  /** Shown between the page buttons, and read out with the title when the page turns. */
  status: string
  title: string
  first: ReactNode
  second: ReactNode
  /** The second page holds only an image, which is centered. */
  plate?: boolean
}

interface Props {
  label: string
  closeLabel: string
  spreads: readonly Spread[]
  start?: number
  reducedMotion: boolean
  onClose: () => void
}

/** Any set of two-page spreads as a book. Pages turn on the spine, or change at once with reduced motion. */
export function CatalogueSpreadViewer({ label, closeLabel, spreads, start = 0, reducedMotion, onClose }: Props) {
  const [at, setAt] = useState(start)
  /** The spread being turned away from, while a leaf is in the air. */
  const [from, setFrom] = useState<number>()
  const next = useRef<HTMLButtonElement>(null)
  const last = spreads.length - 1

  const go = (to: number) => {
    if (to < 0 || to > last || to === at) return
    // Browsers focus a page that scrolls, and drop that focus, keys and all, if the new page is too short to.
    if (document.activeElement?.matches('.page')) next.current!.focus()
    // Turning again mid-flip settles the leaf in the air first.
    setFrom(reducedMotion ? undefined : at)
    setAt(to)
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight') go(at + 1)
    else if (event.key === 'ArrowLeft') go(at - 1)
    else if (event.key === 'Home') go(0)
    else if (event.key === 'End') go(last)
    else return
    event.preventDefault()
  }

  const turning = from !== undefined
  const low = spreads[turning ? Math.min(from, at) : at]!
  const high = spreads[turning ? Math.max(from, at) : at]!
  const first = (spread: Spread) => <div className="page">{spread.first}</div>
  const second = (spread: Spread) => <div className={spread.plate ? 'page page-plate' : 'page'}>{spread.second}</div>

  return (
    <ModalDialog label={label} className="catalogue" onClose={onClose} onKeyDown={handleKeyDown}>
      <div className="book">
        {first(low)}
        {second(high)}
        {turning && (
          <div
            key={`${from}-${at}`}
            className="leaf"
            data-direction={at > from ? 'forward' : 'back'}
            aria-hidden="true"
            onAnimationEnd={() => setFrom(undefined)}
          >
            {second(low)}
            {first(high)}
          </div>
        )}
      </div>
      <div className="catalogue-controls">
        <button type="button" className="quiet" aria-disabled={at === 0} onClick={() => go(at - 1)}>
          Previous page
        </button>
        <p role="status">
          {spreads[at]!.status}
          <span className="visually-hidden">: {spreads[at]!.title}</span>
        </p>
        <button ref={next} type="button" className="quiet" aria-disabled={at === last} onClick={() => go(at + 1)}>
          Next page
        </button>
        <button type="button" className="quiet" onClick={onClose}>
          {closeLabel}
        </button>
      </div>
    </ModalDialog>
  )
}
