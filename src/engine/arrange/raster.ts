import { normalizeAngle, toRadians } from '../../shared/lib/geometry.ts'
import type { Silhouette } from '../../shared/lib/sticker-art.ts'

/** Cells are 2 mm wide, half as fine as a silhouette's. */
export const CELLS_PER_CM = 5
const FINE_PER_CELL = 2
/** Angles are arranged in steps of this many degrees. */
export const ANGLE_STEP = 5
const EDGE_WEIGHT = 0.25
const MIDDLE_WEIGHT = 1.75

/** A turned sticker as grid cells, counted from its centre. */
export interface Raster {
  /** Cell offsets from the centre, one entry per solid cell. */
  readonly dx: Int16Array
  readonly dy: Int16Array
  /** How much covering each cell matters: least at the edge, most in the middle. */
  readonly weights: Float32Array
  readonly totalWeight: number
  readonly count: number
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
  /** Weight of the cell at an offset inside the box; 0 where the sticker isn't solid. */
  readonly weightAt: (dx: number, dy: number) => number
}

function weighByDepth({ width, height, solid }: Silhouette): Float32Array {
  const depth = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = y * width + x
      if (solid[cell]) {
        const before = x > 0 && y > 0 ? Math.min(depth[cell - 1], depth[cell - width]) : 0
        depth[cell] = before + 1
      }
    }
  }
  let deepest = 1
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const cell = y * width + x
      if (solid[cell]) {
        const right = x < width - 1 ? depth[cell + 1] : 0
        const below = y < height - 1 ? depth[cell + width] : 0
        depth[cell] = Math.min(depth[cell], right + 1, below + 1)
        deepest = Math.max(deepest, depth[cell])
      }
    }
  }
  return depth.map((value) => (value > 0 ? EDGE_WEIGHT + (MIDDLE_WEIGHT * value) / deepest : 0))
}

const reach = (across: number, along: number) =>
  Math.ceil((Math.abs(across) + Math.abs(along)) / FINE_PER_CELL / 2) + 1

function turn(silhouette: Silhouette, weights: Float32Array, angle: number): Raster {
  const { width, height } = silhouette
  const cos = Math.cos(toRadians(angle))
  const sin = Math.sin(toRadians(angle))
  const halfWidth = reach(width * cos, height * sin)
  const halfHeight = reach(width * sin, height * cos)
  const columns = halfWidth * 2 + 1
  const grid = new Float32Array(columns * (halfHeight * 2 + 1))
  const cells: Array<{ x: number; y: number; weight: number }> = []
  for (let y = -halfHeight; y <= halfHeight; y++) {
    for (let x = -halfWidth; x <= halfWidth; x++) {
      const u = Math.round((x * cos + y * sin) * FINE_PER_CELL + width / 2 - 0.5)
      const v = Math.round((y * cos - x * sin) * FINE_PER_CELL + height / 2 - 0.5)
      const weight = u < 0 || v < 0 || u >= width || v >= height ? 0 : weights[v * width + u]
      if (weight > 0) {
        cells.push({ x, y, weight })
      }
    }
  }
  if (cells.length === 0) {
    cells.push({ x: 0, y: 0, weight: 1 })
  }
  let left = halfWidth
  let right = -halfWidth
  let top = halfHeight
  let bottom = -halfHeight
  let totalWeight = 0
  for (const { x, y, weight } of cells) {
    grid[(y + halfHeight) * columns + x + halfWidth] = weight
    totalWeight += weight
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  return {
    dx: Int16Array.from(cells, ({ x }) => x),
    dy: Int16Array.from(cells, ({ y }) => y),
    weights: Float32Array.from(cells, ({ weight }) => weight),
    totalWeight,
    count: cells.length,
    left,
    right,
    top,
    bottom,
    weightAt: (dx, dy) => grid[(dy + halfHeight) * columns + dx + halfWidth],
  }
}

interface Turns {
  readonly weights: Float32Array
  readonly byAngle: Map<number, Raster>
}

const known = new WeakMap<Silhouette, Turns>()

/** Turns a silhouette into cells, at the nearest `ANGLE_STEP`. Remembers every angle it has made. */
export function rasterise(silhouette: Silhouette, angle: number): Raster {
  const step = normalizeAngle(Math.round(angle / ANGLE_STEP) * ANGLE_STEP)
  const turns: Turns = known.get(silhouette) ?? {
    weights: weighByDepth(silhouette),
    byAngle: new Map(),
  }
  known.set(silhouette, turns)
  const raster = turns.byAngle.get(step) ?? turn(silhouette, turns.weights, step)
  turns.byAngle.set(step, raster)
  return raster
}
