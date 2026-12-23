import { useEffect, useState } from 'react'
import { CanvasTexture, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, SRGBColorSpace } from 'three'
import { useOwned } from './disposal.ts'
import { boxGeometry, COLORS, type PlaqueSize } from './hall.ts'

const DEPTH = 0.14
/** Silkscreen has 8 dots to the em, so each dot is 8 whole pixels of the drawing. */
const EM = 64
const LEADING = EM * 1.25
const FONT = `${EM}px Silkscreen, ui-monospace, monospace`
const EDGE = 5
const RULE = 0.03

function drawName(lines: readonly string[], { width, height, type }: PlaqueSize) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.round((width * EM) / type)
  canvas.height = Math.round((height * EM) / type)
  const context = canvas.getContext('2d')!
  // An edge a shade darker, since the recess behind is as white as the board.
  context.fillStyle = COLORS.jamb
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = COLORS.plaster
  context.fillRect(EDGE, EDGE, canvas.width - EDGE * 2, canvas.height - EDGE * 2)
  context.fillStyle = COLORS.ink
  context.font = FONT
  // The fallback face may be wider. Whole pixels keep the dots square.
  const room = canvas.width - EM / 2
  // One capital's height for every name, so they all stand on the same line.
  const capital = context.measureText('N').actualBoundingBoxAscent
  const first = (canvas.height + capital - LEADING * (lines.length - 1)) / 2
  lines.forEach((line, i) => {
    const length = Math.min(context.measureText(line).width, room)
    context.fillText(line, Math.round((canvas.width - length) / 2), Math.round(first + i * LEADING), room)
  })
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  // Read at a slant from the first work.
  texture.anisotropy = 8
  return texture
}

/** Says where a door leads, on a white board over its casing. */
export function DoorPlaque({ name, size, lit }: { name: string; size: PlaqueSize; lit: boolean }) {
  const { width, height, type } = size
  const [loaded, setLoaded] = useState(() => document.fonts.check(FONT))
  useEffect(() => {
    if (loaded) return
    let live = true
    const done = () => {
      if (live) setLoaded(true)
    }
    // Without the font the fallback stays.
    document.fonts.load(FONT).then(done, done)
    return () => {
      live = false
    }
  }, [loaded])

  const kit = useOwned(
    (own) => ({
      board: own(boxGeometry(width, height, DEPTH)),
      face: own(new PlaneGeometry(width, height)),
      rule: own(boxGeometry(width, RULE, DEPTH + 0.02)),
      trim: own(new MeshStandardMaterial({ color: '#fff', roughness: 0.8 })),
      brass: own(new MeshBasicMaterial({ color: COLORS.brass })),
    }),
    [width, height],
  )
  const print = useOwned(
    (own) => {
      const tall = height > type * 2.5
      return own(new MeshBasicMaterial({ map: own(drawName(tall ? name.split(' · ') : [name], size)) }))
    },
    [name, size, loaded],
  )
  return (
    <group position-y={height / 2}>
      <mesh geometry={kit.board} material={kit.trim} />
      <mesh geometry={kit.face} material={print} position-z={DEPTH / 2 + 0.002} />
      <mesh geometry={kit.rule} material={kit.brass} position-y={(RULE - height) / 2} visible={lit} />
    </group>
  )
}
