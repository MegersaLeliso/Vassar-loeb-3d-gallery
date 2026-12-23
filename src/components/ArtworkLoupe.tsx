import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { isSmallFile } from '../data/inspection.ts'
import { clampView, fitView, getLimits, isFit, panBy, zoomAt, type Bounds, type View } from '../data/panZoom.ts'
import type { RoomItem } from '../data/roomSchema.ts'
import { ModalDialog } from './ModalDialog.tsx'

const BUTTON_ZOOM = 1.5
const KEY_PAN = 80

interface Props {
  title: string
  image: string
  item: RoomItem
  onClose: () => void
}

/** Full-screen close looking. Its own layer, so no gesture here reaches the room's scroll or camera. */
export function ArtworkLoupe({ title, image, item, onClose }: Props) {
  const stage = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const [bounds, setBounds] = useState<Bounds>()
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 })
  /** Eases steps from buttons and keys. Drags, wheels and pinches follow the hand directly. */
  const [eased, setEased] = useState(false)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')

  useLayoutEffect(() => {
    const el = stage.current!
    let previous: Bounds | undefined
    const measure = () => {
      const next = {
        stageWidth: el.clientWidth,
        stageHeight: el.clientHeight,
        imageWidth: item.width,
        imageHeight: item.height,
      }
      const before = previous
      previous = next
      setEased(false)
      setBounds(next)
      setView((current) => {
        if (!before || isFit(current, before)) return fitView(next)
        // Keep the middle of the view in the middle.
        const dx = (next.stageWidth - before.stageWidth) / 2
        const dy = (next.stageHeight - before.stageHeight) / 2
        return clampView({ ...current, x: current.x + dx, y: current.y + dy }, next)
      })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [item.width, item.height])

  // Added by hand: React's wheel listeners are passive and could not stop the browser's own zoom.
  useEffect(() => {
    const el = stage.current!
    if (!bounds) return
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault()
      event.stopPropagation()
      const rect = el.getBoundingClientRect()
      const lines = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1
      // Trackpad pinches arrive as small wheel steps with ctrlKey set.
      const factor = Math.exp(-event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.002))
      setEased(false)
      setView((current) => zoomAt(current, bounds, factor, event.clientX - rect.left, event.clientY - rect.top))
    }
    el.addEventListener('wheel', handleWheel, { passive: false })
    return () => el.removeEventListener('wheel', handleWheel)
  }, [bounds])

  const change = (next: (current: View, bounds: Bounds) => View) => {
    if (!bounds) return
    setEased(true)
    setView((current) => next(current, bounds))
  }
  const zoom = (factor: number) =>
    change((current, b) => zoomAt(current, b, factor, b.stageWidth / 2, b.stageHeight / 2))
  const pan = (dx: number, dy: number) => change((current, b) => panBy(current, b, dx, dy))
  const reset = () => change((_, b) => fitView(b))

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === '+' || event.key === '=') zoom(BUTTON_ZOOM)
    else if (event.key === '-' || event.key === '_') zoom(1 / BUTTON_ZOOM)
    else if (event.key === '0') reset()
    else if (event.key === 'ArrowLeft') pan(KEY_PAN, 0)
    else if (event.key === 'ArrowRight') pan(-KEY_PAN, 0)
    else if (event.key === 'ArrowUp') pan(0, KEY_PAN)
    else if (event.key === 'ArrowDown') pan(0, -KEY_PAN)
    else return
    event.preventDefault()
  }

  const at = (event: { clientX: number; clientY: number }) => {
    const rect = stage.current!.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  const handlePointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || pointers.current.size >= 2) return
    stage.current!.setPointerCapture(event.pointerId)
    pointers.current.set(event.pointerId, at(event))
  }

  const handlePointerMove = (event: PointerEvent) => {
    const before = pointers.current.get(event.pointerId)
    if (!before || !bounds) return
    const now = at(event)
    const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
    pointers.current.set(event.pointerId, now)
    setEased(false)
    if (!other) {
      setView((current) => panBy(current, bounds, now.x - before.x, now.y - before.y))
      return
    }
    // Two fingers: zoom by how far they spread, about their midpoint, and pan as the midpoint moves.
    const spread = (point: { x: number; y: number }) => Math.max(1, Math.hypot(point.x - other.x, point.y - other.y))
    const factor = spread(now) / spread(before)
    const middle = { x: (before.x + other.x) / 2, y: (before.y + other.y) / 2 }
    setView((current) =>
      panBy(
        zoomAt(current, bounds, factor, middle.x, middle.y),
        bounds,
        (now.x - before.x) / 2,
        (now.y - before.y) / 2,
      ),
    )
  }

  const release = (event: PointerEvent) => {
    pointers.current.delete(event.pointerId)
  }

  const limits = bounds && getLimits(bounds)
  // 100% puts one image pixel on one screen pixel, which on a sharp display is less than one CSS pixel.
  const percent = Math.round(view.scale * devicePixelRatio * 100)
  const small = isSmallFile(item)

  return (
    <ModalDialog label={`${title}, close view`} className="loupe" onClose={onClose} onKeyDown={handleKeyDown}>
      <div
        ref={stage}
        className="loupe-stage"
        role="group"
        aria-label="Image. Arrow keys move it, plus and minus zoom, and zero shows all of it."
        tabIndex={0}
        data-draggable={(bounds && !isFit(view, bounds)) || undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onDoubleClick={(event) => {
          const { x, y } = at(event)
          change((current, b) => (isFit(current, b) ? zoomAt(current, b, 2.5, x, y) : fitView(b)))
        }}
      >
        {status === 'loading' && (
          <p className="loupe-loading" role="status">
            Loading image…
          </p>
        )}
        {status === 'failed' ? (
          <p role="alert">The image could not be loaded. Close this view and try again.</p>
        ) : (
          <img
            src={image}
            alt={item.altText || title}
            width={item.width}
            height={item.height}
            draggable={false}
            data-eased={eased || undefined}
            style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
            onLoad={() => setStatus('ready')}
            onError={() => setStatus('failed')}
          />
        )}
      </div>
      <div className="loupe-bar">
        <div className="loupe-text">
          <p>{title}</p>
          <p className="loupe-note">
            {small
              ? `Small file, ${item.width} × ${item.height} pixels. Fine detail needs a larger original.`
              : `${item.width} × ${item.height} pixels.${percent > 100 ? ' Zoomed past the detail in this file.' : ''}`}
          </p>
        </div>
        <button
          type="button"
          className="quiet"
          aria-disabled={!limits || view.scale <= limits.min * 1.001}
          onClick={() => zoom(1 / BUTTON_ZOOM)}
        >
          Zoom out
        </button>
        <p role="status" className="loupe-zoom">{`${percent}%`}</p>
        <button
          type="button"
          className="quiet"
          aria-disabled={!limits || view.scale >= limits.max * 0.999}
          onClick={() => zoom(BUTTON_ZOOM)}
        >
          Zoom in
        </button>
        <button type="button" className="quiet" onClick={reset}>
          Show all
        </button>
        <button type="button" className="quiet" onClick={onClose}>
          Close
        </button>
      </div>
    </ModalDialog>
  )
}
