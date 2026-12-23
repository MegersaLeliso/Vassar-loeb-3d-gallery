import { useCallback, useEffect, useState } from 'react'
import type { RoomId } from '../data/manifest.ts'

/**
 * open: the old view is still mounted. Its door swings open and the camera walks to the threshold.
 * cover: the light through the doorway fills the view.
 * reveal: the new view is mounted underneath and the light fades off it.
 */
export interface Handoff {
  phase: 'open' | 'cover' | 'reveal'
  /** The room being entered, or undefined for the Rotunda. */
  to?: RoomId
}

/** open ends when the view reports the threshold. This is the longest it may take, if the view never does. */
const TIMING = { open: 4500, cover: 260, reveal: 380 }

interface View {
  /** Undefined in the Rotunda. */
  room?: RoomId
  /** The room left most recently. */
  from?: RoomId
  /** The room was entered from the Rotunda and not from the room before it. */
  fromLobby: boolean
}

const move = (view: View, to?: RoomId): View => ({ room: to, from: view.room ?? view.from, fromLobby: view.room === undefined })

/** Owns which view is mounted. One timer runs per phase, and it is cleared on any change or unmount. */
export function useRoomHandoff(reducedMotion: boolean) {
  const [view, setView] = useState<View>({ fromLobby: true })
  const [handoff, setHandoff] = useState<Handoff>()

  useEffect(() => {
    if (!handoff) return
    const { phase, to } = handoff
    const next = () => {
      if (phase === 'open') setHandoff({ phase: 'cover', to })
      else if (phase === 'cover') {
        setView((current) => move(current, to))
        setHandoff({ phase: 'reveal' })
      } else setHandoff(undefined)
    }
    const timer = setTimeout(next, reducedMotion ? 0 : TIMING[phase])
    return () => clearTimeout(timer)
  }, [handoff, reducedMotion])

  const leaving = handoff !== undefined && handoff.phase !== 'reveal'

  /** Ignored while a door is already open, so rapid clicks cannot change the destination. */
  const go = useCallback(
    (to?: RoomId) => {
      if (leaving) return
      // Reduced motion cuts straight to the other view.
      if (reducedMotion) setView((current) => move(current, to))
      else setHandoff({ phase: 'open', to })
    },
    [leaving, reducedMotion],
  )

  const onThreshold = useCallback(
    () => setHandoff((current) => (current?.phase === 'open' ? { phase: 'cover', to: current.to } : current)),
    [],
  )

  return { ...view, handoff, leaving, timing: TIMING, go, onThreshold }
}
