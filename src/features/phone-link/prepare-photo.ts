import { hasTransparency } from '../../engine/cutout/trim.ts'
import { createSurface } from '../../shared/lib/canvas.ts'

const MAX_SIDE_PX = 3072
const JPEG_QUALITY = 0.9

/**
 * Redraws a photo as a PNG or JPEG small enough to send. This also drops its location and other
 * metadata. Rejects when the browser can't open the photo.
 */
export async function preparePhoto(photo: File): Promise<File> {
  const source = await createImageBitmap(photo)
  try {
    const scale = Math.min(1, MAX_SIDE_PX / Math.max(source.width, source.height))
    const { canvas, context } = createSurface(source.width * scale, source.height * scale)
    context.drawImage(source, 0, 0, canvas.width, canvas.height)
    const isSeeThrough = hasTransparency(context.getImageData(0, 0, canvas.width, canvas.height))
    const picture = await canvas.convertToBlob(
      isSeeThrough ? { type: 'image/png' } : { type: 'image/jpeg', quality: JPEG_QUALITY },
    )
    return new File([picture], photo.name, { type: picture.type })
  } finally {
    source.close()
  }
}
