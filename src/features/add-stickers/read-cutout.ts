import { hasTransparency, visibleBox } from '../../engine/cutout/trim.ts'
import { createSurface } from '../../shared/lib/canvas.ts'

const MAX_SOURCE_PX = 4096
const MAX_CUTOUT_PX = 1600

export interface Cutout {
  readonly picture: Blob
  /** Height divided by width. */
  readonly shape: number
  /** False when the file had a solid background, so the sticker is its whole rectangle. */
  readonly transparent: boolean
}

/** Reads a ready-made cutout, trimming its empty margins. Rejects when the file can't be used. */
export async function readCutout(file: Blob): Promise<Cutout> {
  const source = await createImageBitmap(file)
  try {
    const shrink = Math.min(1, MAX_SOURCE_PX / Math.max(source.width, source.height))
    const full = createSurface(source.width * shrink, source.height * shrink)
    full.context.drawImage(source, 0, 0, full.canvas.width, full.canvas.height)
    const pixels = full.context.getImageData(0, 0, full.canvas.width, full.canvas.height)
    const box = visibleBox(pixels)
    if (!box) {
      throw new Error('The picture is empty')
    }
    const scale = Math.min(1, MAX_CUTOUT_PX / Math.max(box.width, box.height))
    const trimmed = createSurface(box.width * scale, box.height * scale)
    const { width, height } = trimmed.canvas
    trimmed.context.drawImage(full.canvas, box.x, box.y, box.width, box.height, 0, 0, width, height)
    return {
      picture: await trimmed.canvas.convertToBlob({ type: 'image/png' }),
      shape: box.height / box.width,
      transparent: hasTransparency(pixels),
    }
  } finally {
    source.close()
  }
}
