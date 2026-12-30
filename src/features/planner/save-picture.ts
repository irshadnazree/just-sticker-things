import { createSurface } from '../../shared/lib/canvas.ts'
import { download } from '../../shared/lib/download.ts'
import { LID } from '../../shared/lib/model.ts'
import type { Sticker } from '../../shared/lib/model.ts'
import { paintLid, paintSticker } from '../../shared/lib/paint-lid.ts'
import type { Placements } from '../../shared/lib/placements.ts'
import { renderArt } from '../../shared/lib/sticker-art.ts'
import { art } from './art.ts'
import { paintNumbers } from './overlay.ts'

const PICTURE_WIDTH_PX = 2400
const PICTURE_NAME = 'laptop-stickers.png'

interface Picture {
  placements: Placements
  stickers: ReadonlyArray<Sticker>
  withNumbers: boolean
}

/** Draws the lid 2400 pixels wide, without pins, empty spots or the selection. */
export async function renderPicture({ placements, stickers, withNumbers }: Picture): Promise<Blob> {
  const scale = PICTURE_WIDTH_PX / LID.widthCm
  const byId = new Map(stickers.map((sticker) => [sticker.id, sticker]))
  const { canvas, context } = createSurface(PICTURE_WIDTH_PX, LID.heightCm * scale)
  const ready = await Promise.all(
    placements.flatMap((placement) => {
      const sticker = byId.get(placement.stickerId)
      return sticker
        ? [
            Promise.resolve(art.get(sticker) ?? renderArt(sticker)).then((picture) => ({
              placement,
              sticker,
              picture,
            })),
          ]
        : []
    }),
  )
  context.scale(scale, scale)
  paintLid(context, LID)
  for (const { placement, sticker, picture } of ready) {
    paintSticker(context, placement, sticker, picture)
  }
  if (withNumbers) {
    paintNumbers(context, placements, scale)
  }
  return canvas.convertToBlob({ type: 'image/png' })
}

export async function savePicture(picture: Picture): Promise<void> {
  download(await renderPicture(picture), PICTURE_NAME)
}
