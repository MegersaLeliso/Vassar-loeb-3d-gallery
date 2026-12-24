import { useEffect } from 'react'

/** The CSS door's swing and the pause after it, as in passage.ts. Matches --swing in styles.css. */
const SWING_MS = 900

/** Without a drawn 3D hall there is no camera to walk with, so the CSS door swings and the views then cross-fade. */
export function useDoorFallback(leaving: boolean, ready: boolean, onStall: () => void) {
  useEffect(() => {
    if (!leaving || ready) return
    const timer = setTimeout(onStall, SWING_MS)
    return () => clearTimeout(timer)
  }, [leaving, ready, onStall])
}
