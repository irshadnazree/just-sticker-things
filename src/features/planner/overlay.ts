import { clamp, toRadians } from '../../shared/lib/geometry.ts'
import type { Point, SizeCm } from '../../shared/lib/geometry.ts'
import type { Placement } from '../../shared/lib/model.ts'
import { withPlacement } from '../../shared/lib/paint-lid.ts'
import type { Paint } from '../../shared/lib/paint-lid.ts'
import { toLid } from './view.ts'
import type { Projection, Viewport } from './view.ts'

const HANDLE_RADIUS_PX = 8
const HANDLE_REACH_PX = 22
const HANDLE_GAP_PX = 18
const OUTLINE_PX = 2

const SELECTED = '#c5e98a'
const BURIED = '#ff5a4d'
const SELECTED_INK = '#1e1a41'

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
  paint.fillStyle = SELECTED
  paint.strokeStyle = SELECTED_INK
  paint.beginPath()
  paint.arc(handle.x, handle.y, HANDLE_RADIUS_PX / scale, 0, Math.PI * 2)
  paint.fill()
  paint.stroke()
}
