import { toStickerSpace } from '../../shared/lib/geometry.ts'
import type { Point } from '../../shared/lib/geometry.ts'
import type { Placement, Sticker } from '../../shared/lib/model.ts'
import type { Placements } from '../../shared/lib/placements.ts'
import { createArtCache, touchesSticker } from '../../shared/lib/sticker-art.ts'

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
    const silhouette = art.get(sticker)?.silhouette
    if (!silhouette || touchesSticker(point, placement, sticker, silhouette)) {
      return sticker.id
    }
    byBox ??= sticker.id
  }
  return byBox
}
