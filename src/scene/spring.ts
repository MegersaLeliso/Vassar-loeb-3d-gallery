export interface Spring {
  value: number
  speed: number
}

export const atRest = (value: number): Spring => ({ value, speed: 0 })

/**
 * One step of a critically damped spring: it eases in and out, never overshoots from rest, and can change its
 * mind halfway. `ease` is roughly the seconds it takes. Returns true while it is still moving.
 */
export function stepSpring(state: Spring, goal: number, dt: number, ease: number, near: number): boolean {
  const omega = 2 / ease
  const decay = Math.exp(-omega * dt)
  const change = state.value - goal
  const temp = (state.speed + omega * change) * dt
  state.speed = (state.speed - omega * temp) * decay
  state.value = goal + (change + temp) * decay
  if (Math.abs(state.value - goal) >= near || Math.abs(state.speed) >= near * 10) return true
  settle(state, goal)
  return false
}

/**
 * Eases a plain value toward a goal by the same share per second at any frame rate. Within `near` it lands on the
 * goal exactly, so it comes to rest instead of creeping.
 */
export function damp(value: number, goal: number, lambda: number, dt: number, near: number): number {
  const next = goal + (value - goal) * Math.exp(-lambda * dt)
  return Math.abs(next - goal) < near ? goal : next
}

export function settle(state: Spring, goal: number) {
  state.value = goal
  state.speed = 0
}

/** A spring that never moves faster than `top` per second, so a long turn is a steady sweep and not a whip. */
export function stepCapped(state: Spring, goal: number, dt: number, ease: number, near: number, top: number): boolean {
  const from = state.value
  const moving = stepSpring(state, goal, dt, ease, near)
  if (Math.abs(state.value - from) <= top * dt) return moving
  const way = Math.sign(state.value - from)
  state.value = from + way * top * dt
  state.speed = way * top
  return true
}

/** How far past `value` a spring this fast would stop by itself. A goal there slows it down without turning it back. */
export const coast = (speed: number, ease: number) => (speed * ease) / 2

/** The first frame after a rest reports the whole rest as its delta. */
export const frameTime = (delta: number) => Math.min(delta, 1 / 30)

/** The turn equal to `goal` that lies nearest to `from`, so the camera never goes the long way round. */
export const nearestTurn = (goal: number, from: number, count: number) => goal + count * Math.round((from - goal) / count)
