import { findPlacement, replacePlacement, withoutSticker } from '../../shared/lib/placements.ts'
import type { Placements } from '../../shared/lib/placements.ts'
import { Board, COLUMNS, ROWS, keepOnBoard } from './board.ts'
import type { Rules, Silhouettes } from './board.ts'
import { CELLS_PER_CM } from './raster.ts'

/** Far enough to reach every spot on the lid. */
export const ANYWHERE = Number.POSITIVE_INFINITY
const FINE_SEARCH_CELLS = 40

export interface Settled {
  readonly placements: Placements
  /** False when the sticker could stay exactly where it was put. */
  readonly shifted: boolean
}

interface Step {
  readonly x: number
  readonly y: number
  readonly far: number
}

function stepsWithin(reachCells: number): Array<Step> {
  const reach = Math.min(reachCells, Math.hypot(COLUMNS, ROWS))
  const stride = reach > FINE_SEARCH_CELLS ? 2 : 1
  const rows = Math.min(Math.ceil(reach), ROWS)
  const columns = Math.min(Math.ceil(reach), COLUMNS)
  const steps: Array<Step> = []
  for (let y = -rows; y <= rows; y += stride) {
    for (let x = -columns; x <= columns; x += stride) {
      const far = x * x + y * y
      if (far <= reach * reach) {
        steps.push({ x, y, far })
      }
    }
  }
  return steps.sort((a, b) => a.far - b.far)
}

/**
 * Moves one sticker to the nearest spot where it buries nothing and isn't buried itself. Stickers
 * that were buried before it arrived don't count against it. Returns `null` when there is no such
 * spot within `reachCm`.
 */
export function settle(
  placements: Placements,
  stickerId: string,
  { silhouettes, rules, reachCm }: { silhouettes: Silhouettes; rules: Rules; reachCm: number },
): Settled | null {
  const index = placements.findIndex((placement) => placement.stickerId === stickerId)
  if (index === -1) {
    return null
  }
  const without = new Board(withoutSticker(placements, stickerId), silhouettes, rules)
  const allowed = placements.map((_, at) =>
    at === index
      ? rules.maxHidden
      : Math.max(rules.maxHidden, without.hidden(at < index ? at : at - 1)),
  )
  const board = new Board(placements, silhouettes, rules)
  const piece = board.pieces[index]
  const isLegal = () =>
    !board.isMisplaced(index) && allowed.every((maxHidden, at) => !board.isBuried(at, maxHidden))

  if (isLegal()) {
    return { placements, shifted: false }
  }
  const from = { x: piece.x, y: piece.y }
  const tried = new Set<number>()
  for (const step of stepsWithin(reachCm * CELLS_PER_CM)) {
    const spot = { raster: piece.raster, x: from.x + step.x, y: from.y + step.y }
    keepOnBoard(spot)
    const key = (spot.y + ROWS) * COLUMNS * 4 + spot.x
    if (tried.has(key)) {
      continue
    }
    tried.add(key)
    board.move([index], () => {
      piece.x = spot.x
      piece.y = spot.y
    })
    if (isLegal()) {
      return { placements: replacePlacement(placements, board.placementOf(index)), shifted: true }
    }
  }
  return null
}

const SWAP_CANDIDATES = 4
const SWAP_REACH_CM = 4
const SWAP_BACK_REACH_CM = 6

/**
 * Trades a dragged sticker's old spot with one of the stickers nearest to where it was dropped, for
 * lids with no room left. Pinned stickers never trade. Returns `null` when no trade follows the rules.
 */
export function swapPlaces(
  before: Placements,
  stickerId: string,
  drop: { readonly xCm: number; readonly yCm: number },
  { silhouettes, rules }: { silhouettes: Silhouettes; rules: Rules },
): Placements | null {
  const from = findPlacement(before, stickerId)
  if (!from) {
    return null
  }
  const far = ({ xCm, yCm }: { xCm: number; yCm: number }) =>
    Math.hypot(xCm - drop.xCm, yCm - drop.yCm)
  const nearest = withoutSticker(before, stickerId)
    .filter(({ pinned }) => !pinned)
    .toSorted((a, b) => far(a) - far(b))
    .slice(0, SWAP_CANDIDATES)
  for (const other of nearest) {
    const arriving = { ...from, xCm: other.xCm, yCm: other.yCm }
    const leaving = { ...other, xCm: from.xCm, yCm: from.yCm }
    const alone = withoutSticker(before, other.stickerId)
    const first = settle(replacePlacement(alone, arriving), stickerId, {
      silhouettes,
      rules,
      reachCm: SWAP_REACH_CM,
    })
    const second =
      first &&
      settle([...first.placements, leaving], other.stickerId, {
        silhouettes,
        rules,
        reachCm: SWAP_BACK_REACH_CM,
      })
    if (second) {
      return second.placements
    }
  }
  return null
}
