import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { MeshBasicMaterial, MeshStandardMaterial, type Group } from 'three'
import { coverPlane } from './coverPlane.ts'
import { useOwned, type LoadedTexture } from './disposal.ts'
import { DoorPlaque } from './DoorPlaque.tsx'
import { boxGeometry, CASING, COLORS, FRIEZE, type PlaqueSize } from './hall.ts'
import { atRest, frameTime, settle, stepSpring } from './spring.ts'

/** How far the leaf swings, toward the visitor. Just under a right angle, so its glass still catches the eye. */
const OPEN = (87 * Math.PI) / 180
const SWING = 0.42
const LEAF = 0.05
const STILE = 0.075
const HANDLE_Y = 1.05

interface Props {
  width: number
  height: number
  /** What is seen through the glass, `depth` behind the leaf. */
  texture: LoadedTexture
  depth: number
  /** Size of the picture there. */
  beyond: { width: number; height: number }
  open: boolean
  /** The visitor has just come through it, so it starts open and closes behind them. */
  closing?: boolean
  reducedMotion: boolean
  /** Written on a plaque over the casing. */
  sign?: { name: string; size: PlaqueSize }
  /** Pointed at, focused or being left by. */
  lit?: boolean
}

/**
 * A glazed door in its frame, standing on the floor at the origin and facing +z. The leaf hangs from a group
 * placed on its left edge, so it turns on its hinges and not about its middle.
 */
export function HingedDoor(props: Props) {
  const { width, height, texture, depth, beyond, open, closing = false, reducedMotion, sign, lit = false } = props
  const hinge = useRef<Group>(null)
  const swing = useRef(atRest(closing && !reducedMotion ? OPEN : 0))
  const invalidate = useThree((state) => state.invalidate)
  useEffect(() => invalidate(), [invalidate, open, reducedMotion])

  useFrame((_, delta) => {
    const goal = open ? OPEN : 0
    if (reducedMotion) settle(swing.current, goal)
    else if (stepSpring(swing.current, goal, frameTime(delta), SWING, 0.001)) invalidate()
    hinge.current!.rotation.y = -swing.current.value
  })

  const kit = useOwned(
    (own) => ({
      stile: own(boxGeometry(STILE, height, LEAF)),
      rail: own(boxGeometry(width - STILE * 2, STILE, LEAF)),
      kick: own(boxGeometry(width - STILE * 2, STILE * 3, LEAF)),
      pane: own(boxGeometry(width - STILE * 2, height - STILE * 4, 0.012)),
      casingSide: own(boxGeometry(CASING, height + CASING, LEAF * 2.4)),
      casingTop: own(boxGeometry(width + CASING * 2, CASING, LEAF * 2.4)),
      frieze: own(boxGeometry(width + CASING * 2, FRIEZE, LEAF * 2)),
      threshold: own(boxGeometry(width, 0.02, LEAF * 4)),
      grip: own(boxGeometry(0.03, 0.5, 0.03)),
      post: own(boxGeometry(0.025, 0.025, 0.07)),
      ink: own(new MeshStandardMaterial({ color: COLORS.ink, roughness: 0.55 })),
      trim: own(new MeshStandardMaterial({ color: '#fff', roughness: 0.8 })),
      brass: own(new MeshStandardMaterial({ color: COLORS.brass, roughness: 0.4 })),
      glass: own(new MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.1, depthWrite: false })),
    }),
    [width, height],
  )

  return (
    <>
      <DoorView {...beyond} texture={texture} depth={depth} />
      {[-1, 1].map((side) => (
        <mesh key={side} geometry={kit.casingSide} material={kit.trim} position={[(side * (width + CASING)) / 2, (height + CASING) / 2, 0]} />
      ))}
      <mesh geometry={kit.casingTop} material={kit.trim} position-y={height + CASING / 2} />
      {sign && (
        <group position-y={height + CASING}>
          <mesh geometry={kit.frieze} material={kit.trim} position-y={FRIEZE / 2} />
          <group position-y={FRIEZE}>
            <DoorPlaque {...sign} lit={lit} />
          </group>
        </group>
      )}
      <mesh geometry={kit.threshold} material={kit.ink} position-y={0.01} />
      <group ref={hinge} position-x={-width / 2}>
        <group position-x={width / 2}>
          {[-1, 1].map((side) => (
            <mesh key={side} geometry={kit.stile} material={kit.ink} position={[(side * (width - STILE)) / 2, height / 2, 0]} />
          ))}
          <mesh geometry={kit.rail} material={kit.ink} position-y={height - STILE / 2} />
          <mesh geometry={kit.kick} material={kit.ink} position-y={STILE * 1.5} />
          <mesh geometry={kit.pane} material={kit.glass} position-y={height / 2 + STILE} />
          {[-1, 1].map((face) => (
            <group key={face} position={[width / 2 - STILE / 2, HANDLE_Y, 0]}>
              <mesh geometry={kit.grip} material={kit.brass} position-z={face * 0.085} />
              {[-0.18, 0.18].map((y) => (
                <mesh key={y} geometry={kit.post} material={kit.brass} position={[0, y, face * 0.05]} />
              ))}
            </group>
          ))}
        </group>
      </group>
    </>
  )
}

/** The place beyond the door. Its own component, so a late texture changes only this. */
function DoorView({ width, height, texture, depth }: Props['beyond'] & Pick<Props, 'texture' | 'depth'>) {
  const kit = useOwned(
    (own) => ({
      plane: own(coverPlane(width, height, texture)),
      image: own(new MeshBasicMaterial(texture ? { map: texture } : { color: COLORS.floor })),
    }),
    [width, height, texture],
  )
  return <mesh geometry={kit.plane} material={kit.image} position={[0, height / 2, -depth]} />
}
