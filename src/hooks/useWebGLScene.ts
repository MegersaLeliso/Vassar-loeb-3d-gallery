import { useCallback, useEffect, useRef, useState } from 'react'

const load = () => import('../scene/index.ts')
type SceneModule = Awaited<ReturnType<typeof load>>

/** After a lost context, waits this long before trying a new one, and twice as long the next time. */
const RETRY_MS = 1000
const MAX_RETRIES = 2
/** How long a view shows plain wall while the WebGL hall loads. After that the CSS hall fills in. */
const WAIT_MS = 1500

let loaded: SceneModule | undefined
let supported: boolean | undefined

function supportsWebGL(): boolean {
  if (supported === undefined) {
    const context = document.createElement('canvas').getContext('webgl2')
    supported = context !== null
    context?.getExtension('WEBGL_lose_context')?.loseContext()
  }
  return supported
}

/**
 * The Three.js scenes, once there is a use for them. `scene` stays undefined without WebGL. If the context
 * is lost the CSS hall takes over at once, and a new WebGL hall replaces it when one can be drawn again.
 */
export function useWebGLScene() {
  const [scene, setScene] = useState(() => loaded)
  /** The scene has been drawn and may replace the CSS hall. */
  const [drawn, setDrawn] = useState(false)
  /** False once a scene has been lost, so its replacement does not replay the way in. */
  const [fresh, setFresh] = useState(true)
  /** The two halls are framed differently, so the CSS one is not flashed up just before the WebGL one. */
  const [waiting, setWaiting] = useState(supportsWebGL)
  const retries = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useEffect(() => {
    if (loaded || !supportsWebGL()) return
    let live = true
    load().then(
      (module) => {
        loaded = module
        if (live) setScene(module)
      },
      (reason: unknown) => {
        console.error('The 3D view could not be loaded.', reason)
        if (live) setWaiting(false)
      },
    )
    return () => {
      live = false
    }
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    const wait = setTimeout(() => setWaiting(false), WAIT_MS)
    return () => clearTimeout(wait)
  }, [])

  const onReady = useCallback(() => setDrawn(true), [])

  /** Leaves this view on the CSS hall. For errors a new canvas would only repeat. */
  const onFail = useCallback(() => {
    setScene(undefined)
    setDrawn(false)
    setFresh(false)
    setWaiting(false)
  }, [])

  const onLost = useCallback(() => {
    onFail()
    if (retries.current >= MAX_RETRIES) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setScene(loaded), RETRY_MS * 2 ** retries.current)
    retries.current++
  }, [onFail])

  return { scene, ready: drawn && scene !== undefined, waiting, fresh, onReady, onLost, onFail }
}
