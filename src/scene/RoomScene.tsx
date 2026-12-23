import { useCallback, useMemo, type RefObject } from 'react'
import { BackSide, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry } from 'three'
import { getWorkImageUrl, type RoomId } from '../data/manifest.ts'
import type { DoorVariant, RoomDoor } from '../data/doors.ts'
import type { RoomItem } from '../data/roomSchema.ts'
import { ringDistance, useOwned, useProgressiveTextures, type LoadedTexture } from './disposal.ts'
import { getFrame, type Frame } from './frame.ts'
import { arcGeometry, boxGeometry, CASING, COLORS, FRIEZE, HALL, plaqueSize, ROOM_DOOR, ROOM_VIEW, softShadowTexture, type PlaqueSize } from './hall.ts'
import { HallCanvas, ReadySignal, type Aim, type Focus, type SceneLink } from './HallCanvas.tsx'
import { HingedDoor } from './HingedDoor.tsx'
import { WhiteBoxHall } from './WhiteBoxHall.tsx'

const SHADOW_MARGIN = 0.16
const FRAME_DEPTH = 0.06

/** Reaches behind the casing, so no gap shows round it. */
const BEYOND = { width: ROOM_DOOR.width + 0.06, height: ROOM_DOOR.height + 0.03 }

/** The recess left of the first bay, then the one right of it. */
const DOOR_PLACES = [-0.5, 0.5]

interface Props extends SceneLink {
  roomId: RoomId
  items: readonly RoomItem[]
  selected: number
  label: RefObject<HTMLElement | null>
  labelled: number
  onFacing: (index: number) => void
  /** A click anywhere in a bay: the wall, the frame or the work. */
  onSelect: (index: number) => void
  /** Set while the drawer is open: how much of the stage it covers, in pixels. */
  inset?: { right: number; bottom: number }
  doors: readonly RoomDoor[]
  doorTargets: RefObject<(HTMLElement | null)[]>
  /** A door the camera turns to: one with keyboard focus, or the one being left by. */
  facing?: DoorVariant
  leaving?: DoorVariant
  /** The door whose plaque is highlighted. */
  lit?: DoorVariant
  /** The size of the stage in pixels. */
  stage: { width: number; height: number }
  /** The visitor came from the Rotunda, so its door closes behind them. */
  fromLobby: boolean
  hold?: number
  onThreshold: () => void
}

interface RoomDoorsProps extends Pick<Props, 'doors' | 'leaving' | 'lit' | 'fromLobby' | 'reducedMotion'> {
  plaque: PlaqueSize
  /** On screen. The door behind the visitor waits for this before it closes. */
  shown: boolean
  /** Bays in the room. */
  count: number
  textures: readonly LoadedTexture[]
}

/** Home and the next room, one in each recess beside the first work. */
function RoomDoors({ count, doors, leaving, lit, plaque, fromLobby, shown, reducedMotion, textures }: RoomDoorsProps) {
  return doors.map(({ variant, sign }, index) => (
    <group key={variant} rotation-y={(-DOOR_PLACES[index]! * Math.PI * 2) / count}>
      <group position-z={-ROOM_DOOR.distance}>
        <HingedDoor
          width={ROOM_DOOR.width}
          height={ROOM_DOOR.height}
          depth={ROOM_DOOR.depth}
          beyond={BEYOND}
          texture={textures[index]}
          open={leaving === variant || (fromLobby && variant === 'home' && !shown)}
          closing={fromLobby && variant === 'home'}
          sign={{ name: sign, size: plaque }}
          lit={lit === variant}
          reducedMotion={reducedMotion}
        />
      </group>
    </group>
  ))
}

interface WorksProps {
  frames: readonly Frame[]
  textures: readonly LoadedTexture[]
  onSelect: (index: number) => void
}

/** Its own component, so a texture that arrives late replaces one material and nothing else. */
function Picture({ geometry, texture }: { geometry: PlaneGeometry; texture: LoadedTexture }) {
  const material = useOwned(
    (own) => own(new MeshBasicMaterial(texture ? { map: texture } : { color: COLORS.floor })),
    [texture],
  )
  return <mesh geometry={geometry} material={material} position-z={FRAME_DEPTH / 2 + 0.006} />
}

function Works({ frames, textures, onSelect }: WorksProps) {
  const kit = useOwned(
    (own) => {
      const shadow = own(softShadowTexture(SHADOW_MARGIN))
      return {
        wood: own(new MeshStandardMaterial({ color: COLORS.ink, roughness: 0.6 })),
        mat: own(new MeshBasicMaterial({ color: '#fff' })),
        shadow: own(
          new MeshBasicMaterial({ map: shadow, transparent: true, opacity: 0.42, side: BackSide, depthWrite: false }),
        ),
        works: frames.map((frame) => {
          const spread = 1 / (1 - SHADOW_MARGIN * 2)
          return {
            frame: own(boxGeometry(frame.outerWidth, frame.outerHeight, FRAME_DEPTH)),
            mat: own(new PlaneGeometry(frame.width, frame.height)),
            plane: own(new PlaneGeometry(frame.imageWidth, frame.imageHeight)),
            shadow: own(
              arcGeometry(
                HALL.radius - 0.015,
                frame.outerHeight * spread,
                2 * Math.asin(frame.outerWidth / 2 / HALL.radius) * spread,
              ),
            ),
          }
        }),
      }
    },
    [frames],
  )
  return (
    <WhiteBoxHall count={frames.length} arc={ROOM_VIEW.arc} onSelect={onSelect}>
      {(index) => {
        const { centerY, distance } = frames[index]!
        const work = kit.works[index]!
        return (
          <>
            <mesh geometry={work.shadow} material={kit.shadow} position-y={centerY - 0.09} />
            <group position={[0, centerY, -distance]}>
              <mesh geometry={work.frame} material={kit.wood} />
              <mesh geometry={work.mat} material={kit.mat} position-z={FRAME_DEPTH / 2 + 0.002} />
              <Picture geometry={work.plane} texture={textures[index]} />
            </group>
          </>
        )
      }}
    </WhiteBoxHall>
  )
}

interface ContentsProps extends Omit<WorksProps, 'textures'>, Omit<RoomDoorsProps, 'textures' | 'count'> {
  urls: string[]
  selected: number
  onReady: () => void
}

function RoomContents({ urls, selected, onReady, frames, onSelect, ...doorProps }: ContentsProps) {
  const count = frames.length
  const { doors } = doorProps
  const all = useMemo(() => [...urls, ...doors.map((door) => door.image)], [urls, doors])
  // The views through the doors come after the works in front and to either side.
  const distance = useCallback(
    (index: number) => (index < count ? ringDistance(index, selected, count) : 1.5),
    [selected, count],
  )
  const textures = useProgressiveTextures(all, distance)
  return (
    <>
      <Works frames={frames} onSelect={onSelect} textures={textures} />
      <RoomDoors {...doorProps} count={count} textures={textures.slice(count)} />
      {/* The work in front is enough to start. The others fill in as they load. */}
      {textures[selected] !== undefined && <ReadySignal onReady={onReady} />}
    </>
  )
}

export function RoomScene(props: Props) {
  const { roomId, items, selected, label, inset, doors, facing, leaving, lit, stage, fromLobby, onSelect, ...link } = props
  const plaque = plaqueSize(stage.width, stage.height)
  const frames = useMemo(() => items.map(getFrame), [items])
  const urls = useMemo(() => items.map((item) => getWorkImageUrl(roomId, item)), [items, roomId])
  const rects = useMemo(
    () =>
      frames.map(({ outerWidth, outerHeight, centerY, distance }) => ({
        width: outerWidth,
        height: outerHeight,
        centerY,
        distance: distance - FRAME_DEPTH / 2,
      })),
    [frames],
  )
  const right = inset?.right
  const bottom = inset?.bottom
  const focus = useMemo<Focus | undefined>(() => {
    if (right === undefined || bottom === undefined) return undefined
    return { target: rects[selected]!, density: frames[selected]!.density, insetRight: right, insetBottom: bottom }
  }, [right, bottom, rects, frames, selected])
  // From the floor to the top of the plaque, so a click on the name works too.
  const spots = useMemo(() => {
    const height = ROOM_DOOR.height + CASING + FRIEZE + plaque.height
    const rect = { width: plaque.width, height, centerY: height / 2, distance: ROOM_DOOR.distance }
    return DOOR_PLACES.map((at) => ({ at, rect }))
  }, [plaque])
  const toward = leaving ?? facing
  const aim = useMemo<Aim | undefined>(() => {
    const index = doors.findIndex((door) => door.variant === toward)
    return index < 0 ? undefined : { at: DOOR_PLACES[index]!, leaving: leaving !== undefined }
  }, [doors, toward, leaving])

  return (
    <HallCanvas
      {...link}
      clickable={link.overlay}
      view={ROOM_VIEW}
      rects={rects}
      focus={focus}
      label={label}
      selected={selected}
      doors={spots}
      aim={aim}
    >
      <RoomContents
        {...{ urls, selected, frames, onSelect, doors, leaving, lit, plaque, fromLobby }}
        shown={link.overlay}
        reducedMotion={link.reducedMotion}
        onReady={link.onReady}
      />
    </HallCanvas>
  )
}
