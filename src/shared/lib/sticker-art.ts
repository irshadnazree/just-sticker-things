import { createSurface } from './canvas.ts'
import { toStickerSpace } from './geometry.ts'
import type { Point, SizeCm } from './geometry.ts'
import type { Placement, Sticker } from './model.ts'

const CELLS_PER_CM = 10
const OPAQUE = 127
const MAX_PIXELS_PER_CM = 100
const MAX_SIDE_PX = 1600
const SHADOW_CM = 0.12

/** Which parts of a sticker are solid, in cells of 1 mm. */
export interface Silhouette {
  readonly width: number
  readonly height: number
  /** One byte per cell, row by row: 1 where the sticker is. */
  readonly solid: Uint8Array
}

export interface StickerArt {
  /** The cutout with a soft shadow, `marginCm` wider than the sticker on every side. */
  readonly sprite: OffscreenCanvas
  readonly marginCm: number
}

/** Treats a sticker as a full rectangle, for when its picture hasn't been read or can't be. */
export function rectangleSilhouette({ widthCm, heightCm }: SizeCm): Silhouette {
  const width = Math.max(1, Math.round(widthCm * CELLS_PER_CM))
  const height = Math.max(1, Math.round(heightCm * CELLS_PER_CM))
  return { width, height, solid: new Uint8Array(width * height).fill(1) }
}

export async function traceSilhouette(sticker: Sticker): Promise<Silhouette> {
  const image = await createImageBitmap(sticker.cutout)
  const width = Math.max(1, Math.round(sticker.widthCm * CELLS_PER_CM))
  const height = Math.max(1, Math.round(sticker.heightCm * CELLS_PER_CM))
  const { context } = createSurface(width, height)
  context.drawImage(image, 0, 0, width, height)
  image.close()
  const { data } = context.getImageData(0, 0, width, height)
  const solid = new Uint8Array(width * height)
  for (let cell = 0; cell < solid.length; cell++) {
    solid[cell] = data[cell * 4 + 3] > OPAQUE ? 1 : 0
  }
  return { width, height, solid }
}

function drawSprite(image: ImageBitmap, sticker: Sticker): OffscreenCanvas {
  const longestCm = Math.max(sticker.widthCm, sticker.heightCm)
  const scale = Math.min(
    MAX_PIXELS_PER_CM,
    MAX_SIDE_PX / longestCm,
    Math.max(image.width, image.height) / longestCm,
  )
  const margin = SHADOW_CM * 2 * scale
  const width = sticker.widthCm * scale
  const height = sticker.heightCm * scale
  const { canvas, context } = createSurface(width + margin * 2, height + margin * 2)
  context.shadowColor = 'rgb(0 0 0 / 0.55)'
  context.shadowBlur = SHADOW_CM * scale
  context.shadowOffsetY = SHADOW_CM * 0.25 * scale
  context.drawImage(image, margin, margin, width, height)
  return canvas
}

export async function renderArt(sticker: Sticker): Promise<StickerArt> {
  const image = await createImageBitmap(sticker.cutout)
  try {
    return {
      sprite: drawSprite(image, sticker),
      marginCm: SHADOW_CM * 2,
    }
  } finally {
    image.close()
  }
}

/** Whether a point on the lid touches the solid part of a placed sticker. */
export function touchesSticker(
  point: Point,
  placement: Placement,
  sticker: Sticker,
  silhouette: Silhouette,
): boolean {
  const { x, y } = toStickerSpace(point, placement)
  const column = Math.floor((x / sticker.widthCm + 0.5) * silhouette.width)
  const row = Math.floor((y / sticker.heightCm + 0.5) * silhouette.height)
  if (column < 0 || row < 0 || column >= silhouette.width || row >= silhouette.height) {
    return false
  }
  return silhouette.solid[row * silhouette.width + column] === 1
}

export interface ArtCache {
  get: (sticker: Sticker) => StickerArt | undefined
  /** Renders what is missing and frees the rest. Calls the listener after each sticker is ready. */
  keep: (stickers: ReadonlyArray<Sticker>) => void
}

export function createArtCache(onReady: () => void): ArtCache {
  const entries = new Map<Sticker, StickerArt | 'rendering' | 'broken'>()
  return {
    get(sticker) {
      const art = entries.get(sticker)
      return typeof art === 'object' ? art : undefined
    },
    keep(stickers) {
      const wanted = new Set(stickers)
      for (const sticker of entries.keys()) {
        if (!wanted.has(sticker)) {
          entries.delete(sticker)
        }
      }
      for (const sticker of wanted) {
        if (!entries.has(sticker)) {
          entries.set(sticker, 'rendering')
          renderArt(sticker).then(
            (art) => {
              if (entries.has(sticker)) {
                entries.set(sticker, art)
                onReady()
              }
            },
            () => {
              if (entries.has(sticker)) {
                entries.set(sticker, 'broken')
                onReady()
              }
            },
          )
        }
      }
    },
  }
}
