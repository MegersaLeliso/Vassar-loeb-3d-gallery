import type { CSSProperties } from 'react'
import { getAssetUrl, getRoomLabel, LOBBY_MANIFEST, type RoomId } from '../data/manifest.ts'
import type { RoomMeta } from '../data/roomSchema.ts'
import { useNearby } from '../hooks/useNearby.ts'
import type { RingScroll } from '../hooks/useRingScroll.ts'

const DOORS = LOBBY_MANIFEST.doors
const COUNT = DOORS.length
const STEP_DEG = 360 / COUNT

/** Each bay has a pier either side of its doorway and four lintel facets over it. The rest is glass. */
const FACETS = 6
const FACET_DEG = 8
const ARC = FACETS * FACET_DEG
const DOORWAY = ARC - 2 * FACET_DEG
const LAMPS = [-14, 0, 14]

const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties

interface Props {
  rooms: Partial<Record<RoomId, RoomMeta>>
  /** The WebGL hall is about to be drawn, so this one keeps out of sight. */
  waiting: boolean
  active: number
  /** The door that is opening. */
  leaving?: number
  doors: RingScroll['targets']
  onSelect: (index: number) => void
}

/** The lobby hall in CSS. Shown until the WebGL hall is drawn, and whenever WebGL is missing or lost. */
export function LobbyHallCss({ rooms, waiting, active, leaving, doors, onSelect }: Props) {
  const isNearby = useNearby(COUNT, active)
  return (
    <div className="scene" data-waiting={waiting || undefined}>
      <img className="vista" src={getAssetUrl(LOBBY_MANIFEST.hero)} alt="" />
      <div className="camera">
        <div className="plane ceiling" />
        <div className="plane floor" />
        <div className="rail" />
        <div className="ring" role="group" aria-label="Room doors">
          {DOORS.map((door, index) => {
            const label = getRoomLabel(door.roomId, rooms[door.roomId])
            const isActive = index === active
            return (
              <div key={door.roomId} className="bay" style={vars({ '--bay': `${-index * STEP_DEG}deg` })}>
                {Array.from({ length: FACETS }, (_, facet) => (
                  <div
                    key={facet}
                    className={facet === 0 || facet === FACETS - 1 ? 'wall' : 'wall lintel'}
                    style={vars({
                      '--a': `${-(facet - (FACETS - 1) / 2) * FACET_DEG}deg`,
                      '--slice': `${(facet / (FACETS - 1)) * 100}%`,
                    })}
                  />
                ))}
                <div className="recess" style={vars({ '--a': `${-STEP_DEG / 2}deg` })} />
                <div className="jamb" style={vars({ '--a': `${-ARC / 2}deg` })} />
                <div className="jamb" style={vars({ '--a': `${ARC / 2}deg` })} />
                <div className="jamb door-jamb" style={vars({ '--a': `${-DOORWAY / 2}deg` })} />
                <div className="jamb door-jamb" style={vars({ '--a': `${DOORWAY / 2}deg` })} />
                <div className="soffit" />
                {LAMPS.map((angle) => (
                  <div key={angle} className="lamp" style={vars({ '--a': `${-angle}deg` })} />
                ))}
                <button
                  ref={(el) => {
                    doors.current[index] = el
                  }}
                  type="button"
                  className="door"
                  tabIndex={isActive ? 0 : -1}
                  aria-current={isActive ? 'true' : undefined}
                  aria-label={isActive ? `Enter ${label}, room ${index + 1} of ${COUNT}` : `Turn to ${label}`}
                  onClick={() => onSelect(index)}
                >
                  <img src={isNearby(index) ? getAssetUrl(door.image) : undefined} alt="" draggable={false} />
                  <span className="door-leaf" data-open={leaving === index || undefined} />
                </button>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
