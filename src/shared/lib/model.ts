/** One physical sticker the person owns. The cutout's transparent margins are already trimmed off. */
export interface Sticker {
  readonly id: string
  readonly name: string
  readonly widthCm: number
  readonly heightCm: number
  /** PNG with everything outside the sticker's edge transparent. */
  readonly cutout: Blob
}

/** Where one sticker sits on the lid. */
export interface Placement {
  readonly stickerId: string
  /** Centre of the sticker, from the lid's left edge. */
  readonly xCm: number
  /** Centre of the sticker, from the lid's top edge. */
  readonly yCm: number
  /** Clockwise degrees, from -180 up to but not including 180. */
  readonly angle: number
}

/** How arranging places stickers. */
export interface ArrangeSettings {
  /** Smallest percentage of each sticker that must stay visible. */
  readonly minShowing: number
  /** Largest turn either way, in degrees. */
  readonly maxTilt: number
  readonly keepLogoClear: boolean
  /** Most stickers to put on the lid. */
  readonly useCount: number
}

export interface Layout {
  /** Bottom sticker first. */
  readonly placements: ReadonlyArray<Placement>
  readonly settings: ArrangeSettings
}

export interface PlannerData {
  readonly stickers: ReadonlyArray<Sticker>
  readonly layout: Layout
}

export interface Rect {
  readonly xCm: number
  readonly yCm: number
  readonly widthCm: number
  readonly heightCm: number
}

export interface Lid {
  readonly name: string
  readonly widthCm: number
  readonly heightCm: number
  readonly cornerRadiusCm: number
  readonly logo: Rect
}

export const LID: Lid = {
  name: '14-inch MacBook Pro, Space Black',
  widthCm: 31.26,
  heightCm: 22.12,
  cornerRadiusCm: 0.95,
  logo: { xCm: 13.49, yCm: 7.89, widthCm: 4.3, heightCm: 5.25 },
}

export const MAX_ON_LID = 32
export const DEFAULT_SETTINGS: ArrangeSettings = {
  minShowing: 75,
  maxTilt: 15,
  keepLogoClear: false,
  useCount: MAX_ON_LID,
}

export const MIN_STICKER_CM = 0.5
export const MAX_STICKER_CM = 60

export function createId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
