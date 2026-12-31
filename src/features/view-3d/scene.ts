import { NeutralToneMapping, PerspectiveCamera, Scene, VSMShadowMap, WebGLRenderer } from 'three'
import type { Group } from 'three'

import { LID } from '../../shared/lib/model.ts'
import { dressLaptop } from './laptop.ts'
import { createLidSkin } from './lid-skin.ts'
import type { LidLook } from './lid-skin.ts'
import { STICKER_SIDE, cameraAt, turnOrbit, zoomOrbit } from './orbit.ts'
import type { Orbit } from './orbit.ts'
import { createStudio, renderRoom } from './studio.ts'

export { loadLaptop } from './laptop.ts'

const DENSITY = 2

export interface LaptopScene {
  readonly paint: (look: LidLook) => void
  /** 0 is closed, 90 is upright. */
  readonly openLid: (degrees: number) => void
  readonly look: (orbit: Orbit) => void
  /** Radians around the laptop, and up. */
  readonly turn: (yaw: number, pitch: number) => void
  /** Factors above 1 move away. */
  readonly zoom: (factor: number) => void
  readonly dispose: () => void
}

/**
 * Fills `host` with a 3D laptop. Draws only when something changes.
 *
 * @param laptop - From `loadLaptop`. The scene changes it, so load one for every scene.
 * @param onLost - Called when the browser takes the graphics away. The scene stays blank after that.
 * @throws When WebGL is unavailable.
 */
export function createScene(host: HTMLElement, laptop: Group, onLost: () => void): LaptopScene {
  const canvas = document.createElement('canvas')
  canvas.className = 'lid-canvas'
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  host.append(canvas)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = VSMShadowMap
  renderer.toneMapping = NeutralToneMapping
  renderer.shadowMap.autoUpdate = false

  const anisotropy = renderer.capabilities.getMaxAnisotropy()
  const skin = createLidSkin(LID, { textureSize: renderer.capabilities.maxTextureSize, anisotropy })
  const openLid = dressLaptop(laptop, LID, skin.material, anisotropy)
  const room = renderRoom(renderer)
  const scene = new Scene()
  scene.environment = room.texture
  scene.add(createStudio(LID), laptop)
  const camera = new PerspectiveCamera(32, 1.5, 5, 300)

  let orbit = STICKER_SIDE.orbit
  let lidAngle = STICKER_SIDE.lidAngle
  let frame = 0
  openLid(lidAngle)
  renderer.shadowMap.needsUpdate = true

  const draw = () => {
    frame = 0
    const { clientWidth, clientHeight } = host
    if (!clientWidth || !clientHeight) {
      return
    }
    renderer.setPixelRatio(DENSITY)
    renderer.setSize(clientWidth, clientHeight, false)
    camera.aspect = clientWidth / clientHeight
    camera.updateProjectionMatrix()
    const { position, target } = cameraAt(orbit, {
      lidAngle,
      lidHeightCm: LID.heightCm,
      aspect: camera.aspect,
    })
    camera.position.set(position.x, position.y, position.z)
    camera.lookAt(target.x, target.y, target.z)
    renderer.render(scene, camera)
  }
  const requestDraw = () => {
    frame ||= requestAnimationFrame(draw)
  }
  const observer = new ResizeObserver(requestDraw)
  observer.observe(host)
  canvas.addEventListener('webglcontextlost', onLost)

  const look = (next: Orbit) => {
    orbit = next
    requestDraw()
  }

  return {
    paint(next) {
      skin.paint(next)
      requestDraw()
    },
    openLid(degrees) {
      lidAngle = degrees
      openLid(degrees)
      renderer.shadowMap.needsUpdate = true
      requestDraw()
    },
    look,
    turn: (yaw, pitch) => look(turnOrbit(orbit, yaw, pitch)),
    zoom: (factor) => look(zoomOrbit(orbit, factor)),
    dispose() {
      canvas.removeEventListener('webglcontextlost', onLost)
      cancelAnimationFrame(frame)
      observer.disconnect()
      room.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
