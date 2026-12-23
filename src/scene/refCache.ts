export interface Lease<T> {
  value: Promise<T>
  /** Gives up this use. Safe to call twice. */
  release: () => void
}

/**
 * Shares one loaded value between everything that asks for the same key, and frees it only when the last
 * user lets go. Two works that show the same file, such as a repeat and its original, hold one value.
 */
export function createRefCache<T>(load: (key: string) => Promise<T>, free: (value: T) => void) {
  const entries = new Map<string, { value: Promise<T>; uses: number }>()

  const acquire = (key: string): Lease<T> => {
    let entry = entries.get(key)
    if (!entry) {
      entry = { value: load(key), uses: 0 }
      entries.set(key, entry)
    }
    const held = entry
    held.uses++
    let released = false
    const drop = () => {
      if (entries.get(key) === held) entries.delete(key)
    }
    // A failed load is forgotten, so the next request tries again.
    held.value.catch(drop)
    return {
      value: held.value,
      release: () => {
        if (released) return
        released = true
        if (--held.uses > 0) return
        drop()
        held.value.then(free, () => {})
      },
    }
  }

  return { acquire, size: () => entries.size }
}
