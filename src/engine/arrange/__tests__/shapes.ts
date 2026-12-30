import type { Silhouette } from '../../../shared/lib/sticker-art.ts'

const CELLS_PER_CM = 10

export function box(widthCm: number, heightCm: number): Silhouette {
  const width = widthCm * CELLS_PER_CM
  const height = heightCm * CELLS_PER_CM
  return { width, height, solid: new Uint8Array(width * height).fill(1) }
}

export function disc(diameterCm: number): Silhouette {
  const size = diameterCm * CELLS_PER_CM
  const solid = new Uint8Array(size * size)
  const middle = (size - 1) / 2
  for (let cell = 0; cell < solid.length; cell++) {
    const x = (cell % size) - middle
    const y = Math.floor(cell / size) - middle
    solid[cell] = x * x + y * y <= (size / 2) ** 2 ? 1 : 0
  }
  return { width: size, height: size, solid }
}

export function seeded(seed: number): () => number {
  let state = seed
  return () => {
    state = (state + 0x6d_2b_79_f5) | 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32
  }
}

export const at = (stickerId: string, xCm: number, yCm: number, angle = 0) => ({
  stickerId,
  xCm,
  yCm,
  angle,
  pinned: false,
})
