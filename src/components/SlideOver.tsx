import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  id: string
  title: string
  side: 'left' | 'right'
  open: boolean
  onClose: () => void
  children: ReactNode
}

/** A panel that slides over the room without blocking it. Takes focus when it opens. */
export function SlideOver({ id, title, side, open, onClose, children }: Props) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (open) heading.current?.focus({ preventScroll: true })
  }, [open])

  return (
    <aside id={id} className="slide-over" data-side={side} data-open={open || undefined} inert={!open} aria-label={title}>
      <div className="slide-over-head">
        <h2 ref={heading} className="pixel" tabIndex={-1}>
          {title}
        </h2>
        <button type="button" className="quiet" onClick={onClose}>
          Close
        </button>
      </div>
      {children}
    </aside>
  )
}
