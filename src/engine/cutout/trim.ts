export type Pixels = Pick<ImageData, 'data' | 'width' | 'height'>

export interface PixelBox {
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

const VISIBLE_ALPHA = 24

/** Finds the smallest box holding every visible pixel, or `null` when the picture is empty. */
export function visibleBox({ data, width, height }: Pixels): PixelBox | null {
  let left = width
  let right = -1
  let top = height
  let bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] >= VISIBLE_ALPHA) {
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = y
      }
    }
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}

/** Whether any pixel lets the background through. */
export function hasTransparency({ data }: Pixels): boolean {
  for (let alpha = 3; alpha < data.length; alpha += 4) {
    if (data[alpha] < VISIBLE_ALPHA) {
      return true
    }
  }
  return false
}
