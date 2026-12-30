import { toStickerSpace } from '../../shared/lib/geometry.ts'
import type { Point } from '../../shared/lib/geometry.ts'
import type { Placement, Sticker } from '../../shared/lib/model.ts'
import type { Placements } from '../../shared/lib/placements.ts'
import { createArtCache, touchesSticker } from '../../shared/lib/sticker-art.ts'
import { createSilhouetteSource } from './silhouettes.ts'

/** Outlines of the person's stickers, shared by everything that needs their shape. */
export const silhouettes = createSilhouetteSource()

const listeners = new Set<() => void>()

/** Rendered pictures of the stickers on the lid, shared by everything that draws them. */
export const art = createArtCache(() => {
  for (const listener of listeners) {
    listener()
  }
})

export function onArtReady(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function insideBox(point: Point, placement: Placement, sticker: Sticker): boolean {
  const { x, y } = toStickerSpace(point, placement)
  return Math.abs(x) <= sticker.widthCm / 2 && Math.abs(y) <= sticker.heightCm / 2
}

/**
 * Finds the topmost sticker under a point. A press that misses every solid part still finds a
 * sticker by its box, so ones with thin or separate parts can be picked up.
 */
export function stickerAt(
  point: Point,
  placements: Placements,
  stickers: ReadonlyMap<string, Sticker>,
): string | null {
  let byBox: string | null = null
  for (const placement of placements.toReversed()) {
    const sticker = stickers.get(placement.stickerId)
    if (!sticker || !insideBox(point, placement, sticker)) {
      continue
    }
    if (touchesSticker(point, placement, sticker, silhouettes.of(sticker))) {
      return sticker.id
    }
    byBox ??= sticker.id
  }
  return byBox
}
