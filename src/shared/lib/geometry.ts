import { MIN_SPOT_CM } from './model.ts'
import type { Lid, Placement, Rect } from './model.ts'

export interface Point {
  readonly x: number
  readonly y: number
}

export interface SizeCm {
  readonly widthCm: number
  readonly heightCm: number
}

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

export const toRadians = (degrees: number) => (degrees * Math.PI) / 180

/** Wraps to the range from -180 up to but not including 180. */
export function normalizeAngle(degrees: number): number {
  return ((((degrees + 180) % 360) + 360) % 360) - 180
}

export function snapAngle(degrees: number, step: number): number {
  return normalizeAngle(Math.round(degrees / step) * step)
}

/** Size of the upright box around a turned rectangle. */
export function rotatedSize(size: SizeCm, angle: number): SizeCm {
  const cos = Math.abs(Math.cos(toRadians(angle)))
  const sin = Math.abs(Math.sin(toRadians(angle)))
  return {
    widthCm: size.widthCm * cos + size.heightCm * sin,
    heightCm: size.widthCm * sin + size.heightCm * cos,
  }
}

/** Turns a point on the lid into centimetres from the sticker's own centre, with its turn undone. */
export function toStickerSpace(point: Point, placement: Placement): Point {
  const cos = Math.cos(toRadians(placement.angle))
  const sin = Math.sin(toRadians(placement.angle))
  const dx = point.x - placement.xCm
  const dy = point.y - placement.yCm
  return { x: dx * cos + dy * sin, y: dy * cos - dx * sin }
}

function clampAxis(centre: number, length: number, lidLength: number): number {
  return length >= lidLength ? lidLength / 2 : clamp(centre, length / 2, lidLength - length / 2)
}

/** Moves a sticker the shortest way back inside the lid. One too big for the lid is centred. */
export function keepOnLid(placement: Placement, size: SizeCm, lid: Lid): Placement {
  const box = rotatedSize(size, placement.angle)
  return {
    ...placement,
    xCm: clampAxis(placement.xCm, box.widthCm, lid.widthCm),
    yCm: clampAxis(placement.yCm, box.heightCm, lid.heightCm),
  }
}

/** Makes an empty spot big enough to use, and moves it the shortest way inside the lid. */
export function keepSpotOnLid<T extends Rect>(spot: T, lid: Lid): T {
  const widthCm = clamp(spot.widthCm, MIN_SPOT_CM, lid.widthCm)
  const heightCm = clamp(spot.heightCm, MIN_SPOT_CM, lid.heightCm)
  return {
    ...spot,
    widthCm,
    heightCm,
    xCm: clamp(spot.xCm, 0, lid.widthCm - widthCm),
    yCm: clamp(spot.yCm, 0, lid.heightCm - heightCm),
  }
}
