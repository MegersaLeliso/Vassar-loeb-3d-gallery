import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useMemo, useRef } from 'react'
import { DoubleSide, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, RingGeometry, type Group, type Texture } from 'three'
import { getAssetUrl, LOBBY_MANIFEST } from '../data/manifest.ts'
import { coverPlane } from './coverPlane.ts'
import { ringDistance, useOwned, useProgressiveTextures, type LoadedTexture } from './disposal.ts'
import { centerLens, COLORS, DOORWAY, HALL, LOBBY_VIEW, WELCOME } from './hall.ts'
import { HallCanvas, ReadySignal, type SceneLink } from './HallCanvas.tsx'
import { HingedDoor } from './HingedDoor.tsx'
import { WhiteBoxHall } from './WhiteBoxHall.tsx'

const DOORS = LOBBY_MANIFEST.doors
const URLS = [LOBBY_MANIFEST.hero, ...DOORS.map((door) => door.image)].map(getAssetUrl)

const BACK = HALL.radius + HALL.recess
/** The leaf nearly fills the doorway, so its casing covers the cut edge of the curved wall. */
const LEAF = { width: 2 * HALL.radius * Math.sin(DOORWAY.arc / 2) - 0.1, height: DOORWAY.height - 0.04 }
const LEAF_DISTANCE = HALL.radius * Math.cos(DOORWAY.arc / 2) - 0.02
/** The picture reaches the walls of the passage behind the door, so no gap shows round it. */
const BEYOND = { width: 2 * BACK * Math.sin(DOORWAY.arc / 2), height: DOORWAY.height }
const DOOR = { ...LEAF, centerY: LEAF.height / 2, distance: LEAF_DISTANCE }
const RECTS = DOORS.map(() => DOOR)

const VISTA_DISTANCE = HALL.radius * 1.9

/** The pavilion outside the glass. It turns with the visitor, so there is always a view out. */
function Vista({ texture }: { texture: Texture }) {
  const group = useRef<Group>(null)
  const size = useThree((state) => state.size)
  const kit = useOwned(
    (own) => {
      // Large enough for the wide opening view.
      const distance = VISTA_DISTANCE + WELCOME.from
      const aspect = size.width / size.height
      const height = 2 * centerLens(LOBBY_VIEW, aspect, WELCOME) * distance
      return {
        plane: own(coverPlane(height * aspect, height, texture)),
        image: own(new MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.48 })),
      }
    },
    [texture, size.width, size.height],
  )
  // The camera has already moved in this frame: its rig is mounted first.
  useFrame(({ camera }) => {
    group.current!.rotation.y = camera.rotation.y
  })
  return (
    <group ref={group}>
      <mesh geometry={kit.plane} material={kit.image} position={[0, HALL.eye, -VISTA_DISTANCE]} renderOrder={-1} />
    </group>
  )
}

interface DoorState {
  /** The door the visitor is leaving by. */
  leaving?: number
  /** The door they have just come in through, which closes behind them. */
  closing?: number
  /** On screen. The door behind the visitor waits for this before it closes. */
  shown: boolean
  reducedMotion: boolean
}

function Doors({ textures, leaving, closing, shown, reducedMotion }: DoorState & { textures: readonly LoadedTexture[] }) {
  const kit = useOwned(
    (own) => ({
      jamb: own(new PlaneGeometry(HALL.recess, DOORWAY.height)),
      soffit: own(
        new RingGeometry(HALL.radius, BACK, 24, 1, Math.PI / 2 - DOORWAY.arc / 2, DOORWAY.arc),
      ),
      plaster: own(new MeshStandardMaterial({ color: COLORS.plaster, roughness: 0.95, side: DoubleSide })),
    }),
    [],
  )
  return (
    <WhiteBoxHall count={DOORS.length} arc={LOBBY_VIEW.arc} doorways>
      {(index) => (
        <>
          <group position-z={-LEAF_DISTANCE}>
            <HingedDoor
              {...LEAF}
              beyond={BEYOND}
              texture={textures[index]}
              depth={BACK * Math.cos(DOORWAY.arc / 2) - LEAF_DISTANCE}
              open={index === leaving || (index === closing && !shown)}
              closing={index === closing}
              reducedMotion={reducedMotion}
            />
          </group>
          <mesh geometry={kit.soffit} material={kit.plaster} position-y={DOORWAY.height} rotation-x={-Math.PI / 2} />
          {[-DOORWAY.arc / 2, DOORWAY.arc / 2].map((angle) => (
            <group key={angle} rotation-y={angle}>
              <mesh
                geometry={kit.jamb}
                material={kit.plaster}
                position={[0, DOORWAY.height / 2, -(HALL.radius + HALL.recess / 2)]}
                rotation-y={Math.PI / 2}
              />
            </group>
          ))}
        </>
      )}
    </WhiteBoxHall>
  )
}

function LobbyContents({ position, onReady, ...doorState }: Pick<SceneLink, 'position' | 'onReady'> & DoorState) {
  // The view out comes right after the door in front, before the doors to either side.
  const distance = useCallback(
    (index: number) => (index === 0 ? 0.6 : ringDistance(index - 1, position.current, DOORS.length)),
    [position],
  )
  const [vista, ...doors] = useProgressiveTextures(URLS, distance)
  const settled = vista !== undefined && doors.some((texture) => texture !== undefined)
  return (
    <>
      {vista && <Vista texture={vista} />}
      <Doors {...doorState} textures={doors} />
      {settled && <ReadySignal onReady={onReady} />}
    </>
  )
}

interface Props extends SceneLink, Omit<DoorState, 'reducedMotion' | 'shown'> {
  hold?: number
  wide: boolean
  onThreshold: () => void
}

export function LobbyScene({ leaving, closing, ...link }: Props) {
  const aim = useMemo(() => (leaving === undefined ? undefined : { at: leaving, leaving: true }), [leaving])
  return (
    <HallCanvas {...link} view={LOBBY_VIEW} rects={RECTS} aim={aim}>
      <LobbyContents
        position={link.position}
        onReady={link.onReady}
        reducedMotion={link.reducedMotion}
        leaving={leaving}
        closing={closing}
        shown={link.overlay}
      />
    </HallCanvas>
  )
}
