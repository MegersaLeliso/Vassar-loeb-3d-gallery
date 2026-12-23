import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'

const SWIPE_PX = 40
/** A turn that has not moved for this long was cut short. */
const STALL_MS = 200
/**
 * Full turns in the scroll track. The visitor starts in the middle and is put back there at every rest, by whole
 * turns that cannot be seen, so neither end is ever reached.
 */
export const RING_TURNS = 21
const HALF = Math.floor(RING_TURNS / 2)

/** The remainder that is never negative, so the bay before the first is the last. */
const wrap = (value: number, count: number) => ((value % count) + count) % count

interface Options {
  /** Bays in the ring. 0 while they are still loading. */
  count: number
  initial?: number
  reducedMotion: boolean
  /** Leaves the ring where it stops, because the view is about to unmount. */
  paused?: boolean
  /** Called when the visitor first moves the ring, and on every move after. */
  onTravel?: () => void
}

/**
 * Scroll position drives the ring, which has no ends. Places are measured in bays and keep counting past the last
 * one or below zero. Only the angle, their remainder, is ever shown.
 */
export function useRingScroll({ count, initial = 0, reducedMotion, paused = false, onTravel }: Options) {
  const [active, setActive] = useState(initial)

  const scroller = useRef<HTMLDivElement>(null)
  /** One focusable element per bay. */
  const targets = useRef<(HTMLElement | null)[]>([])
  const position = useRef(initial)
  /** What is on screen. The same as `position`, except that reduced motion shows whole bays only. */
  const shown = useRef(initial)
  /** Called whenever `shown` may have changed. */
  const moved = useRef<() => void>(undefined)
  /** Where a key press or click is heading. Undefined while the visitor scrolls freely. */
  const target = useRef<number>(undefined)
  /** The last bay the ring stopped at, used to tell which way the visitor scrolled. */
  const rest = useRef(initial)
  const swipeStart = useRef<number>(undefined)
  const holdsFocus = useRef(false)
  /** Pixels per bay when the scroll offset was last set for the window's size. */
  const size = useRef(0)
  const stall = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => () => clearTimeout(stall.current), [])

  const stepSize = useCallback(() => {
    const el = scroller.current!
    return (el.scrollHeight - el.clientHeight) / (count * RING_TURNS)
  }, [count])

  /** Scroll offset of a place on the ring. */
  const offsetOf = useCallback((place: number) => (place + HALF * count) * stepSize(), [count, stepSize])

  const render = useCallback(() => {
    if (!scroller.current || !count) return
    shown.current = reducedMotion ? Math.round(position.current) : position.current
    scroller.current.style.setProperty('--turn', `${(wrap(shown.current, count) * 360) / count}deg`)
    moved.current?.()
    setActive(wrap(Math.round(target.current ?? position.current), count))
  }, [count, reducedMotion])

  /** Puts the scroll offset back where the ring is. */
  const hold = useCallback(() => {
    size.current = stepSize()
    scroller.current!.scrollTo({ top: offsetOf(target.current ?? position.current), behavior: 'instant' })
    render()
  }, [offsetOf, render, stepSize])

  // Restore the position on mount, and hold it when the window changes size.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || !count) return
    hold()
    const observer = new ResizeObserver(hold)
    observer.observe(el)
    return () => observer.disconnect()
  }, [count, hold])

  // Roving tabindex: if a bay has focus, focus follows the active bay.
  useEffect(() => {
    if (targets.current.includes(document.activeElement as HTMLElement)) {
      targets.current[active]?.focus({ preventScroll: true })
    }
  }, [active])

  /** Moves back to the middle of the track by whole turns. The angle, and so the view, stays the same. */
  const recenter = () => {
    const turns = Math.round(position.current / count) * count
    if (!turns) return
    position.current -= turns
    rest.current -= turns
    if (target.current !== undefined) target.current -= turns
    scroller.current!.scrollTo({ top: offsetOf(position.current), behavior: 'instant' })
  }

  const travelTo = (to: number) => {
    const el = scroller.current
    if (!el || !count) return
    target.current = to
    // Only after many turns without a rest.
    if (Math.abs(to) > (HALF - 1) * count) recenter()
    setActive(wrap(to, count))
    el.scrollTo({ top: offsetOf(target.current), behavior: reducedMotion ? 'instant' : 'smooth' })
    onTravel?.()
    watch()
  }

  /**
   * Finishes a turn that something else cut short, such as the browser revealing a focused bay. Otherwise the
   * hall would show one work while the page names another. A timer, because browsers may not send scrollend.
   */
  const watch = () => {
    clearTimeout(stall.current)
    if (target.current === undefined) return
    stall.current = setTimeout(() => {
      const [here, heading] = [position.current, target.current]
      if (heading === undefined || !scroller.current) return
      if (Math.abs(here - heading) < 0.01) release()
      else travelTo(heading)
    }, STALL_MS)
  }

  /** Turns one bay left or right, for as long as the visitor likes. */
  const step = (direction: 1 | -1) => travelTo(Math.round(target.current ?? position.current) + direction)

  /** Turns to a bay by the shorter way round, from wherever the ring is now. */
  const jumpTo = (index: number) => travelTo(index + count * Math.round((position.current - index) / count))

  /** Finishes any turn at once. */
  const stop = () => {
    const at = Math.round(target.current ?? position.current)
    target.current = undefined
    position.current = at
    rest.current = at
    scroller.current!.scrollTo({ top: offsetOf(at), behavior: 'instant' })
    render()
  }

  const release = () => {
    target.current = undefined
  }

  /** After the bays' elements are swapped for others, gives focus back to the current one. */
  const restoreFocus = useCallback(() => {
    if (holdsFocus.current && document.activeElement === document.body) {
      targets.current[wrap(Math.round(target.current ?? position.current), count)]?.focus({ preventScroll: true })
    }
  }, [count])

  const scrollerProps = {
    ref: scroller,
    onScroll: () => {
      if (!count) return
      // A new window size moves every bay on the track. The browser may report that as a scroll before the observer runs.
      if (stepSize() !== size.current) return hold()
      position.current = scroller.current!.scrollTop / stepSize() - HALF * count
      if (Math.abs(position.current - rest.current) > 0.01) onTravel?.()
      if (target.current !== undefined && Math.abs(position.current - target.current) < 0.01) release()
      watch()
      render()
    },
    /** Free scrolling scrubs the ring. When it stops between bays, finish the turn in that direction. */
    onScrollEnd: () => {
      const here = position.current
      const nearest = Math.round(here)
      if (Math.abs(here - nearest) < 0.01) {
        rest.current = nearest
        if (target.current === undefined) recenter()
        return
      }
      if (target.current !== undefined || paused) return
      const change = here - rest.current
      travelTo(Math.abs(change) < 0.15 ? nearest : change > 0 ? Math.ceil(here) : Math.floor(here))
    },
    onWheel: release,
    onTouchMove: release,
    onPointerDown: (event: PointerEvent) => {
      swipeStart.current = event.pointerType === 'mouse' ? undefined : event.clientX
    },
    onPointerUp: (event: PointerEvent) => {
      const start = swipeStart.current
      swipeStart.current = undefined
      if (start === undefined) return
      const change = event.clientX - start
      if (Math.abs(change) > SWIPE_PX) step(change < 0 ? 1 : -1)
    },
    onPointerCancel: () => {
      swipeStart.current = undefined
    },
    onFocus: (event: { target: EventTarget }) => {
      holdsFocus.current = targets.current.includes(event.target as HTMLElement)
    },
    onBlur: (event: { relatedTarget: EventTarget | null }) => {
      if (event.relatedTarget) holdsFocus.current = false
    },
  }

  return { active, targets, shown, moved, scroller, scrollerProps, step, jumpTo, stop, release, restoreFocus }
}

export type RingScroll = ReturnType<typeof useRingScroll>
