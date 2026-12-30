import { clamp, normalizeAngle } from './geometry.ts'
import { DEFAULT_SETTINGS, MAX_ON_LID } from './model.ts'
import type { ArrangeSettings, Layout, Placement, Sticker } from './model.ts'

/** Raise when stored data changes in a way older code would misread. New optional fields don't need it. */
export const SCHEMA_VERSION = 1

export const NEWER_DATA_ERROR = 'NewerDataError'

/** The browser holds data written by a newer release, which this one must not overwrite. */
export class NewerDataError extends Error {
  constructor() {
    super('Stored data was written by a newer version')
    this.name = NEWER_DATA_ERROR
  }
}

type Fields = Record<string, unknown>

function isFields(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const isBlob = (value: unknown): value is Blob =>
  ['[object Blob]', '[object File]'].includes(Object.prototype.toString.call(value))
const isFiniteNumber = (value: unknown): value is number => Number.isFinite(value)
const isLength = (value: unknown): value is number => isFiniteNumber(value) && value > 0

function requireKnownVersion(value: Fields) {
  if (isFiniteNumber(value.version) && value.version > SCHEMA_VERSION) {
    throw new NewerDataError()
  }
}

/** Returns `null` for anything that isn't a usable sticker. */
export function parseSticker(value: unknown): Sticker | null {
  if (!isFields(value)) {
    return null
  }
  requireKnownVersion(value)
  const { id, name, widthCm, heightCm, cutout } = value
  if (typeof id !== 'string' || typeof name !== 'string' || !isBlob(cutout)) {
    return null
  }
  return isLength(widthCm) && isLength(heightCm) ? { id, name, widthCm, heightCm, cutout } : null
}

function parsePlacement(value: unknown): Placement | null {
  if (!isFields(value)) {
    return null
  }
  const { stickerId, xCm, yCm, angle } = value
  if (typeof stickerId !== 'string' || !isFiniteNumber(xCm) || !isFiniteNumber(yCm)) {
    return null
  }
  return { stickerId, xCm, yCm, angle: isFiniteNumber(angle) ? normalizeAngle(angle) : 0 }
}

const within = (value: unknown, min: number, max: number, fallback: number) =>
  isFiniteNumber(value) ? clamp(value, min, max) : fallback

function parseSettings(value: unknown): ArrangeSettings {
  const { minShowing, maxTilt, keepLogoClear, useCount } = isFields(value) ? value : {}
  return {
    minShowing: within(minShowing, 50, 100, DEFAULT_SETTINGS.minShowing),
    maxTilt: within(maxTilt, 0, 180, DEFAULT_SETTINGS.maxTilt),
    keepLogoClear: keepLogoClear === true,
    useCount: Math.round(within(useCount, 1, MAX_ON_LID, DEFAULT_SETTINGS.useCount)),
  }
}

/** Sorts stickers into the order stored beside the layout. Ones it doesn't list go last. */
export function inStoredOrder(stickers: ReadonlyArray<Sticker>, layout: unknown): Array<Sticker> {
  const order = isFields(layout) && Array.isArray(layout.stickerOrder) ? layout.stickerOrder : []
  const rank = new Map<unknown, number>(order.map((id: unknown, index) => [id, index]))
  const rankOf = ({ id }: Sticker) => rank.get(id) ?? rank.size
  return stickers.toSorted((a, b) => rankOf(a) - rankOf(b))
}

/** Reads a stored layout, dropping repeats, unknown stickers and anything past the lid's limit. */
export function parseLayout(value: unknown, stickerIds: ReadonlySet<string>): Layout {
  if (!isFields(value)) {
    return { placements: [], settings: DEFAULT_SETTINGS }
  }
  requireKnownVersion(value)
  const placements = new Map<string, Placement>()
  for (const entry of Array.isArray(value.placements) ? value.placements : []) {
    const placement = parsePlacement(entry)
    if (placement && stickerIds.has(placement.stickerId) && !placements.has(placement.stickerId)) {
      placements.set(placement.stickerId, placement)
    }
  }
  return {
    placements: [...placements.values()].slice(0, MAX_ON_LID),
    settings: parseSettings(value.settings),
  }
}
