import { LID } from '../../shared/lib/model.ts'
import { COLUMNS, ROWS } from './board.ts'
import type { Board, Piece } from './board.ts'
import { CELLS_PER_CM } from './raster.ts'

const HIDDEN_MARGIN = 0.03
const MAX_SPREAD_CM = 4
const MIN_SPREAD_CM = 0.2
const EDGE_SHARE = 0.6

const sameAreaRadius = ({ raster }: Piece) => Math.sqrt(raster.count / Math.PI)

const squeeze = (gapCells: number, wantedCm: number) =>
  Math.max(0, wantedCm - gapCells / CELLS_PER_CM) ** 2

function evenSpreadCm({ pieces }: Board): number {
  if (pieces.length === 0) {
    return 0
  }
  const meanCells = pieces.reduce((sum, { raster }) => sum + raster.count, 0) / pieces.length
  const share = Math.sqrt((LID.widthCm * LID.heightCm) / pieces.length)
  return Math.min(MAX_SPREAD_CM, share - (2 * Math.sqrt(meanCells / Math.PI)) / CELLS_PER_CM)
}

/** Scores a board: lower is better. The result reads the board as it is at each call. */
export function createEnergy(board: Board, maxHidden: number): () => number {
  const { pieces } = board
  const spread = evenSpreadCm(board)

  const covering = () => {
    let energy = 0
    for (const { hiddenCells, hiddenWeight, forbiddenCells, raster } of pieces) {
      const covered = hiddenWeight / raster.totalWeight
      const over = hiddenCells / raster.count - maxHidden + HIDDEN_MARGIN
      energy += covered * covered * 4 + covered * 0.5 + forbiddenCells * 0.03
      if (over > 0) {
        energy += over * 4 + over * over * 40
      }
    }
    return energy
  }

  const crowding = () => {
    let energy = 0
    for (let index = 0; index < pieces.length; index++) {
      const piece = pieces[index]
      const { x, y, raster } = piece
      const edge = spread * EDGE_SHARE
      energy +=
        0.04 *
        (squeeze(x + raster.left, edge) +
          squeeze(COLUMNS - 1 - x - raster.right, edge) +
          squeeze(y + raster.top, edge) +
          squeeze(ROWS - 1 - y - raster.bottom, edge))
      for (let other = 0; other < index; other++) {
        const next = pieces[other]
        const gap =
          Math.hypot(x - next.x, y - next.y) - sameAreaRadius(piece) - sameAreaRadius(next)
        energy += 0.05 * squeeze(gap, spread)
      }
    }
    return energy
  }

  return spread > MIN_SPREAD_CM ? () => covering() + crowding() : covering
}
