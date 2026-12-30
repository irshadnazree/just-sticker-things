import {
  AdditiveBlending,
  BackSide,
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
} from 'three'
import type { ColorRepresentation, WebGLRenderer } from 'three'

import { createSurface } from '../../shared/lib/canvas.ts'

interface Panel {
  size: [number, number]
  at: [number, number, number]
  glow: [number, number, number]
}

const PANELS: ReadonlyArray<Panel> = [
  { size: [26, 16], at: [-16, 24, 18], glow: [3.6, 3.4, 3.1] },
  { size: [30, 18], at: [-20, 4, 26], glow: [2.6, 2.5, 2.4] },
  { size: [46, 40], at: [-12, -7.5, 16], glow: [1.5, 1.45, 1.4] },
  { size: [7, 26], at: [25, 10, 10], glow: [3.2, 3.7, 4.6] },
  { size: [8, 24], at: [-26, 9, -6], glow: [3.3, 3, 2.7] },
  { size: [28, 10], at: [6, 16, -26], glow: [2.6, 2.6, 2.8] },
]

const SOFTBOX: ReadonlyArray<[number, number]> = [
  [0, 0],
  [2.4, -1.2],
  [-2.4, 1.2],
  [1.2, 2.4],
  [-1.2, -2.4],
]

function softEdge() {
  const { canvas, context } = createSurface(128, 128)
  const fade = context.createRadialGradient(64, 64, 8, 64, 64, 64)
  fade.addColorStop(0, '#fff')
  fade.addColorStop(0.55, '#bbb')
  fade.addColorStop(1, '#000')
  context.fillStyle = fade
  context.fillRect(0, 0, 128, 128)
  return new CanvasTexture(canvas)
}

/** Renders a dim room with soft light panels, for the metal to reflect. */
export function renderRoom(renderer: WebGLRenderer) {
  const room = new Scene()
  const walls = new Mesh(
    new BoxGeometry(60, 40, 60),
    new MeshBasicMaterial({ color: new Color(0.1, 0.095, 0.09), side: BackSide }),
  )
  walls.position.y = 12
  room.add(walls)
  const map = softEdge()
  for (const { size, at, glow } of PANELS) {
    const panel = new Mesh(
      new PlaneGeometry(...size),
      new MeshBasicMaterial({
        map,
        color: new Color(...glow),
        side: DoubleSide,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    )
    panel.position.set(...at)
    panel.lookAt(0, 1, 0)
    room.add(panel)
  }
  const generator = new PMREMGenerator(renderer)
  const target = generator.fromScene(room, 0.02)
  generator.dispose()
  map.dispose()
  return target
}

function lamp(color: ColorRepresentation, intensity: number, at: [number, number, number]) {
  const light = new DirectionalLight(color, intensity)
  light.position.set(...at)
  return light
}

/** The lights and the table. The table only shows the laptop's shadow. */
export function createStudio() {
  const studio = new Group()
  studio.add(new HemisphereLight('#ffffff', '#d8d4cc', 1))
  for (const [x, z] of SOFTBOX) {
    const key = lamp('#fffaf2', 0.24, [-17 + x, 40, 19 + z])
    key.castShadow = true
    key.shadow.mapSize.set(1024, 1024)
    Object.assign(key.shadow.camera, {
      left: -34,
      right: 34,
      top: 34,
      bottom: -34,
      near: 5,
      far: 100,
    })
    key.shadow.radius = 8
    key.shadow.bias = -0.001
    key.shadow.normalBias = 0.06
    studio.add(key)
  }
  studio.add(lamp('#fffaf2', 1.3, [-10, 5, 36]), lamp('#ffffff', 1, [10, 26, -34]))
  const table = new Mesh(new PlaneGeometry(200, 200), new ShadowMaterial({ opacity: 0.35 }))
  table.rotation.x = -Math.PI / 2
  table.receiveShadow = true
  studio.add(table)
  return studio
}
