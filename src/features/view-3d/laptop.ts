import {
  CanvasTexture,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
} from 'three'
import type { Material } from 'three'

import { createSurface } from '../../shared/lib/canvas.ts'
import type { Lid } from '../../shared/lib/model.ts'

const BASE_CM = 1.02
const LID_CM = 0.42
const FOOT_CM = 0.22
const TOP_CM = BASE_CM + FOOT_CM
const DECK_SCALE = 60
const SCREEN = { widthPx: 1512, heightPx: 982, widthCm: 30.25, heightCm: 19.65 }
const SCREEN_GLOW = 60

type Key = readonly [label: string, width: number]

const letters = (row: string): Array<Key> => Array.from(row, (label) => [label, 1])

const KEY_ROWS: ReadonlyArray<ReadonlyArray<Key>> = [
  [['esc', 1], ...Array.from({ length: 12 }, (_, index): Key => [`F${index + 1}`, 1]), ['', 1]],
  [...letters('`1234567890-='), ['delete', 1.5]],
  [['tab', 1.5], ...letters('QWERTYUIOP[]\\')],
  [['caps', 1.8], ...letters("ASDFGHJKL;'"), ['return', 1.8]],
  [['shift', 2.35], ...letters('ZXCVBNM,./'), ['shift', 2.35]],
  [
    ['fn', 1],
    ['ctrl', 1],
    ['opt', 1],
    ['cmd', 1.25],
    ['', 5.3],
    ['cmd', 1.25],
    ['opt', 1],
    ['‹', 1],
    ['ˇ', 1],
    ['›', 1],
  ],
]

function roundedRect(width: number, height: number, radius: number) {
  const shape = new Shape()
  const [x, y] = [-width / 2, -height / 2]
  shape.moveTo(x + radius, y)
  shape.lineTo(x + width - radius, y)
  shape.absarc(x + width - radius, y + radius, radius, -Math.PI / 2, 0)
  shape.lineTo(x + width, y + height - radius)
  shape.absarc(x + width - radius, y + height - radius, radius, 0, Math.PI / 2)
  shape.lineTo(x + radius, y + height)
  shape.absarc(x + radius, y + height - radius, radius, Math.PI / 2, Math.PI)
  shape.lineTo(x, y + radius)
  shape.absarc(x + radius, y + radius, radius, Math.PI, Math.PI * 1.5)
  return shape
}

function slab(lid: Lid, heightCm: number, bevel: number, material: Material) {
  const geometry = new ExtrudeGeometry(roundedRect(lid.widthCm, lid.heightCm, lid.cornerRadiusCm), {
    depth: heightCm - 2 * bevel,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelSegments: 4,
    curveSegments: 14,
  })
  geometry.translate(0, 0, bevel)
  geometry.rotateX(-Math.PI / 2)
  const mesh = new Mesh(geometry, material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

interface Face {
  widthCm: number
  heightCm: number
  radiusCm: number
}

function face(
  { widthCm, heightCm, radiusCm }: Face,
  material: Material,
  pictureSize = { widthCm, heightCm },
) {
  const geometry = new ShapeGeometry(roundedRect(widthCm, heightCm, radiusCm), 14)
  const { position, uv } = geometry.attributes
  for (let index = 0; index < position.count; index++) {
    uv.setXY(
      index,
      position.getX(index) / pictureSize.widthCm + 0.5,
      position.getY(index) / pictureSize.heightCm + 0.5,
    )
  }
  return new Mesh(geometry, material)
}

const inset = (lid: Lid, by: number): Face => ({
  widthCm: lid.widthCm - by * 2,
  heightCm: lid.heightCm - by * 2,
  radiusCm: lid.cornerRadiusCm - by,
})

const pictureOf = (canvas: OffscreenCanvas, anisotropy: number) => {
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = anisotropy
  return texture
}

function drawDeck({ widthCm, heightCm }: Lid) {
  const { canvas, context } = createSurface(widthCm * DECK_SCALE, heightCm * DECK_SCALE)
  const box = (
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    fill: string,
  ) => {
    context.fillStyle = fill
    context.beginPath()
    context.roundRect(x, y, width, height, radius)
    context.fill()
  }
  context.scale(DECK_SCALE, DECK_SCALE)
  context.fillStyle = '#39393d'
  context.fillRect(0, 0, widthCm, heightCm)
  context.fillStyle = '#151517'
  for (const left of [0.75, widthCm - 1.85]) {
    for (let hole = 0; hole < 230; hole++) {
      context.fillRect(left + (hole % 5) * 0.24, 1.6 + Math.floor(hole / 5) * 0.24, 0.09, 0.09)
    }
  }
  const keyboard = { x: 2.35, y: 1.45, width: widthCm - 4.7 }
  box(keyboard.x, keyboard.y, keyboard.width, 11.35, 0.35, '#050506')
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  for (const [index, keys] of KEY_ROWS.entries()) {
    const unit = (keyboard.width - 0.3) / keys.reduce((total, [, width]) => total + width, 0)
    const top = keyboard.y + 0.2 + index * 1.85
    let left = keyboard.x + 0.15
    for (const [label, width] of keys) {
      box(left + 0.08, top, width * unit - 0.16, 1.68, 0.2, '#1b1b1e')
      context.fillStyle = '#d8d8dc'
      context.font = `${label.length > 1 ? 0.36 : 0.62}px sans-serif`
      context.fillText(label, left + (width * unit) / 2, top + 0.85)
      left += width * unit
    }
  }
  box(widthCm / 2 - 6.55, 13.55, 13.1, 7.95, 0.4, '#242427')
  box(widthCm / 2 - 6.5, 13.6, 13, 7.85, 0.38, '#3d3d42')
  return canvas
}

function drawScreen() {
  const { widthPx, heightPx } = SCREEN
  const { canvas, context } = createSurface(widthPx, heightPx)
  const sky = context.createLinearGradient(0, 0, widthPx, heightPx)
  sky.addColorStop(0, '#d9f2a4')
  sky.addColorStop(0.55, '#4f9d69')
  sky.addColorStop(1, '#16324a')
  context.fillStyle = sky
  context.fillRect(0, 0, widthPx, heightPx)
  context.fillStyle = 'rgb(244 255 214 / 0.35)'
  context.beginPath()
  context.arc(1100, 760, 420, 0, Math.PI * 2)
  context.fill()
  context.fillStyle = 'rgb(16 40 60 / 0.45)'
  context.beginPath()
  context.moveTo(0, heightPx)
  context.bezierCurveTo(300, 560, 700, heightPx, widthPx, 640)
  context.lineTo(widthPx, heightPx)
  context.fill()
  return canvas
}

/** A closed laptop standing on the table, in centimetres. Its lid turns around the hinge at the back. */
export function createLaptop(lid: Lid, skin: Material, anisotropy: number) {
  const { widthCm, heightCm } = lid
  const laptop = new Group()
  const metal = new MeshStandardMaterial({ color: '#4a4a50', metalness: 0.95, roughness: 0.36 })
  const dark = new MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.6 })

  const base = slab(lid, BASE_CM, 0.12, metal)
  base.position.y = FOOT_CM
  const deck = face(
    inset(lid, 0.12),
    new MeshStandardMaterial({
      map: pictureOf(drawDeck(lid), anisotropy),
      metalness: 0.35,
      roughness: 0.6,
    }),
    lid,
  )
  deck.rotation.set(-Math.PI / 2, 0, Math.PI)
  deck.position.y = TOP_CM + 0.006
  deck.receiveShadow = true
  laptop.add(base, deck)
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const foot = new Mesh(new CylinderGeometry(1.1, 1, FOOT_CM, 28), dark)
      foot.position.set(x * (widthCm / 2 - 3), FOOT_CM / 2, z * (heightCm / 2 - 3))
      foot.castShadow = true
      laptop.add(foot)
    }
  }
  const hinge = new Mesh(new CylinderGeometry(0.3, 0.3, widthCm - 5, 20), dark)
  hinge.rotation.z = Math.PI / 2
  hinge.position.set(0, TOP_CM - 0.1, heightCm / 2 - 0.32)
  laptop.add(hinge)

  const top = new Group()
  top.position.set(0, TOP_CM + 0.03, heightCm / 2)
  const shell = slab(lid, LID_CM, 0.1, metal)
  shell.position.z = -heightCm / 2
  const outside = face(inset(lid, 0.1), skin, lid)
  outside.rotation.x = -Math.PI / 2
  outside.position.set(0, LID_CM + 0.006, -heightCm / 2)
  outside.receiveShadow = true
  const bezel = face(
    inset(lid, 0.15),
    new MeshStandardMaterial({ color: '#060607', roughness: 0.25 }),
  )
  bezel.position.set(0, -0.006, -heightCm / 2)
  const screen = face(
    { widthCm: SCREEN.widthCm, heightCm: SCREEN.heightCm, radiusCm: 0.35 },
    new MeshBasicMaterial({ map: pictureOf(drawScreen(), anisotropy) }),
  )
  screen.position.set(0, -0.012, -heightCm / 2 - 0.35)
  for (const inner of [bezel, screen]) {
    inner.rotation.set(Math.PI / 2, 0, Math.PI)
  }
  const glow = new PointLight('#d9f2a4', 0, 26, 1.6)
  glow.position.set(0, -5, -heightCm * 0.55)
  top.add(shell, outside, bezel, screen, glow)
  laptop.add(top)

  return {
    laptop,
    openLid: (degreesOpen: number) => {
      top.rotation.x = (degreesOpen * Math.PI) / 180
      glow.intensity = SCREEN_GLOW * Math.min(1, Math.max(0, (degreesOpen - 12) / 50))
    },
  }
}
