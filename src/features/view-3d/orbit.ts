import { clamp } from '../../shared/lib/geometry.ts'

const MIN_PITCH = -0.1
const MAX_PITCH = 1.5
const MIN_DISTANCE_CM = 26
const MAX_DISTANCE_CM = 95
const NARROW_ASPECT = 1.4
const LOWEST_CM = 1
const LOWEST_TARGET_CM = 2
const CLOSED_LID_TOP_CM = 1.61
const SWING_ROOM = 0.32
const STRAIGHT_DOWN = Math.PI / 2 - 0.0002

const stepBack = (aspect: number) => Math.max(1, NARROW_ASPECT / aspect)
const mix = (from: number, to: number, amount: number) => from + (to - from) * amount

/** Where the person looks from. */
export interface Orbit {
  /** Radians around the laptop. 0 faces the sticker side, π the screen. */
  readonly yaw: number
  /** Radians above the table. */
  readonly pitch: number
  readonly distanceCm: number
}

/** One way to look at the laptop, with its lid opened this many degrees. */
export interface LaptopView {
  readonly label: string
  readonly title: string
  readonly orbit: Orbit
  readonly lidAngle: number
}

export const LID_ANGLE_MAX = 130

export const STICKER_SIDE: LaptopView = {
  label: 'Stickers',
  title: 'See the sticker side',
  orbit: { yaw: 0.55, pitch: 0.32, distanceCm: 62 },
  lidAngle: 108,
}

export const LAPTOP_VIEWS: ReadonlyArray<LaptopView> = [
  STICKER_SIDE,
  {
    label: 'Top',
    title: 'See the closed lid from above',
    orbit: { yaw: 0, pitch: 1.35, distanceCm: 54 },
    lidAngle: 0,
  },
  {
    label: 'Side',
    title: 'See the laptop from its side',
    orbit: { yaw: Math.PI / 2, pitch: 0.12, distanceCm: 80 },
    lidAngle: 108,
  },
  {
    label: 'Screen',
    title: 'See the side you sit at',
    orbit: { yaw: Math.PI - 0.5, pitch: 0.5, distanceCm: 90 },
    lidAngle: 108,
  },
]

export function turnOrbit(orbit: Orbit, yaw: number, pitch: number): Orbit {
  return {
    ...orbit,
    yaw: orbit.yaw + yaw,
    pitch: clamp(orbit.pitch + pitch, MIN_PITCH, MAX_PITCH),
  }
}

/** Factors above 1 move away from the laptop. */
export function zoomOrbit(orbit: Orbit, factor: number): Orbit {
  return {
    ...orbit,
    distanceCm: clamp(orbit.distanceCm * factor, MIN_DISTANCE_CM, MAX_DISTANCE_CM),
  }
}

interface Scenery {
  lidAngle: number
  lidHeightCm: number
  /** Width of the picture divided by its height. Narrow ones are seen from further away. */
  aspect: number
}

/** Places the camera, in centimetres. The laptop stands at 0, 0, 0 with its hinge towards +z. */
export function cameraAt(orbit: Orbit, { lidAngle, lidHeightCm, aspect }: Scenery) {
  const rise = Math.sin((lidAngle * Math.PI) / 180) * lidHeightCm
  const target = { x: 0, y: Math.max(LOWEST_TARGET_CM, rise * 0.46), z: rise * 0.3 }
  const distance = orbit.distanceCm * stepBack(aspect)
  const ground = Math.cos(orbit.pitch) * distance
  return {
    target,
    position: {
      x: Math.sin(orbit.yaw) * ground,
      y: Math.max(LOWEST_CM, target.y + Math.sin(orbit.pitch) * distance),
      z: target.z + Math.cos(orbit.yaw) * ground,
    },
  }
}

interface FlatScenery extends Scenery {
  /** 1 looks straight down at the closed lid, exactly where the flat lid is. 0 is the normal view. */
  flatness: number
  /** The flat lid's middle, in pixels from the middle of the picture. */
  flat: { x: number; y: number; pxPerCm: number }
  pictureHeightPx: number
  /** Degrees from the bottom of the picture to its top. */
  fieldOfView: number
}

/** Places the camera between the flat lid and the normal view. `lidAngle` is how far the lid is open in the normal view. */
export function cameraFromFlat(orbit: Orbit, scenery: FlatScenery) {
  const { flatness, flat, pictureHeightPx, fieldOfView, lidAngle, aspect } = scenery
  const halfView = Math.tan((fieldOfView * Math.PI) / 360)
  const above = pictureHeightPx / 2 / halfView / flat.pxPerCm
  const fullTurn = Math.PI * 2
  const swingRoom = 1 + SWING_ROOM * 4 * flatness * (1 - flatness)
  const { position, target } = cameraAt(
    {
      yaw: mix(orbit.yaw, Math.round(orbit.yaw / fullTurn) * fullTurn, flatness),
      pitch: mix(orbit.pitch, STRAIGHT_DOWN, flatness),
      distanceCm:
        swingRoom *
        mix(
          orbit.distanceCm,
          (above + CLOSED_LID_TOP_CM - LOWEST_TARGET_CM) / stepBack(aspect),
          flatness,
        ),
    },
    { ...scenery, lidAngle: mix(lidAngle, 0, flatness) },
  )
  const x = (-flat.x / flat.pxPerCm) * flatness
  const z = (-flat.y / flat.pxPerCm) * flatness
  return {
    target: { ...target, x: target.x + x, z: target.z + z },
    position: { ...position, x: position.x + x, z: position.z + z },
  }
}
