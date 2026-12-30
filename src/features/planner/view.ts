import { clamp } from '../../shared/lib/geometry.ts'
import type { Point } from '../../shared/lib/geometry.ts'
import { LID } from '../../shared/lib/model.ts'

export interface Viewport {
  readonly width: number
  readonly height: number
}

/** What part of the lid is on screen, independent of the viewport's size. */
export interface View {
  /** 1 shows the whole lid. */
  readonly zoom: number
  /** Point of the lid at the middle of the viewport, in cm. */
  readonly centre: Point
}

/** Turns lid centimetres into viewport pixels: `pixel = cm * scale + offset`. */
export interface Projection {
  readonly scale: number
  readonly x: number
  readonly y: number
}

export const MIN_ZOOM = 1
export const MAX_ZOOM = 5
const ZOOM_STEP = 1.5
const PADDING_PX = 14

export const WHOLE_LID: View = { zoom: 1, centre: { x: LID.widthCm / 2, y: LID.heightCm / 2 } }

function fitScale({ width, height }: Viewport): number {
  return Math.max(
    1,
    Math.min((width - PADDING_PX * 2) / LID.widthCm, (height - PADDING_PX * 2) / LID.heightCm),
  )
}

/** Keeps the lid filling the viewport where it can, and centred where it can't. */
export function keepInView({ zoom, centre }: View, viewport: Viewport): View {
  const kept = clamp(zoom, MIN_ZOOM, MAX_ZOOM)
  const scale = fitScale(viewport) * kept
  const axis = (at: number, lidLength: number, viewportLength: number) => {
    const half = (viewportLength / 2 - PADDING_PX) / scale
    return half * 2 >= lidLength ? lidLength / 2 : clamp(at, half, lidLength - half)
  }
  return {
    zoom: kept,
    centre: {
      x: axis(centre.x, LID.widthCm, viewport.width),
      y: axis(centre.y, LID.heightCm, viewport.height),
    },
  }
}

export function project(view: View, viewport: Viewport): Projection {
  const { zoom, centre } = keepInView(view, viewport)
  const scale = fitScale(viewport) * zoom
  return {
    scale,
    x: viewport.width / 2 - centre.x * scale,
    y: viewport.height / 2 - centre.y * scale,
  }
}

export function toLid(pixel: Point, { scale, x, y }: Projection): Point {
  return { x: (pixel.x - x) / scale, y: (pixel.y - y) / scale }
}

/** Zooms so the point of the lid under `anchor` (viewport pixels) stays under it. */
export function zoomAt(view: View, viewport: Viewport, factor: number, anchor: Point): View {
  const held = toLid(anchor, project(view, viewport))
  const zoom = clamp(view.zoom * factor, MIN_ZOOM, MAX_ZOOM)
  const scale = fitScale(viewport) * zoom
  return keepInView(
    {
      zoom,
      centre: {
        x: held.x - (anchor.x - viewport.width / 2) / scale,
        y: held.y - (anchor.y - viewport.height / 2) / scale,
      },
    },
    viewport,
  )
}

export function stepZoom(view: View, viewport: Viewport, direction: 1 | -1): View {
  return zoomAt(view, viewport, ZOOM_STEP ** direction, {
    x: viewport.width / 2,
    y: viewport.height / 2,
  })
}

export function panBy(view: View, viewport: Viewport, pixels: Point): View {
  const { scale } = project(view, viewport)
  const { zoom, centre } = keepInView(view, viewport)
  return keepInView(
    { zoom, centre: { x: centre.x - pixels.x / scale, y: centre.y - pixels.y / scale } },
    viewport,
  )
}
