import { useCallback, useEffect, useState } from 'react'
import type { RoomId } from '../data/manifest.ts'
import { createPassage, type Passage } from '../scene/passage.ts'
import { getPlace, onTravel, visitRoom } from './place.ts'

export interface View {
  /** Changes whenever the view must start afresh, even in the same room. */
  key: number
  /** The visit it shows, in place.ts. */
  visit: number
  /** Undefined in the Rotunda. */
  room?: RoomId
  /** Id of the work to open on. */
  work?: string
  /** The room left most recently. */
  from?: RoomId
  /** The walk that leads here. Undefined on the first view, after Back or Forward, and with reduced motion. */
  passage?: Passage
}

/**
 * through: both views are mounted, the next one underneath. The scenes run the walk between them.
 * fade: they could not, or Back or Forward was used, so the old view fades off the new one.
 */
export interface Handoff {
  phase: 'through' | 'fade'
  next: View
}

/** Matches .view[data-role='leaving'][data-fade] in styles.css. */
const FADE_MS = 450
/** The longest a walk may take before the fade steps in. */
const LIMIT_MS = 9000

let keys = 0

/** Owns which views are mounted. One timer runs per phase, and it is cleared on any change or unmount. */
export function useRoomHandoff(reducedMotion: boolean) {
  const [view, setView] = useState<View>(() => ({ key: keys++, ...getPlace() }))
  const [handoff, setHandoff] = useState<Handoff>()

  /** The next view is all there is to see. */
  const onThreshold = useCallback(() => {
    if (!handoff) return
    setView(handoff.next)
    setHandoff(undefined)
  }, [handoff])

  /** There is no walk to wait for. */
  const onStall = useCallback(() => {
    if (!handoff || handoff.phase === 'fade') return
    if (handoff.next.passage) handoff.next.passage.phase = 'fade'
    setHandoff({ ...handoff, phase: 'fade' })
  }, [handoff])

  useEffect(() => {
    if (!handoff) return
    const fading = handoff.phase === 'fade'
    const timer = setTimeout(fading || reducedMotion ? onThreshold : onStall, reducedMotion ? 0 : fading ? FADE_MS : LIMIT_MS)
    return () => clearTimeout(timer)
  }, [handoff, reducedMotion, onThreshold, onStall])

  /** Ignored while a door is already open, so rapid clicks cannot change the destination. */
  const go = useCallback(
    (to?: RoomId) => {
      if (handoff) return
      const next = { key: keys++, visit: visitRoom(to).visit, room: to, from: view.room ?? view.from }
      // Reduced motion cuts straight to the other view.
      if (reducedMotion) setView(next)
      else {
        setHandoff({ phase: 'through', next: { ...next, passage: createPassage() } })
      }
    },
    [view, handoff, reducedMotion],
  )

  // Back and Forward do not wait for doors. During a walk they cut, since the view being left cannot take it back.
  useEffect(
    () =>
      onTravel(({ visit, room, work }) => {
        const from = handoff?.next.room ?? view.room ?? view.from
        const next = { key: keys++, visit, room, work, from }
        if (reducedMotion || handoff) {
          setView(next)
          setHandoff(undefined)
        } else setHandoff({ phase: 'fade', next })
      }),
    [view, handoff, reducedMotion],
  )

  return { view, handoff, go, onThreshold, onStall }
}
