import type { Sticker } from '../../shared/lib/model.ts'
import { rectangleSilhouette, traceSilhouette } from '../../shared/lib/sticker-art.ts'
import type { Silhouette } from '../../shared/lib/sticker-art.ts'

export interface SilhouetteSource {
  /** The sticker's outline, or its full rectangle until its picture has been read. */
  of: (sticker: Sticker) => Silhouette
  /** Resolves once every picture has been read. Ones that can't be stay rectangles. */
  read: (stickers: ReadonlyArray<Sticker>) => Promise<void>
}

interface Entry {
  silhouette: Silhouette
  readonly reading: Promise<void>
}

export function createSilhouetteSource(): SilhouetteSource {
  const entries = new WeakMap<Sticker, Entry>()

  const entryOf = (sticker: Sticker): Entry => {
    const existing = entries.get(sticker)
    if (existing) {
      return existing
    }
    const entry: Entry = {
      silhouette: rectangleSilhouette(sticker),
      reading: traceSilhouette(sticker).then(
        (traced) => {
          entry.silhouette = traced
        },
        () => undefined,
      ),
    }
    entries.set(sticker, entry)
    return entry
  }

  return {
    of: (sticker) => entryOf(sticker).silhouette,
    read: async (stickers) => {
      await Promise.all(stickers.map((sticker) => entryOf(sticker).reading))
    },
  }
}
