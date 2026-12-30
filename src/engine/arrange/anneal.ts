import type { Placements } from '../../shared/lib/placements.ts'
import { COLUMNS, ROWS, keepOnBoard, spotOf } from './board.ts'
import type { Board, Piece, Spot } from './board.ts'
import { createEnergy, sameAreaRadius } from './energy.ts'
import type { Aims } from './energy.ts'
import { ANGLE_STEP, rasterise } from './raster.ts'

const STEPS_PER_FRAME = 250
const COOLING = 0.004
const SWAPS_BELOW = 0.12
const JUMPS_BELOW = 0.17
const REJOINS_BELOW = 0.22
const TURNS_BELOW = 0.4

export interface AnnealTools {
  /** Returns numbers from 0 up to but not including 1. */
  readonly random: () => number
  /** Milliseconds. Cooling speeds up when steps take too long. */
  readonly now: () => number
  /** Receives the layout as it stands, with how far along it is from 0 to 1. */
  readonly onProgress: (placements: Placements, done: number) => void
}

export interface Pace {
  readonly steps: number
  readonly timeLimitMs: number
  /** How readily it accepts a worse layout at first. */
  readonly heat: number
}

export const randomTilt = (maxTilt: number, random: () => number): number =>
  Math.round(((random() * 2 - 1) * maxTilt) / ANGLE_STEP) * ANGLE_STEP + 0

function swap(piece: Piece, other: Piece) {
  ;[piece.x, other.x] = [other.x, piece.x]
  ;[piece.y, other.y] = [other.y, piece.y]
  keepOnBoard(other)
}

/**
 * Improves a board by random moves and returns the best layout found. Pinned stickers never move.
 * Stickers aren't turned when `maxTilt` is `null`.
 */
export function anneal(
  board: Board,
  aims: Aims,
  maxTilt: number | null,
  { steps, timeLimitMs, heat: startHeat }: Pace,
  { random, now, onProgress }: AnnealTools,
): Placements {
  const { pieces } = board
  const layout = () => pieces.map((_, index) => board.placementOf(index))
  const movable = pieces.flatMap(({ placement }, index) => (placement.pinned ? [] : [index]))
  if (movable.length === 0) {
    return layout()
  }
  const pick = <T>(items: ReadonlyArray<T>) => items[Math.floor(random() * items.length)]
  const groupOf = ({ placement }: Piece) => aims.groupOf.get(placement.stickerId)
  const matesOf = pieces.map((piece) =>
    groupOf(piece) === undefined
      ? []
      : pieces.filter((other) => other !== piece && groupOf(other) === groupOf(piece)),
  )
  const energyOf = createEnergy(board, aims)
  const started = now()
  let energy = energyOf()
  let best = energy
  let bestSpots: Array<Spot> = pieces.map(spotOf)
  let done = 0

  const jump = (piece: Piece) => {
    piece.x = Math.floor(random() * COLUMNS)
    piece.y = Math.floor(random() * ROWS)
  }
  const joinMate = (piece: Piece, mate: Piece) => {
    const direction = random() * Math.PI * 2
    const distance = sameAreaRadius(piece) + sameAreaRadius(mate)
    piece.x = Math.round(mate.x + Math.cos(direction) * distance)
    piece.y = Math.round(mate.y + Math.sin(direction) * distance)
  }
  const step = (piece: Piece, turns: boolean) => {
    const reach = 2 + 24 * (1 - done)
    piece.x += Math.round((random() - 0.5) * reach)
    piece.y += Math.round((random() - 0.5) * reach)
    if (turns && maxTilt !== null) {
      piece.angle = randomTilt(maxTilt, random)
      piece.raster = rasterise(piece.silhouette, piece.angle)
    }
  }

  for (let count = 0; count < steps && done < 1; count++) {
    if (count % STEPS_PER_FRAME === 0) {
      onProgress(layout(), done)
    }
    done = Math.max(count / steps, (now() - started) / timeLimitMs)
    const heat = startHeat * COOLING ** done
    const at = Math.floor(random() * movable.length)
    const index = movable[at]
    const piece = pieces[index]
    const mates = matesOf[index]
    const kind = random()
    const moved = [index]
    if (kind < SWAPS_BELOW && movable.length > 1) {
      const offset = 1 + Math.floor(random() * (movable.length - 1))
      moved.push(movable[(at + offset) % movable.length])
    }
    const before = moved.map((which) => spotOf(pieces[which]))
    board.move(moved, () => {
      if (moved.length === 2) {
        swap(piece, pieces[moved[1]])
      } else if (kind < JUMPS_BELOW) {
        jump(piece)
      } else if (mates.length > 0 && kind < REJOINS_BELOW) {
        joinMate(piece, pick(mates))
      } else {
        step(piece, kind < TURNS_BELOW)
      }
      keepOnBoard(piece)
    })

    const next = energyOf()
    if (next < energy || random() < Math.exp((energy - next) / heat)) {
      energy = next
      if (done > 0.5 && energy < best - 1e-6) {
        best = energy
        bestSpots = pieces.map(spotOf)
      }
    } else {
      board.move(moved, () =>
        moved.forEach((which, order) => Object.assign(pieces[which], before[order])),
      )
    }
  }
  board.move(movable, () => movable.forEach((at) => Object.assign(pieces[at], bestSpots[at])))
  return layout()
}
