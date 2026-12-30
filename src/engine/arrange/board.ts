import { clamp } from '../../shared/lib/geometry.ts'
import type { Point } from '../../shared/lib/geometry.ts'
import { LID } from '../../shared/lib/model.ts'
import type { Placement, Rect } from '../../shared/lib/model.ts'
import type { Placements } from '../../shared/lib/placements.ts'
import type { Silhouette } from '../../shared/lib/sticker-art.ts'
import { CELLS_PER_CM, rasterise } from './raster.ts'
import type { Raster } from './raster.ts'

export const COLUMNS = Math.floor(LID.widthCm * CELLS_PER_CM)
export const ROWS = Math.floor(LID.heightCm * CELLS_PER_CM)
const CLEARANCE_CM = 0.1
const TOLERATED_CELLS = 2

/** What a layout has to respect. */
export interface Rules {
  /** Largest share of a sticker, from 0 to 1, that others may cover. */
  readonly maxHidden: number
  /** One byte per cell: 1 where stickers must not go. */
  readonly forbidden: Uint8Array
}

export type Silhouettes = ReadonlyMap<string, Silhouette>

/** Marks the lid's rounded corners and every rectangle to keep clear. */
export function forbiddenCells(keepClear: ReadonlyArray<Rect>): Uint8Array {
  const cells = new Uint8Array(COLUMNS * ROWS)
  const radius = LID.cornerRadiusCm * CELLS_PER_CM
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      const intoX = Math.max(radius - column, column - (COLUMNS - 1 - radius), 0)
      const intoY = Math.max(radius - row, row - (ROWS - 1 - radius), 0)
      const x = (column + 0.5) / CELLS_PER_CM
      const y = (row + 0.5) / CELLS_PER_CM
      const keptClear = keepClear.some(
        ({ xCm, yCm, widthCm, heightCm }) =>
          x > xCm - CLEARANCE_CM &&
          y > yCm - CLEARANCE_CM &&
          x < xCm + widthCm + CLEARANCE_CM &&
          y < yCm + heightCm + CLEARANCE_CM,
      )
      if (keptClear || intoX * intoX + intoY * intoY > radius * radius) {
        cells[row * COLUMNS + column] = 1
      }
    }
  }
  return cells
}

/** Where a sticker sits on the grid. Mutable, because arranging moves it many thousands of times. */
export interface Piece {
  readonly placement: Placement
  readonly silhouette: Silhouette
  /** Grid cell the placement itself falls in. */
  readonly home: Readonly<Point>
  raster: Raster
  angle: number
  x: number
  y: number
  hiddenCells: number
  hiddenWeight: number
  forbiddenCells: number
}

export type Spot = Pick<Piece, 'x' | 'y' | 'angle' | 'raster'>

export const spotOf = ({ x, y, angle, raster }: Piece): Spot => ({ x, y, angle, raster })

const clampAxis = (at: number, before: number, after: number, length: number) =>
  after - before + 1 > length
    ? Math.round((length - 1 - before - after) / 2)
    : clamp(at, -before, length - 1 - after)

function toPiece(placement: Placement, silhouettes: Silhouettes): Piece {
  const silhouette = silhouettes.get(placement.stickerId)
  if (!silhouette) {
    throw new Error(`No silhouette for sticker ${placement.stickerId}`)
  }
  const home = {
    x: Math.round(placement.xCm * CELLS_PER_CM - 0.5),
    y: Math.round(placement.yCm * CELLS_PER_CM - 0.5),
  }
  const piece = {
    placement,
    silhouette,
    home,
    raster: rasterise(silhouette, placement.angle),
    angle: placement.angle,
    ...home,
    hiddenCells: 0,
    hiddenWeight: 0,
    forbiddenCells: 0,
  }
  keepOnBoard(piece)
  return piece
}

/** Moves a piece that is off the board the shortest way back onto it. */
export function keepOnBoard(piece: Pick<Piece, 'x' | 'y' | 'raster'>) {
  const { left, right, top, bottom } = piece.raster
  piece.x = clampAxis(piece.x, left, right, COLUMNS)
  piece.y = clampAxis(piece.y, top, bottom, ROWS)
}

/**
 * The lid as a grid that knows exactly which sticker covers which. Every cell holds one bit per
 * sticker, lowest sticker in the lowest bit, so it holds at most 32 stickers.
 */
export class Board {
  readonly pieces: ReadonlyArray<Piece>
  readonly #stacks = new Int32Array(COLUMNS * ROWS)
  readonly #rules: Rules

  /** Takes placements bottom sticker first. */
  constructor(placements: Placements, silhouettes: Silhouettes, rules: Rules) {
    this.#rules = rules
    this.pieces = placements.map((placement) => toPiece(placement, silhouettes))
    this.pieces.forEach((_, index) => this.#stamp(index, 1))
  }

  /** Lifts pieces, lets `change` alter them, and puts them back where they then belong. */
  move(indexes: ReadonlyArray<number>, change: () => void) {
    for (const index of indexes) {
      this.#stamp(index, -1)
    }
    change()
    for (const index of indexes) {
      this.#stamp(index, 1)
    }
  }

  /** Share of a sticker that others cover, from 0 to 1. */
  hidden(index: number): number {
    const { hiddenCells, raster } = this.pieces[index]
    return hiddenCells / raster.count
  }

  isBuried(index: number, maxHidden = this.#rules.maxHidden): boolean {
    return this.hidden(index) > maxHidden + 1e-9
  }

  /** Whether a sticker lies on a part of the lid to keep clear, or hangs over the edge. */
  isMisplaced(index: number): boolean {
    return this.pieces[index].forbiddenCells > TOLERATED_CELLS
  }

  /** Gives back the very same placement for a sticker that hasn't left its place. */
  placementOf(index: number): Placement {
    const { placement, x, y, angle, home } = this.pieces[index]
    if (placement.pinned || (x === home.x && y === home.y && angle === placement.angle)) {
      return placement
    }
    return {
      ...placement,
      xCm: (x + 0.5) / CELLS_PER_CM,
      yCm: (y + 0.5) / CELLS_PER_CM,
      angle,
    }
  }

  #stamp(index: number, sign: 1 | -1) {
    const piece = this.pieces[index]
    const { raster, x, y } = piece
    const { dx, dy, weights, count } = raster
    const { forbidden } = this.#rules
    const stacks = this.#stacks
    const bit = 1 << index
    const below = bit - 1
    let hiddenCells = 0
    let hiddenWeight = 0
    let offLimits = 0
    for (let cell = 0; cell < count; cell++) {
      const column = x + dx[cell]
      const row = y + dy[cell]
      if (column < 0 || row < 0 || column >= COLUMNS || row >= ROWS) {
        offLimits++
        continue
      }
      const at = row * COLUMNS + column
      const others = stacks[at] & ~bit
      offLimits += forbidden[at]
      if (index < 31 && others >>> (index + 1)) {
        hiddenCells++
        hiddenWeight += weights[cell]
      } else if (others & below) {
        const covered = this.pieces[31 - Math.clz32(others & below)]
        covered.hiddenCells += sign
        covered.hiddenWeight += sign * covered.raster.weightAt(column - covered.x, row - covered.y)
      }
      stacks[at] = sign > 0 ? others | bit : others
    }
    piece.hiddenCells += sign * hiddenCells
    piece.hiddenWeight += sign * hiddenWeight
    piece.forbiddenCells += sign * offLimits
  }
}

/** Finds the stickers that show less than the rules allow. */
export function findBuried(
  placements: Placements,
  silhouettes: Silhouettes,
  rules: Rules,
): ReadonlyArray<string> {
  const board = new Board(placements, silhouettes, rules)
  return placements.filter((_, index) => board.isBuried(index)).map(({ stickerId }) => stickerId)
}

/** Finds the stickers that break any rule. */
export function findOffenders(
  placements: Placements,
  silhouettes: Silhouettes,
  rules: Rules,
): ReadonlyArray<string> {
  const board = new Board(placements, silhouettes, rules)
  return placements
    .filter((_, index) => board.isBuried(index) || board.isMisplaced(index))
    .map(({ stickerId }) => stickerId)
}

/** Finds the stickers on a part of the lid to keep clear, or over its edge. */
export function findMisplaced(
  placements: Placements,
  silhouettes: Silhouettes,
  rules: Rules,
): ReadonlyArray<string> {
  const board = new Board(placements, silhouettes, rules)
  return placements.filter((_, index) => board.isMisplaced(index)).map(({ stickerId }) => stickerId)
}
