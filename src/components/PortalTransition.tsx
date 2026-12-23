import type { CSSProperties } from 'react'
import type { Handoff } from '../hooks/useRoomHandoff.ts'

interface Props {
  handoff: Handoff
  timing: Record<Handoff['phase'], number>
}

/** The light from the next room. It also catches clicks while a door is open. useRoomHandoff ends each phase. */
export function PortalTransition({ handoff, timing }: Props) {
  const style = { '--cover': `${timing.cover}ms`, '--reveal': `${timing.reveal}ms` } as CSSProperties
  return <div className="portal" data-phase={handoff.phase} style={style} aria-hidden="true" />
}
