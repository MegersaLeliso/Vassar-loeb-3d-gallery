import type { CSSProperties } from 'react'
import { getPlaque, type WorkLabel } from '../data/describeWork.ts'
import { getWorkImageUrl, type RoomId } from '../data/manifest.ts'
import type { DoorVariant, RoomDoor } from '../data/doors.ts'
import type { RoomItem } from '../data/roomSchema.ts'
import { useNearby } from '../hooks/useNearby.ts'
import type { RingScroll } from '../hooks/useRingScroll.ts'

/** Each bay curves through ARC degrees. The rest of its share of the circle is the recess beside it. */
const ARC = 60
const FACETS = 6
const FACET_DEG = ARC / FACETS
const LAMPS = [-18, 0, 18]

const vars = (values: Record<`--${string}`, string | number>) => values as CSSProperties

interface Props {
  /** The WebGL hall is about to be drawn, so this one keeps out of sight. */
  waiting: boolean
  roomId: RoomId
  items: readonly RoomItem[]
  describe: (item: RoomItem) => WorkLabel
  selected: number
  works: RingScroll['targets']
  onOpen: (index: number) => void
  doors: readonly RoomDoor[]
  leaving?: DoorVariant
  doorLabel: (door: RoomDoor) => string
  onDoor: (door: RoomDoor) => void
}

/** The room in CSS. Shown until the WebGL hall is drawn, and whenever WebGL is missing or lost. */
export function RoomHallCss(props: Props) {
  const { waiting, roomId, items, describe, selected, works, onOpen, doors, leaving, doorLabel, onDoor } = props
  const step = 360 / items.length
  const isNearby = useNearby(items.length, selected)
  return (
    <div className="scene" data-waiting={waiting || undefined}>
      <div className="camera">
        <div className="plane ceiling" />
        <div className="plane floor" />
        <div className="rail" />
        <div className="ring">
          {items.map((item, index) => {
            const work = describe(item)
            const plaque = getPlaque(work, item.order)
            const current = index === selected
            return (
              <div
                key={item.id}
                className="bay"
                style={vars({ '--bay': `${-index * step}deg` })}
              >
                {Array.from({ length: FACETS }, (_, facet) => (
                  <div
                    key={facet}
                    className="wall"
                    style={vars({
                      '--a': `${-(facet - (FACETS - 1) / 2) * FACET_DEG}deg`,
                      '--slice': `${(facet / (FACETS - 1)) * 100}%`,
                    })}
                  />
                ))}
                <div className="recess" style={vars({ '--a': `${-step / 2}deg` })} />
                <div className="jamb" style={vars({ '--a': `${-ARC / 2}deg` })} />
                <div className="jamb" style={vars({ '--a': `${-(step - ARC / 2)}deg` })} />
                {LAMPS.map((angle) => (
                  <div key={angle} className="lamp" style={vars({ '--a': `${-angle}deg` })} />
                ))}
                <div className="hanging">
                  <button
                    ref={(el) => {
                      works.current[index] = el
                    }}
                    type="button"
                    className="work"
                    tabIndex={current ? 0 : -1}
                    aria-current={current ? 'true' : undefined}
                    aria-label={`Open details for ${work.title}`}
                    style={vars({ '--ratio': item.width / item.height, '--natural': `${item.width}px` })}
                    onClick={() => onOpen(index)}
                  >
                    <img src={isNearby(index) ? getWorkImageUrl(roomId, item) : undefined} alt="" draggable={false} />
                  </button>
                  <p className="wall-label" data-awaiting-record={work.awaitingRecord || undefined} onClick={() => onOpen(index)}>
                    <span>{plaque.title}</span>
                    <span>{plaque.details}</span>
                  </p>
                </div>
              </div>
            )
          })}
          {doors.map((door, index) => (
            <button
              key={door.variant}
              type="button"
              className="room-door"
              aria-label={doorLabel(door)}
              style={vars({ '--a': `${(index === 0 ? step : -step) / 2}deg` })}
              onClick={() => onDoor(door)}
            >
              <img src={door.image} alt="" draggable={false} />
              <span className="door-leaf" data-open={leaving === door.variant || undefined} />
              <span className="door-sign pixel">{door.sign}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
