import { useEffect } from 'react'

/** Long enough for the CSS door to swing. Matches --swing in styles.css. */
const SWING_MS = 420

/** Without a drawn 3D hall there is no camera to reach the threshold, so the CSS door's swing stands in for it. */
export function useDoorFallback(leaving: boolean, ready: boolean, onThreshold: () => void) {
  useEffect(() => {
    if (!leaving || ready) return
    const timer = setTimeout(onThreshold, SWING_MS)
    return () => clearTimeout(timer)
  }, [leaving, ready, onThreshold])
}
