import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { coast, nearestTurn, type Spring } from '../scene/spring.ts'

const SWIPE_PX = 40
/** A turn that has not moved for this long was cut short. */
const STALL_MS = 200
/**
 * Full turns in the scroll track. The visitor starts in the middle and is put back there at every rest, by whole
 * turns that cannot be seen, so neither end is ever reached.
 */
export const RING_TURNS = 21
/** The camera's slowest easing, as in HallCanvas.tsx. */
const EASE = 0.46
/** Bays the wheel may run ahead of the camera, so it stops soon after the hand does. */
const LEAD = 1.1
/** Pixels in one line of a wheel that counts in lines. */
const LINE_PX = 33
/** A sideways drag starts after this many pixels, and this share of the screen's width is one bay. */
const DRAG_PX = 8
const DRAG_BAY = 0.8
/** Bays per second above which a tap only stops the camera, and does not open what was passing under the finger. */
const PASSING = 0.25
/** Seconds of its speed that a drag carries on for, and the most bays that may be. */
const FLING = { time: 0.25, most: 0.8 }
/** Within this many bays of a stop, the next step leaves it and does not return to it. */
const AT_STOP = 0.15
const HALF = Math.floor(RING_TURNS / 2)

/** The remainder that is never negative, so the bay before the first is the last. */
const wrap = (value: number, count: number) => ((value % count) + count) % count

interface Options {
  /** Bays in the ring. 0 while they are still loading. */
  count: number
  /** The bay to open on, read when the bays arrive. */
  initial?: number
  reducedMotion: boolean
  /** Leaves the ring where it stops, because the view is about to unmount. */
  paused?: boolean
  /**
   * The ring stops wherever the visitor stops, and only `step` and `jumpTo` go to a bay. Any wheel or touch ends
   * those at once, from where the camera is. Without it, a scroll always finishes on a bay.
   */
  free?: boolean
  /** Called when the visitor first moves the ring, and on every move after. */
  onTravel?: () => void
}

/**
 * Scroll position drives the ring, which has no ends. Places are measured in bays and keep counting past the last
 * one or below zero. Only the angle, their remainder, is ever shown.
 */
export function useRingScroll({ count, initial = 0, reducedMotion, paused = false, free = false, onTravel }: Options) {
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
  const begun = useRef(false)
  /** Where the camera is, a little behind `shown`. Undefined without a 3D hall. */
  const seen = useRef<Spring>(undefined)
  /** Something other than the visitor's hand chose where the camera is going. */
  const guided = useRef(false)
  /** Called when a move, by hand or not, takes the camera from anything else it was asked to face. */
  const taken = useRef<() => void>(undefined)
  /** The scroll offset set last. The browser rounds it, so while it stands `position` is the exact one. */
  const placed = useRef(NaN)
  const swipeStart = useRef<number>(undefined)
  const caught = useRef(false)
  const drag = useRef<{ x: number; t: number; speed: number; on: boolean }>(undefined)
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

  const scrollToPlace = useCallback(
    (place: number) => {
      const el = scroller.current!
      el.scrollTo({ top: offsetOf(place), behavior: 'instant' })
      placed.current = el.scrollTop
    },
    [offsetOf],
  )

  /** Puts the scroll offset back where the ring is. */
  const hold = useCallback(() => {
    size.current = stepSize()
    position.current = target.current ?? position.current
    scrollToPlace(position.current)
    render()
  }, [render, scrollToPlace, stepSize])

  // Restore the position on mount, and hold it when the window changes size.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || !count) return
    if (!begun.current) {
      begun.current = true
      position.current = rest.current = initial
    }
    hold()
    const observer = new ResizeObserver(hold)
    observer.observe(el)
    return () => observer.disconnect()
  }, [count, hold, initial])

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
    scrollToPlace(position.current)
  }

  const travelTo = (to: number) => {
    const el = scroller.current
    if (!el || !count) return
    target.current = to
    guided.current = true
    taken.current?.()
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
  const step = (direction: 1 | -1) => {
    const from = target.current ?? shown.current
    // From between two bays, the next one along is the nearer of them.
    const next = direction > 0 ? Math.floor(from + AT_STOP) + 1 : Math.ceil(from - AT_STOP) - 1
    travelTo(free ? next : Math.round(from) + direction)
  }

  /** Turns to a bay by the shorter way round, from wherever the ring is now. */
  const jumpTo = (index: number) => travelTo(index + count * Math.round((position.current - index) / count))

  /** Finishes any turn at once. */
  const stop = () => {
    const at = Math.round(target.current ?? position.current)
    target.current = undefined
    position.current = at
    rest.current = at
    scrollToPlace(at)
    render()
  }

  const release = () => {
    target.current = undefined
  }

  const put = (place: number) => {
    position.current = place
    rest.current = place
    scrollToPlace(place)
    render()
    onTravel?.()
  }

  /** Gives the ring to the visitor's hand. The camera slows to a stop from where it is, and never turns back. */
  const yieldToHand = () => {
    clearTimeout(stall.current)
    release()
    guided.current = false
    taken.current?.()
    const camera = seen.current
    // Setting the offset also ends the browser's own smooth scroll.
    put(camera ? nearestTurn(camera.value + coast(camera.speed, EASE), position.current, count) : position.current)
  }

  /** Moves the ring by hand, in bays. */
  const moveBy = (change: number) => {
    if (guided.current) yieldToHand()
    let to = position.current + change
    if (seen.current) {
      const camera = nearestTurn(seen.current.value, position.current, count)
      // Never back from where it already is, which would turn the camera round.
      if (change > 0) to = Math.max(position.current, Math.min(to, camera + LEAD))
      else to = Math.min(position.current, Math.max(to, camera - LEAD))
    }
    put(to)
  }

  const handleWheel = (event: WheelEvent) => {
    // Pinches zoom the page, and sideways swipes go back in its history.
    if (paused || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return
    // The flat hall has no camera to smooth the notches of a wheel, so there the browser does.
    if (!moved.current) return release()
    event.preventDefault()
    const unit = event.deltaMode === 1 ? LINE_PX : event.deltaMode === 2 ? scroller.current!.clientHeight : 1
    moveBy((event.deltaY * unit) / stepSize())
  }
  const wheel = useRef(handleWheel)
  useEffect(() => {
    wheel.current = handleWheel
  })
  // Not React's onWheel, which cannot stop the browser from scrolling too.
  useEffect(() => {
    const el = scroller.current
    if (!el || !count || !free) return
    const listen = (event: WheelEvent) => wheel.current(event)
    el.addEventListener('wheel', listen, { passive: false })
    return () => el.removeEventListener('wheel', listen)
  }, [count, free])

  /** Touch and pen. Up and down is the browser's own scroll, and sideways is this. Any press takes hold of the ring. */
  const hand = {
    onPointerDown: (event: PointerEvent) => {
      if (paused || !count) return
      caught.current = event.pointerType !== 'mouse' && Math.abs(seen.current?.speed ?? 0) > PASSING
      if (guided.current || seen.current?.speed) yieldToHand()
      drag.current = event.pointerType === 'mouse' ? undefined : { x: event.clientX, t: event.timeStamp, speed: 0, on: false }
    },
    onPointerMove: (event: PointerEvent) => {
      const held = drag.current
      if (!held || paused) return
      const change = held.x - event.clientX
      if (!held.on && Math.abs(change) < DRAG_PX) return
      const bays = held.on ? change / (scroller.current!.clientWidth * DRAG_BAY) : 0
      const time = (event.timeStamp - held.t) / 1000
      if (held.on && time > 0) held.speed += (bays / time - held.speed) * 0.4
      Object.assign(held, { x: event.clientX, t: event.timeStamp, on: true })
      moveBy(bays)
    },
    onPointerUp: (event: PointerEvent) => {
      const held = drag.current
      drag.current = undefined
      // A finger that stopped before it let go throws nothing.
      if (!held?.on || paused || reducedMotion || !moved.current || event.timeStamp - held.t > 80) return
      moveBy(Math.max(-FLING.most, Math.min(FLING.most, held.speed * FLING.time)))
    },
    onPointerCancel: () => {
      drag.current = undefined
    },
    onClickCapture: (event: MouseEvent) => {
      // A key press also clicks, with no detail.
      if (caught.current && event.detail) event.stopPropagation()
      caught.current = false
    },
  }
  const swipe = {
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
      const top = scroller.current!.scrollTop
      if (Math.abs(top - placed.current) < 1) return watch()
      placed.current = NaN
      position.current = top / stepSize() - HALF * count
      if (Math.abs(position.current - rest.current) > 0.01) onTravel?.()
      if (target.current !== undefined && Math.abs(position.current - target.current) < 0.01) release()
      watch()
      render()
    },
    /** Scrolling scrubs the ring. Unless it is free, a stop between bays finishes the turn in that direction. */
    onScrollEnd: () => {
      if (free) {
        rest.current = position.current
        if (target.current === undefined) recenter()
        return
      }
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
    ...(free ? hand : swipe),
    onFocus: (event: { target: EventTarget }) => {
      holdsFocus.current = targets.current.includes(event.target as HTMLElement)
    },
    onBlur: (event: { relatedTarget: EventTarget | null }) => {
      if (event.relatedTarget) holdsFocus.current = false
    },
  }

  return { active, targets, shown, moved, seen, guided, taken, scroller, scrollerProps, step, jumpTo, stop, release, restoreFocus }
}

export type RingScroll = ReturnType<typeof useRingScroll>
