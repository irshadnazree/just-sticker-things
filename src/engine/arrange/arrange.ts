import { LID } from '../../shared/lib/model.ts'
import type { Placement, Rect } from '../../shared/lib/model.ts'
import type { Placements } from '../../shared/lib/placements.ts'
import { Board, COLUMNS, ROWS, forbiddenCells, keepOnBoard, spotOf } from './board.ts'
import type { Rules, Silhouettes, Spot } from './board.ts'
import { createEnergy } from './energy.ts'
import { ANGLE_STEP, CELLS_PER_CM, rasterise } from './raster.ts'
import { ANYWHERE, settle } from './settle.ts'

const STEPS = 60_000
const TIME_LIMIT_MS = 3500
const STEPS_PER_FRAME = 250
const START_HEAT = 0.25
const END_HEAT = 0.004

export interface ArrangeRequest {
  /** Stickers to place, at most 32. */
  readonly silhouettes: Silhouettes
  readonly keepClear: ReadonlyArray<Rect>
  /** Smallest share of each sticker, from 0 to 1, that must stay visible. */
  readonly minShowing: number
  /** Largest turn either way, in degrees. */
  readonly maxTilt: number
}

export interface Arranged {
  readonly placements: Placements
  /** Stickers that didn't fit. */
  readonly leftOut: ReadonlyArray<string>
}

export interface ArrangeTools {
  /** Returns numbers from 0 up to but not including 1. */
  readonly random: () => number
  /** Milliseconds. Cooling speeds up when steps take too long. */
  readonly now: () => number
  /** Receives the layout as it stands, with how far along it is from 0 to 1. */
  readonly onProgress: (placements: Placements, done: number) => void
}

function scatter({ silhouettes, maxTilt }: ArrangeRequest, random: () => number): Array<Placement> {
  return [...silhouettes]
    .map(([stickerId, { width, height }]) => ({
      bulk: width * height * (0.7 + random() * 0.6),
      placement: {
        stickerId,
        xCm: 2 + random() * (LID.widthCm - 4),
        yCm: 2 + random() * (LID.heightCm - 4),
        angle: randomTilt(maxTilt, random),
      },
    }))
    .toSorted((a, b) => b.bulk - a.bulk)
    .map(({ placement }) => placement)
}

function randomTilt(maxTilt: number, random: () => number): number {
  return Math.round(((random() * 2 - 1) * maxTilt) / ANGLE_STEP) * ANGLE_STEP + 0
}

function annealByRandomMoves(board: Board, rules: Rules, maxTilt: number, tools: ArrangeTools) {
  const { random, now, onProgress } = tools
  const { pieces } = board
  const energyOf = createEnergy(board, rules.maxHidden)
  const layout = () => pieces.map((_, index) => board.placementOf(index))
  const anyPiece = () => Math.floor(random() * pieces.length)
  const started = now()
  let energy = energyOf()
  let best = energy
  let bestSpots: Array<Spot> = pieces.map(spotOf)
  let done = 0

  for (let step = 0; step < STEPS && done < 1; step++) {
    if (step % STEPS_PER_FRAME === 0) {
      onProgress(layout(), done)
    }
    done = Math.max(step / STEPS, (now() - started) / TIME_LIMIT_MS)
    const heat = START_HEAT * END_HEAT ** done
    const index = anyPiece()
    const piece = pieces[index]
    const kind = random()
    const moved = [index]
    if (kind < 0.12 && pieces.length > 1) {
      moved.push((index + 1 + Math.floor(random() * (pieces.length - 1))) % pieces.length)
    }
    const before = moved.map((at) => spotOf(pieces[at]))

    board.move(moved, () => {
      if (moved.length === 2) {
        const other = pieces[moved[1]]
        ;[piece.x, other.x] = [other.x, piece.x]
        ;[piece.y, other.y] = [other.y, piece.y]
        keepOnBoard(other)
      } else if (kind < 0.17) {
        piece.x = Math.floor(random() * COLUMNS)
        piece.y = Math.floor(random() * ROWS)
      } else {
        const reach = 2 + 24 * (1 - done)
        piece.x += Math.round((random() - 0.5) * reach)
        piece.y += Math.round((random() - 0.5) * reach)
        if (kind < 0.4) {
          piece.angle = randomTilt(maxTilt, random)
          piece.raster = rasterise(piece.silhouette, piece.angle)
        }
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
        moved.forEach((at, order) => Object.assign(pieces[at], before[order])),
      )
    }
  }
  const all = pieces.map((_, index) => index)
  board.move(all, () => all.forEach((at) => Object.assign(pieces[at], bestSpots[at])))
  return layout()
}

function worstOffender(placements: Placements, silhouettes: Silhouettes, rules: Rules): number {
  const board = new Board(placements, silhouettes, rules)
  let worst = -1
  let most = 0
  board.pieces.forEach(({ forbiddenCells: cells }, index) => {
    const misplaced = board.isMisplaced(index) ? cells / (CELLS_PER_CM * 10) : 0
    const buried = board.isBuried(index) ? board.hidden(index) - rules.maxHidden : 0
    const offence = Math.max(misplaced, buried)
    if (offence > most) {
      most = offence
      worst = index
    }
  })
  return worst
}

export function toRules(keepClear: ReadonlyArray<Rect>, minShowing: number): Rules {
  return { maxHidden: 1 - minShowing, forbidden: forbiddenCells(keepClear) }
}

function refit({ placements, leftOut }: Attempt, silhouettes: Silhouettes, rules: Rules): Attempt {
  let kept = placements
  const stillOut: Array<Placement> = []
  for (const placement of leftOut) {
    const settled = settle([...kept, placement], placement.stickerId, {
      silhouettes,
      rules,
      reachCm: ANYWHERE,
    })
    if (settled) {
      kept = settled.placements
    } else {
      stillOut.push(placement)
    }
  }
  return { placements: kept, leftOut: stillOut }
}

interface Attempt {
  readonly placements: Placements
  readonly leftOut: ReadonlyArray<Placement>
}

function attempt(request: ArrangeRequest, rules: Rules, tools: ArrangeTools): Attempt {
  const { silhouettes, maxTilt } = request
  const board = new Board(scatter(request, tools.random), silhouettes, rules)
  let placements: Placements =
    board.pieces.length > 0 ? annealByRandomMoves(board, rules, maxTilt, tools) : []

  const leftOut: Array<Placement> = []
  for (;;) {
    const worst = worstOffender(placements, silhouettes, rules)
    if (worst === -1) {
      return { placements, leftOut }
    }
    leftOut.push(placements[worst])
    placements = placements.toSpliced(worst, 1)
  }
}

/** Finds a layout where every sticker follows the rules. Ones that can't are left out. */
export function arrange(request: ArrangeRequest, tools: ArrangeTools): Arranged {
  const { silhouettes, keepClear, minShowing } = request
  const rules = toRules(keepClear, minShowing)
  const during = (from: number): ArrangeTools => ({
    ...tools,
    onProgress: (placements, done) => tools.onProgress(placements, from + done / 2),
  })

  const first = refit(attempt(request, rules, during(0)), silhouettes, rules)
  const fitting = new Map(silhouettes)
  first.leftOut.forEach(({ stickerId }) => fitting.delete(stickerId))
  let best = first
  if (first.leftOut.length > 0 && fitting.size > 0) {
    const { placements, leftOut } = attempt(
      { ...request, silhouettes: fitting },
      rules,
      during(0.5),
    )
    const second = refit(
      { placements, leftOut: [...leftOut, ...first.leftOut] },
      silhouettes,
      rules,
    )
    best = second.leftOut.length <= first.leftOut.length ? second : first
  }
  return { placements: best.placements, leftOut: best.leftOut.map(({ stickerId }) => stickerId) }
}
