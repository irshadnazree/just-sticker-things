/** One physical sticker the person owns. The cutout's transparent margins are already trimmed off. */
export interface Sticker {
  readonly id: string
  readonly name: string
  readonly widthCm: number
  readonly heightCm: number
  /** PNG with everything outside the sticker's edge transparent. */
  readonly cutout: Blob
  /** Group it sits with, or `null` when it is on its own. */
  readonly groupId: string | null
}

/** Stickers that should sit together. */
export interface Group {
  readonly id: string
  readonly name: string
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
  /** Arranging never moves a pinned sticker. */
  readonly pinned: boolean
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
  readonly keepGroupsTogether: boolean
  /** Whether a dropped sticker is pinned, so the others make way for it. */
  readonly pinOnDrop: boolean
}

/** What undo and redo step through. */
export interface Arrangement {
  /** Bottom sticker first. */
  readonly placements: ReadonlyArray<Placement>
  readonly emptySpots: ReadonlyArray<EmptySpot>
}

export interface Layout extends Arrangement {
  readonly groups: ReadonlyArray<Group>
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

/** A part of the lid that arranging keeps free of stickers. */
export interface EmptySpot extends Rect {
  readonly id: string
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
  keepGroupsTogether: true,
  pinOnDrop: true,
}
export const NOTHING_ON_LID: Arrangement = { placements: [], emptySpots: [] }
export const MIN_SPOT_CM = 1.5

export const MIN_STICKER_CM = 0.5
export const MAX_STICKER_CM = 60

export function createId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}
