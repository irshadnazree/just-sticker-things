import { toRadians } from './geometry.ts'
import type { Lid, Placement, Rect, Sticker } from './model.ts'
import type { StickerArt } from './sticker-art.ts'

export type Paint = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

const LID_TOP = '#3d3d42'
const LID_BOTTOM = '#2b2b2f'
const LID_EDGE = 'rgb(255 255 255 / 0.16)'
const LOGO_FILL = '#111113'
const LOGO = {
  left: 2.2,
  width: 19.6,
  height: 24,
  path: 'M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701',
}

/** Draws the empty lid. The context must already be scaled to centimetres, with the lid's corner at 0, 0. */
export function paintLid(paint: Paint, lid: Lid) {
  const { widthCm, heightCm, cornerRadiusCm } = lid
  const metal = paint.createLinearGradient(0, 0, widthCm * 0.4, heightCm)
  metal.addColorStop(0, LID_TOP)
  metal.addColorStop(1, LID_BOTTOM)
  paint.fillStyle = metal
  paint.beginPath()
  paint.roundRect(0, 0, widthCm, heightCm, cornerRadiusCm)
  paint.fill()
  paint.strokeStyle = LID_EDGE
  paint.lineWidth = 0.05
  paint.beginPath()
  paint.roundRect(0.025, 0.025, widthCm - 0.05, heightCm - 0.05, cornerRadiusCm - 0.025)
  paint.stroke()
  fillLogo(paint, lid.logo, LOGO_FILL)
}

/** Fills Apple's logo, stretched to fit `logo`, with its leaf at the top. */
export function fillLogo(paint: Paint, logo: Rect, style: string) {
  paint.save()
  paint.translate(logo.xCm, logo.yCm)
  paint.scale(logo.widthCm / LOGO.width, logo.heightCm / LOGO.height)
  paint.translate(-LOGO.left, 0)
  paint.fillStyle = style
  // oxlint-disable-next-line unicorn/no-array-fill-with-reference-type -- this is a canvas, not an array
  paint.fill(new Path2D(LOGO.path))
  paint.restore()
}

/** Runs `draw` with the origin at the sticker's centre and its turn applied. */
export function withPlacement(paint: Paint, placement: Placement, draw: () => void) {
  paint.save()
  paint.translate(placement.xCm, placement.yCm)
  paint.rotate(toRadians(placement.angle))
  draw()
  paint.restore()
}

export function paintSticker(
  paint: Paint,
  placement: Placement,
  sticker: Sticker,
  { sprite, marginCm }: StickerArt,
) {
  const width = sticker.widthCm + marginCm * 2
  const height = sticker.heightCm + marginCm * 2
  withPlacement(paint, placement, () => {
    paint.drawImage(sprite, -width / 2, -height / 2, width, height)
  })
}
