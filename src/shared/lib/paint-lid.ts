import { toRadians } from './geometry.ts'
import type { Lid, Placement, Rect, Sticker } from './model.ts'
import type { StickerArt } from './sticker-art.ts'

export type Paint = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

const LID_TOP = '#3d3d42'
const LID_BOTTOM = '#2b2b2f'
const LID_EDGE = 'rgb(255 255 255 / 0.16)'
const LOGO_FILL = 'rgb(0 0 0 / 0.28)'
const LOGO_EDGE = 'rgb(255 255 255 / 0.22)'
const LOGO_TEXT = 'rgb(255 255 255 / 0.5)'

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
  paintLogo(paint, lid.logo)
}

/** Marks where the laptop's logo is. */
export function paintLogo(paint: Paint, logo: Rect) {
  paint.fillStyle = LOGO_FILL
  paint.strokeStyle = LOGO_EDGE
  paint.lineWidth = 0.05
  paint.beginPath()
  paint.roundRect(logo.xCm, logo.yCm, logo.widthCm, logo.heightCm, 0.6)
  paint.fill()
  paint.stroke()
  paint.fillStyle = LOGO_TEXT
  paint.font = '600 0.8px system-ui, sans-serif'
  paint.textAlign = 'center'
  paint.textBaseline = 'middle'
  paint.fillText('Logo', logo.xCm + logo.widthCm / 2, logo.yCm + logo.heightCm / 2)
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
