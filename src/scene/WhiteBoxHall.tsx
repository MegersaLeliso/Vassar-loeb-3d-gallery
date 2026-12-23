import type { ReactNode } from 'react'
import {
  BackSide,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  TorusGeometry,
} from 'three'
import { useOwned } from './disposal.ts'
import { arcGeometry, COLORS, DOORWAY, HALL } from './hall.ts'

const { radius: R, height: H, recess: DEPTH } = HALL
const RAIL_RADIUS = R * 0.72
const LAMP_ANGLES = [-0.27, 0, 0.27]
const LAMP_TILT = 0.5

interface Props {
  count: number
  arc: number
  /** Doorways cut into every bay, with glass between bays. Otherwise the bays are solid, with lit niches between. */
  doorways?: boolean
  /** Makes every bay clickable, wall and all. */
  onSelect?: (index: number) => void
  /** What hangs or stands in each bay, in that bay's own space. */
  children: (index: number) => ReactNode
}

/** The architecture the lobby and every room share: curved plaster walls, recesses, floor, skylight and track lights. */
export function WhiteBoxHall({ count, arc, doorways = false, onSelect, children }: Props) {
  const step = (Math.PI * 2) / count

  const kit = useOwned(
    (own) => {
      const pier = (arc - DOORWAY.arc) / 2
      return {
        wall: own(arcGeometry(R, H, doorways ? pier : arc)),
        lintel: own(arcGeometry(R, H - DOORWAY.height, DOORWAY.arc)),
        pierAngle: (DOORWAY.arc + pier) / 2,
        opening: own(arcGeometry(R + DEPTH, H, step - arc)),
        jamb: own(new PlaneGeometry(DEPTH, H)),
        disc: own(new CircleGeometry(R + DEPTH * 2, 96)),
        skylight: own(new CircleGeometry(R * 0.56, 72)),
        rail: own(new TorusGeometry(RAIL_RADIUS, 0.022, 8, 120)),
        lamp: own(new CylinderGeometry(0.055, 0.055, 0.24, 20)),
        lens: own(new CircleGeometry(0.045, 20)),
        plaster: own(new MeshStandardMaterial({ color: COLORS.plaster, roughness: 0.95, side: BackSide })),
        jambPlaster: own(new MeshStandardMaterial({ color: COLORS.jamb, roughness: 0.95, side: DoubleSide })),
        glass: own(
          new MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.22, side: BackSide, depthWrite: false }),
        ),
        // Lit from inside, so it reads as an opening and not as more wall.
        niche: own(new MeshBasicMaterial({ color: '#fff', side: BackSide })),
        floor: own(new MeshStandardMaterial({ color: COLORS.floor, roughness: 0.42 })),
        ceiling: own(new MeshBasicMaterial({ color: COLORS.ceiling })),
        light: own(new MeshBasicMaterial({ color: '#fff' })),
        metal: own(new MeshStandardMaterial({ color: COLORS.ink, roughness: 0.55 })),
        // One aim point per bay. Lights keep a reference to it, and it is placed inside the bay.
        targets: Array.from({ length: count }, () => new Object3D()),
      }
    },
    [arc, count, doorways, step],
  )

  return (
    <>
      <ambientLight intensity={1.75} />
      <hemisphereLight args={['#ffffff', '#dfe5e2', 1]} />

      <mesh geometry={kit.disc} material={kit.floor} rotation-x={-Math.PI / 2} />
      <mesh geometry={kit.disc} material={kit.ceiling} rotation-x={Math.PI / 2} position-y={H} />
      <mesh geometry={kit.skylight} material={kit.light} rotation-x={Math.PI / 2} position-y={H - 0.01} />
      <mesh geometry={kit.rail} material={kit.metal} rotation-x={Math.PI / 2} position-y={H - 0.12} />

      {kit.targets.map((target, index) => (
        <group
          key={index}
          rotation-y={-index * step}
          onClick={
            onSelect &&
            ((event) => {
              event.stopPropagation()
              // Farther than this it was a drag or a swipe.
              if (event.delta <= 6) onSelect(index)
            })
          }
        >
          {doorways ? (
            <>
              <mesh geometry={kit.wall} material={kit.plaster} position-y={H / 2} rotation-y={kit.pierAngle} />
              <mesh geometry={kit.wall} material={kit.plaster} position-y={H / 2} rotation-y={-kit.pierAngle} />
              <mesh geometry={kit.lintel} material={kit.plaster} position-y={(H + DOORWAY.height) / 2} />
            </>
          ) : (
            <mesh geometry={kit.wall} material={kit.plaster} position-y={H / 2} />
          )}
          <mesh
            geometry={kit.opening}
            material={doorways ? kit.glass : kit.niche}
            position-y={H / 2}
            rotation-y={-step / 2}
          />
          {[-arc / 2, arc / 2].map((angle) => (
            <group key={angle} rotation-y={angle}>
              <mesh
                geometry={kit.jamb}
                material={kit.jambPlaster}
                position={[0, H / 2, -(R + DEPTH / 2)]}
                rotation-y={Math.PI / 2}
              />
            </group>
          ))}
          {LAMP_ANGLES.map((angle) => (
            <group key={angle} rotation-y={angle}>
              <group position={[0, H - 0.26, -RAIL_RADIUS]} rotation-x={LAMP_TILT}>
                <mesh geometry={kit.lamp} material={kit.metal} />
                <mesh geometry={kit.lens} material={kit.light} position-y={-0.121} rotation-x={Math.PI / 2} />
              </group>
            </group>
          ))}
          <primitive object={target} position={[0, 1.9, -R]} />
          <spotLight
            target={target}
            position={[0, H - 0.3, -R * 0.5]}
            angle={0.85}
            penumbra={1}
            intensity={13}
            distance={12}
            decay={2}
          />
          {children(index)}
        </group>
      ))}
    </>
  )
}
