import { formatCm } from '../../shared/lib/format-cm.ts'
import { clamp, toRadians } from '../../shared/lib/geometry.ts'
import type { Point, SizeCm } from '../../shared/lib/geometry.ts'
import type { EmptySpot, Placement } from '../../shared/lib/model.ts'
import { withPlacement } from '../../shared/lib/paint-lid.ts'
import type { Paint } from '../../shared/lib/paint-lid.ts'
import type { Placements } from '../../shared/lib/placements.ts'
import { toLid } from './view.ts'
import type { Projection, Viewport } from './view.ts'

const HANDLE_RADIUS_PX = 8
const HANDLE_REACH_PX = 22
const HANDLE_GAP_PX = 18
const OUTLINE_PX = 2

const SELECTED = '#c5e98a'
const BURIED = '#ff5a4d'
const SELECTED_INK = '#1e1a41'
const PIN = '#e0301e'
const PIN_EDGE = '#ffffff'
const PIN_RADIUS_PX = 5
const PIN_RADIUS_CM = 0.28
const NUMBER_FILL = '#ffffff'
const NUMBER_INK = '#16161a'
const NUMBER_RADIUS_CM = 0.62
const NUMBER_RADIUS_PX = 9
const SPOT_FILL = 'rgb(255 255 255 / 0.14)'
const SPOT_EDGE = 'rgb(255 255 255 / 0.85)'
const SPOT_RADIUS_CM = 0.35
const SPOT_TEXT_PX = 13

/** Where the turning handle sits: above the sticker, or below it when there is no room above. */
export function handlePoint(
  placement: Placement,
  size: SizeCm,
  projection: Projection,
  viewport: Viewport,
): Point {
  const edge = HANDLE_RADIUS_PX + 2
  const min = toLid({ x: edge, y: edge }, projection)
  const max = toLid({ x: viewport.width - edge, y: viewport.height - edge }, projection)
  const reach = size.heightCm / 2 + HANDLE_GAP_PX / projection.scale
  const turn = toRadians(placement.angle)
  const at = (distance: number) => ({
    x: placement.xCm + Math.sin(turn) * distance,
    y: placement.yCm - Math.cos(turn) * distance,
  })
  const inView = ({ x, y }: Point) => x >= min.x && x <= max.x && y >= min.y && y <= max.y
  const above = at(reach)
  const spot = [above, at(-reach)].find(inView) ?? above
  return { x: clamp(spot.x, min.x, max.x), y: clamp(spot.y, min.y, max.y) }
}

export function touchesHandle(point: Point, handle: Point, { scale }: Projection): boolean {
  return Math.hypot(point.x - handle.x, point.y - handle.y) * scale <= HANDLE_REACH_PX
}

/** Outlines a sticker that would show too little. */
export function paintBuried(
  paint: Paint,
  placement: Placement,
  size: SizeCm,
  { scale }: Projection,
) {
  paint.strokeStyle = BURIED
  paint.lineWidth = (OUTLINE_PX + 1) / scale
  withPlacement(paint, placement, () => {
    paint.setLineDash([8 / scale, 5 / scale])
    paint.strokeRect(-size.widthCm / 2, -size.heightCm / 2, size.widthCm, size.heightCm)
  })
}

function paintHandle(paint: Paint, { x, y }: Point, scale: number) {
  paint.fillStyle = SELECTED
  paint.strokeStyle = SELECTED_INK
  paint.lineWidth = OUTLINE_PX / scale
  paint.beginPath()
  paint.arc(x, y, HANDLE_RADIUS_PX / scale, 0, Math.PI * 2)
  paint.fill()
  paint.stroke()
}

export function paintSelection(
  paint: Paint,
  placement: Placement,
  size: SizeCm,
  handle: Point,
  { scale }: Projection,
) {
  paint.strokeStyle = SELECTED
  paint.lineWidth = OUTLINE_PX / scale
  withPlacement(paint, placement, () => {
    paint.strokeRect(-size.widthCm / 2, -size.heightCm / 2, size.widthCm, size.heightCm)
  })
  paintHandle(paint, handle, scale)
}

/** Marks a sticker that stays where it is. */
export function paintPin(paint: Paint, { xCm, yCm }: Placement, { scale }: Projection) {
  const radius = Math.max(PIN_RADIUS_CM, PIN_RADIUS_PX / scale)
  paint.fillStyle = PIN
  paint.strokeStyle = PIN_EDGE
  paint.lineWidth = radius * 0.3
  paint.beginPath()
  paint.arc(xCm, yCm, radius, 0, Math.PI * 2)
  paint.fill()
  paint.stroke()
}

/** Numbers the stickers in the order to stick them on. `scale` is in pixels per centimetre. */
export function paintNumbers(paint: Paint, placements: Placements, scale: number) {
  const radius = Math.max(NUMBER_RADIUS_CM, NUMBER_RADIUS_PX / scale)
  paint.save()
  paint.font = `700 ${radius * 1.15}px system-ui, sans-serif`
  paint.textAlign = 'center'
  paint.textBaseline = 'middle'
  paint.strokeStyle = NUMBER_INK
  paint.lineWidth = radius * 0.12
  for (const [index, { xCm, yCm }] of placements.entries()) {
    paint.fillStyle = NUMBER_FILL
    paint.beginPath()
    paint.arc(xCm, yCm, radius, 0, Math.PI * 2)
    paint.fill()
    paint.stroke()
    paint.fillStyle = NUMBER_INK
    paint.fillText(String(index + 1), xCm, yCm + radius * 0.06)
  }
  paint.restore()
}

export const spotCorner = ({ xCm, yCm, widthCm, heightCm }: EmptySpot): Point => ({
  x: xCm + widthCm,
  y: yCm + heightCm,
})

/** Outlines an empty spot with its size, and a corner to resize it by when it is selected. */
export function paintSpot(
  paint: Paint,
  spot: EmptySpot,
  isSelected: boolean,
  { scale }: Projection,
) {
  const { xCm, yCm, widthCm, heightCm } = spot
  paint.save()
  paint.fillStyle = SPOT_FILL
  paint.strokeStyle = isSelected ? SELECTED : SPOT_EDGE
  paint.lineWidth = OUTLINE_PX / scale
  paint.setLineDash([8 / scale, 6 / scale])
  paint.beginPath()
  paint.roundRect(xCm, yCm, widthCm, heightCm, SPOT_RADIUS_CM)
  paint.fill()
  paint.stroke()
  paint.fillStyle = PIN_EDGE
  paint.font = `600 ${Math.min(SPOT_TEXT_PX / scale, widthCm / 5.5)}px system-ui, sans-serif`
  paint.textAlign = 'center'
  paint.textBaseline = 'middle'
  paint.fillText(
    `${formatCm(widthCm)} × ${formatCm(heightCm)}`,
    xCm + widthCm / 2,
    yCm + heightCm / 2,
  )
  paint.restore()
  if (isSelected) {
    paintHandle(paint, spotCorner(spot), scale)
  }
}
