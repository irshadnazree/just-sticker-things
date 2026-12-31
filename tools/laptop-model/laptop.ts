import {
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
} from 'three'
import type { BufferGeometry, Material } from 'three'

import { METAL } from '../../src/features/view-3d/metal.ts'
import { createSurface } from '../../src/shared/lib/canvas.ts'
import type { Lid } from '../../src/shared/lib/model.ts'
import { KEYBOARD, createKeys, paintKeys } from './keyboard.ts'
import type { Face } from './shapes.ts'
import {
  flat,
  inset,
  lowerEdge,
  outline,
  pictureFromAbove,
  pictureOf,
  upperEdge,
  wall,
} from './shapes.ts'

const FOOT_CM = 0.16
const BASE_CM = 1.02
const TOP_CM = FOOT_CM + BASE_CM
const LID_CM = 0.4
const LID_GAP_CM = 0.03
const BASE_EDGE_CM = 0.3
const DECK_EDGE_CM = 0.05
const LID_EDGE_CM = 0.12
const WELL_CM = 0.13
const KEY_CM = 0.115
const PORT_Z_CM = 0.6
const DECK_SCALE = 96
const SCREEN = { widthPx: 1890, heightPx: 1228, widthCm: 30.25, heightCm: 19.65, radiusCm: 0.45 }
const SCREEN_DROP_CM = 0.35
const NOTCH = { widthPx: 230, heightPx: 40, radiusPx: 14 }
const GLASS_SHINE = 0.4
const TRACKPAD = { widthCm: 13, heightCm: 8.1, radiusCm: 0.42, topCm: 13.45 }
const GRILLE = { pitchCm: 0.0925, holeCm: 0.05, across: 15, down: 115, tilePx: 64 }

interface Port {
  readonly towardsHingeCm: number
  readonly widthCm: number
  readonly heightCm: number
}

const USB_C = { widthCm: 0.9, heightCm: 0.32 }
const LEFT_PORTS: ReadonlyArray<Port> = [
  { towardsHingeCm: 8.7, widthCm: 1.75, heightCm: 0.36 },
  { towardsHingeCm: 6.5, ...USB_C },
  { towardsHingeCm: 4.9, ...USB_C },
  { towardsHingeCm: 3.5, widthCm: 0.38, heightCm: 0.38 },
]
const RIGHT_PORTS: ReadonlyArray<Port> = [
  { towardsHingeCm: 8.7, widthCm: 1.5, heightCm: 0.44 },
  { towardsHingeCm: 6.6, ...USB_C },
  { towardsHingeCm: 4.2, widthCm: 2.45, heightCm: 0.24 },
]

const outlineOf = (lid: Lid): Face => ({
  widthCm: lid.widthCm,
  heightCm: lid.heightCm,
  radiusCm: lid.cornerRadiusCm,
})

function solid(geometry: BufferGeometry, material: Material) {
  const mesh = new Mesh(geometry, material)
  mesh.userData.castsShadow = true
  return mesh
}

function raised(geometry: BufferGeometry, material: Material, zCm: number) {
  const mesh = new Mesh(geometry, material)
  mesh.position.z = zCm
  return mesh
}

function drawDeck({ widthCm, heightCm }: Lid) {
  const { canvas, context } = createSurface(widthCm * DECK_SCALE, heightCm * DECK_SCALE)
  context.scale(DECK_SCALE, DECK_SCALE)
  context.fillStyle = METAL.color
  context.fillRect(0, 0, widthCm, heightCm)
  const side = (widthCm - KEYBOARD.widthCm) / 2
  const scoop = context.createLinearGradient(0, heightCm - 0.42, 0, heightCm)
  scoop.addColorStop(0, '#0c0c0d')
  scoop.addColorStop(1, '#4a4a4f')
  context.fillStyle = scoop
  context.beginPath()
  context.roundRect(widthCm / 2 - 2.72, heightCm - 0.42, 5.44, 1, 0.36)
  context.fill()
  context.translate(side, KEYBOARD.topCm)
  paintKeys(context)
  return canvas
}

function drawHole() {
  const { pitchCm, holeCm, tilePx } = GRILLE
  const { canvas, context } = createSurface(tilePx, tilePx)
  context.fillStyle = '#000'
  context.beginPath()
  context.arc(tilePx / 2, tilePx / 2, ((holeCm / pitchCm) * tilePx) / 2, 0, Math.PI * 2)
  context.fill()
  return canvas
}

function createGrilles(lid: Lid, yCm: number) {
  const { pitchCm, across, down } = GRILLE
  const holes = pictureOf(drawHole())
  holes.wrapS = RepeatWrapping
  holes.wrapT = RepeatWrapping
  const material = new MeshBasicMaterial({ map: holes, transparent: true, depthWrite: false })
  const xCm = (lid.widthCm + KEYBOARD.widthCm) / 4
  return [-xCm, xCm].map((x) => {
    const geometry = new PlaneGeometry(across * pitchCm, down * pitchCm)
    const { uv } = geometry.attributes
    for (let corner = 0; corner < uv.count; corner++) {
      uv.setXY(corner, uv.getX(corner) * across, uv.getY(corner) * down)
    }
    const grille = new Mesh(geometry, material)
    grille.position.set(x, yCm, BASE_CM + 0.004)
    return grille
  })
}

function drawScreen() {
  const { widthPx, heightPx } = SCREEN
  const { canvas, context } = createSurface(widthPx, heightPx)
  const sky = context.createLinearGradient(0, 0, widthPx, heightPx)
  sky.addColorStop(0, '#e3f5b4')
  sky.addColorStop(0.5, '#5dab76')
  sky.addColorStop(1, '#12304a')
  context.fillStyle = sky
  context.fillRect(0, 0, widthPx, heightPx)
  const hills = [
    { color: '#8fcb84', from: 0.62, to: 0.3 },
    { color: '#3f8f6c', from: 0.78, to: 0.5 },
    { color: '#1d5a5c', from: 0.86, to: 0.72 },
    { color: '#0f3447', from: 1, to: 0.86 },
  ]
  for (const { color, from, to } of hills) {
    const shade = context.createLinearGradient(0, heightPx * to, widthPx * 0.3, heightPx * 1.2)
    shade.addColorStop(0, color)
    shade.addColorStop(1, '#0b2536')
    context.fillStyle = shade
    context.beginPath()
    context.moveTo(0, heightPx * from)
    context.bezierCurveTo(
      widthPx * 0.3,
      heightPx * (from - 0.28),
      widthPx * 0.55,
      heightPx * (to + 0.34),
      widthPx,
      heightPx * to,
    )
    context.lineTo(widthPx, heightPx)
    context.lineTo(0, heightPx)
    context.fill()
  }
  context.fillStyle = '#000'
  context.beginPath()
  context.roundRect(
    (widthPx - NOTCH.widthPx) / 2,
    -NOTCH.radiusPx,
    NOTCH.widthPx,
    NOTCH.heightPx + NOTCH.radiusPx,
    NOTCH.radiusPx,
  )
  context.fill()
  context.fillStyle = '#16202e'
  context.beginPath()
  context.arc(widthPx / 2, NOTCH.heightPx * 0.45, 7, 0, Math.PI * 2)
  context.fill()
  return canvas
}

function createPorts(lid: Lid, metal: Material) {
  const ports = new Group()
  const hollow = new MeshStandardMaterial({ color: '#030303', roughness: 0.9 })
  const sides = [
    { ports: LEFT_PORTS, side: 1 },
    { ports: RIGHT_PORTS, side: -1 },
  ]
  for (const { ports: onSide, side } of sides) {
    for (const { towardsHingeCm, widthCm, heightCm } of onSide) {
      const hole: Face = { widthCm, heightCm, radiusCm: heightCm * 0.45 }
      const port = new Group()
      port.add(
        new Mesh(flat(hole), hollow),
        new Mesh(
          wall(inset(hole, -0.025), [
            [0, 0],
            [0.012, 0.008],
            [0.025, 0],
          ]),
          metal,
        ),
      )
      port.rotation.y = (side * Math.PI) / 2
      port.position.set(side * (lid.widthCm / 2 + 0.002), FOOT_CM + PORT_Z_CM, towardsHingeCm)
      ports.add(port)
    }
  }
  return ports
}

function createBase(lid: Lid, metal: Material) {
  const base = new Group()
  const body = outlineOf(lid)
  const picture = pictureOf(drawDeck(lid))
  const deckMetal = new MeshStandardMaterial({ ...METAL, color: '#fff', map: picture })
  const keyPlastic = new MeshPhysicalMaterial({
    map: picture,
    roughness: 0.55,
    specularIntensity: 0.4,
  })
  const wellFloor = new MeshStandardMaterial({ color: '#050506', roughness: 0.9 })
  const keyboardY = lid.heightCm / 2 - KEYBOARD.topCm - KEYBOARD.heightCm / 2
  const trackpadY = lid.heightCm / 2 - TRACKPAD.topCm - TRACKPAD.heightCm / 2

  const under = flat(inset(body, BASE_EDGE_CM))
  under.rotateY(Math.PI)
  base.add(
    solid(wall(body, [...lowerEdge(BASE_EDGE_CM), ...upperEdge(DECK_EDGE_CM, BASE_CM)]), metal),
    solid(under, metal),
  )
  const deck = flat(inset(body, DECK_EDGE_CM), { hole: outline(KEYBOARD, 0, keyboardY) })
  base.add(raised(pictureFromAbove(deck, lid), deckMetal, BASE_CM))
  const well = wall(
    KEYBOARD,
    [
      [0, 0],
      [0, -WELL_CM],
    ],
    { yCm: keyboardY },
  )
  base.add(
    raised(well, wellFloor, BASE_CM),
    raised(flat(KEYBOARD, { yCm: keyboardY }), wellFloor, BASE_CM - WELL_CM),
  )
  base.add(...createGrilles(lid, keyboardY))
  const keys = solid(pictureFromAbove(createKeys(KEY_CM, keyboardY), lid), keyPlastic)
  keys.position.z = BASE_CM - WELL_CM
  base.add(keys)
  base.add(
    raised(
      flat(inset(TRACKPAD, -0.035), { yCm: trackpadY }),
      new MeshStandardMaterial({ color: '#0d0d0e', roughness: 0.8 }),
      BASE_CM + 0.004,
    ),
    raised(
      flat(TRACKPAD, { yCm: trackpadY }),
      new MeshStandardMaterial({ ...METAL, color: '#4c4c52', roughness: 0.34 }),
      BASE_CM + 0.008,
    ),
  )
  base.rotation.set(-Math.PI / 2, 0, Math.PI)
  base.position.y = FOOT_CM
  return base
}

function createTop(lid: Lid, metal: Material) {
  const top = new Group()
  const body = outlineOf(lid)
  const back = new Group()
  const stickers = raised(pictureFromAbove(flat(inset(body, LID_EDGE_CM)), lid), metal, LID_CM)
  stickers.name = 'stickers'
  back.add(
    solid(wall(body, [...lowerEdge(0.05), ...upperEdge(LID_EDGE_CM, LID_CM)]), metal),
    stickers,
  )
  back.rotation.x = -Math.PI / 2

  const glass = new MeshPhysicalMaterial({
    color: '#020203',
    roughness: 0.06,
    specularIntensity: GLASS_SHINE,
  })
  const picture = pictureOf(drawScreen())
  const display = new MeshPhysicalMaterial({
    color: '#000',
    roughness: 0.06,
    specularIntensity: GLASS_SHINE,
    emissive: '#fff',
    emissiveMap: picture,
    emissiveIntensity: 0.95,
  })
  const front = new Group()
  const screen = raised(pictureFromAbove(flat(SCREEN), SCREEN), display, 0.008)
  screen.position.y = SCREEN_DROP_CM
  front.add(
    raised(flat(inset(body, 0.05)), metal, 0),
    raised(flat(inset(body, 0.11)), new MeshBasicMaterial({ color: '#050505' }), 0.003),
    raised(flat(inset(body, 0.2)), glass, 0.005),
    screen,
  )
  front.rotation.set(Math.PI / 2, 0, Math.PI)

  for (const half of [back, front]) {
    half.position.z = -lid.heightCm / 2
  }
  top.add(back, front)
  top.position.set(0, TOP_CM + LID_GAP_CM, lid.heightCm / 2)
  top.name = 'lid'
  return top
}

/**
 * A closed laptop standing on the table, in centimetres. The part named `lid` turns around the hinge,
 * and the app paints the part named `stickers`.
 */
export function createLaptop(lid: Lid) {
  const { widthCm, heightCm } = lid
  const laptop = new Group()
  const metal = new MeshStandardMaterial(METAL)
  const rubber = new MeshStandardMaterial({ color: '#0b0b0c', roughness: 0.7 })
  laptop.add(createBase(lid, metal), createPorts(lid, metal), createTop(lid, metal))
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      const foot = solid(new CylinderGeometry(1.1, 1, FOOT_CM, 36), rubber)
      foot.position.set(x * (widthCm / 2 - 3), FOOT_CM / 2, z * (heightCm / 2 - 3))
      laptop.add(foot)
    }
  }
  const hinge = solid(new CylinderGeometry(0.22, 0.22, widthCm - 4.4, 28), rubber)
  hinge.rotation.z = Math.PI / 2
  hinge.position.set(0, TOP_CM - 0.12, heightCm / 2 - 0.2)
  laptop.add(hinge)

  return laptop
}
