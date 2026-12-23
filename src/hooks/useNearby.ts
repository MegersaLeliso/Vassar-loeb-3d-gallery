import { useEffect, useState } from 'react'

/** Which bays have come near the visitor so far, for loading their images only when they are needed. */
export function useNearby(count: number, active: number): (index: number) => boolean {
  const around = [active, (active + 1) % count, (active + count - 1) % count]
  const [seen, setSeen] = useState<ReadonlySet<number>>(() => new Set(around))
  useEffect(() => {
    setSeen((current) => (around.every((i) => current.has(i)) ? current : new Set([...current, ...around])))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, count])
  return (index) => seen.has(index) || around.includes(index)
}
