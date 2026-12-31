import { NeutralToneMapping, PerspectiveCamera, Scene, VSMShadowMap, WebGLRenderer } from 'three'
import type { Group } from 'three'

import type { FlatLid } from '../../shared/lib/flat-lid.ts'
import { LID } from '../../shared/lib/model.ts'
import { dressLaptop } from './laptop.ts'
import { createLidSkin } from './lid-skin.ts'
import type { LidLook } from './lid-skin.ts'
import { STICKER_SIDE, cameraFromFlat, turnOrbit, zoomOrbit } from './orbit.ts'
import type { Orbit } from './orbit.ts'
import { stepSpring } from './spring.ts'
import { createStudio, renderRoom } from './studio.ts'

export { loadLaptop } from './laptop.ts'

const DENSITY = 2
const FIELD_OF_VIEW = 32
const LONGEST_STEP_S = 1 / 30

export interface LaptopScene {
  readonly paint: (look: LidLook) => void
  /** 0 is closed, 90 is upright. */
  readonly openLid: (degrees: number) => void
  readonly look: (orbit: Orbit) => void
  /** Radians around the laptop, and up. */
  readonly turn: (yaw: number, pitch: number) => void
  /** Factors above 1 move away. */
  readonly zoom: (factor: number) => void
  /** Swings from the flat lid to the normal view. */
  readonly unfold: () => void
  /** Swings back onto the flat lid, then calls `onFlat`. `unfold` cancels it. */
  readonly fold: (onFlat: () => void) => void
  readonly dispose: () => void
}

export interface SceneOptions {
  /** Read on every frame while the laptop swings from or to the flat lid. */
  readonly flatLid: () => FlatLid
  /** Called when the browser takes the graphics away. The scene stays blank after that. */
  readonly onLost: () => void
}

/**
 * Fills `host` with a 3D laptop. It starts right on top of the flat lid, and draws only when something changes.
 *
 * @param laptop - From `loadLaptop`. The scene changes it, so load one for every scene.
 * @throws When WebGL is unavailable.
 */
export function createScene(
  host: HTMLElement,
  laptop: Group,
  { flatLid, onLost }: SceneOptions,
): LaptopScene {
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
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1.5, 5, 300)

  let orbit = STICKER_SIDE.orbit
  let lidAngle = STICKER_SIDE.lidAngle
  let frame = 0
  let flatness = { value: 1, velocity: 0 }
  let goal = 1
  let lastStep: number | null = null
  let whenFlat: (() => void) | null = null
  const canvasSize = { width: 0, height: 0 }

  function requestDraw() {
    frame ||= requestAnimationFrame(draw)
  }

  const poseLid = () => {
    openLid(lidAngle * (1 - flatness.value))
    renderer.shadowMap.needsUpdate = true
  }
  poseLid()

  const isMoving = () => flatness.value !== goal || flatness.velocity !== 0
  const move = (now: number) => {
    if (!isMoving()) {
      lastStep = null
      return
    }
    const seconds = lastStep === null ? 0 : Math.min((now - lastStep) / 1000, LONGEST_STEP_S)
    lastStep = now
    flatness = stepSpring(flatness, goal, seconds)
    poseLid()
  }

  const flatInPicture = () => {
    const { left, top, width, height } = host.getBoundingClientRect()
    const { centreX, centreY, pxPerCm } = flatLid()
    return { x: centreX - left - width / 2, y: centreY - top - height / 2, pxPerCm }
  }

  const draw = (now: number) => {
    frame = 0
    move(now)
    const { clientWidth, clientHeight } = host
    if (!clientWidth || !clientHeight) {
      return
    }
    if (canvasSize.width !== clientWidth || canvasSize.height !== clientHeight) {
      Object.assign(canvasSize, { width: clientWidth, height: clientHeight })
      renderer.setPixelRatio(DENSITY)
      renderer.setSize(clientWidth, clientHeight, false)
    }
    camera.aspect = clientWidth / clientHeight
    camera.updateProjectionMatrix()
    const { position, target } = cameraFromFlat(orbit, {
      lidAngle,
      lidHeightCm: LID.heightCm,
      aspect: camera.aspect,
      flatness: flatness.value,
      flat: flatInPicture(),
      pictureHeightPx: clientHeight,
      fieldOfView: FIELD_OF_VIEW,
    })
    camera.position.set(position.x, position.y, position.z)
    camera.lookAt(target.x, target.y, target.z)
    renderer.render(scene, camera)
    if (isMoving()) {
      requestDraw()
    } else if (flatness.value === 1) {
      whenFlat?.()
      whenFlat = null
    }
  }
  const observer = new ResizeObserver(requestDraw)
  observer.observe(host)
  canvas.addEventListener('webglcontextlost', onLost)

  const swingTo = (next: number) => {
    goal = next
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      flatness = { value: next, velocity: 0 }
      poseLid()
    }
    requestDraw()
  }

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
      poseLid()
      requestDraw()
    },
    look,
    turn: (yaw, pitch) => look(turnOrbit(orbit, yaw, pitch)),
    zoom: (factor) => look(zoomOrbit(orbit, factor)),
    unfold() {
      whenFlat = null
      swingTo(0)
    },
    fold(onFlat) {
      whenFlat = onFlat
      swingTo(1)
    },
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
