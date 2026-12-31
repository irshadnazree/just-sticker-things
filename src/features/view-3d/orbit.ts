import { clamp } from '../../shared/lib/geometry.ts'

const MIN_PITCH = -0.1
const MAX_PITCH = 1.5
const MIN_DISTANCE_CM = 26
const MAX_DISTANCE_CM = 95
const NARROW_ASPECT = 1.4
const LOWEST_CM = 1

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
  const target = { x: 0, y: Math.max(2, rise * 0.46), z: rise * 0.3 }
  const distance = orbit.distanceCm * Math.max(1, NARROW_ASPECT / aspect)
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
