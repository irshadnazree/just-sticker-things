import { LID } from '../../shared/lib/model.ts'
import type { Placement, Rect } from '../../shared/lib/model.ts'
import { findPlacement } from '../../shared/lib/placements.ts'
import type { Placements } from '../../shared/lib/placements.ts'
import { anneal, randomTilt } from './anneal.ts'
import type { AnnealTools, Pace } from './anneal.ts'
import { Board, forbiddenCells } from './board.ts'
import type { Rules, Silhouettes } from './board.ts'
import { CELLS_PER_CM } from './raster.ts'
import { ANYWHERE, settle } from './settle.ts'

const FRESH: Pace = { steps: 60_000, timeLimitMs: 3500, heat: 0.25 }
const GENTLE: Pace = { steps: 30_000, timeLimitMs: 3000, heat: 0.04 }

export interface ArrangeRequest {
  /** Stickers to place, at most 32. */
  readonly silhouettes: Silhouettes
  /** Where stickers are now, bottom first. Pinned ones stay exactly there and end up on top. */
  readonly current: Placements
  /**
   * Whether the others move as little as possible from where they are now. When that isn't enough
   * for all of them, everything but the pins is arranged afresh.
   */
  readonly gentle: boolean
  /** Group of each sticker that should sit with others. */
  readonly groupOf: ReadonlyMap<string, string>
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

interface Attempt {
  readonly placements: Placements
  readonly leftOut: Placements
}

interface Task extends ArrangeRequest {
  readonly rules: Rules
  readonly pins: Placements
}

const near = (
  { xCm, yCm }: { xCm: number; yCm: number },
  reachCm: number,
  random: () => number,
) => ({
  xCm: xCm + (random() - 0.5) * reachCm,
  yCm: yCm + (random() - 0.5) * reachCm,
})

const anywhere = (marginCm: number, random: () => number) => ({
  xCm: marginCm + random() * (LID.widthCm - marginCm * 2),
  yCm: marginCm + random() * (LID.heightCm - marginCm * 2),
})

function scatter(
  ids: ReadonlyArray<string>,
  { silhouettes, groupOf, pins, maxTilt }: Task,
  random: () => number,
): Placements {
  const gathering = new Map<string, { xCm: number; yCm: number }>()
  for (const pin of pins) {
    const group = groupOf.get(pin.stickerId)
    if (group !== undefined) {
      gathering.set(group, pin)
    }
  }
  const startOf = (group: string | undefined) => {
    if (group === undefined) {
      return anywhere(2, random)
    }
    const place = gathering.get(group) ?? anywhere(4, random)
    gathering.set(group, place)
    return near(place, 4, random)
  }
  return ids
    .map((stickerId) => {
      const { width = 0, height = 0 } = silhouettes.get(stickerId) ?? {}
      return {
        bulk: width * height * (0.7 + random() * 0.6),
        placement: {
          stickerId,
          ...startOf(groupOf.get(stickerId)),
          angle: randomTilt(maxTilt, random),
          pinned: false,
        },
      }
    })
    .toSorted((a, b) => b.bulk - a.bulk)
    .map(({ placement }) => placement)
}

function worstOffender(placements: Placements, { silhouettes, rules }: Task): number {
  const board = new Board(placements, silhouettes, rules)
  let worst = -1
  let most = 0
  board.pieces.forEach(({ placement, forbiddenCells: cells }, index) => {
    const misplaced = board.isMisplaced(index) ? cells / (CELLS_PER_CM * 10) : 0
    const buried = board.isBuried(index) ? board.hidden(index) - rules.maxHidden : 0
    const offence = Math.max(misplaced, buried)
    if (!placement.pinned && offence > most) {
      most = offence
      worst = index
    }
  })
  return worst
}

function attempt(start: Placements, gentle: boolean, task: Task, tools: AnnealTools): Attempt {
  const { silhouettes, groupOf, rules, pins } = task
  const board = new Board([...start, ...pins], silhouettes, rules)
  const aims = { maxHidden: rules.maxHidden, groupOf, staysNear: gentle }
  let placements = anneal(board, aims, gentle ? null : task.maxTilt, gentle ? GENTLE : FRESH, tools)
  const leftOut: Array<Placement> = []
  for (;;) {
    const worst = worstOffender(placements, task)
    if (worst === -1) {
      return { placements, leftOut }
    }
    leftOut.push(placements[worst])
    placements = placements.toSpliced(worst, 1)
  }
}

function refit({ placements, leftOut }: Attempt, { silhouettes, rules, groupOf }: Task): Attempt {
  let kept = placements
  const stillOut: Array<Placement> = []
  for (const placement of leftOut) {
    const group = groupOf.get(placement.stickerId)
    const mate =
      group === undefined
        ? undefined
        : kept.find(({ stickerId }) => groupOf.get(stickerId) === group)
    const wanted = mate ? { ...placement, xCm: mate.xCm, yCm: mate.yCm } : placement
    const firstPin = kept.findIndex(({ pinned }) => pinned)
    const under = firstPin === -1 ? kept.length : firstPin
    const settled = settle(kept.toSpliced(under, 0, wanted), placement.stickerId, {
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

function arrangeAfresh(ids: ReadonlyArray<string>, task: Task, tools: AnnealTools): Attempt {
  const during = (from: number): AnnealTools => ({
    ...tools,
    onProgress: (placements, done) => tools.onProgress(placements, from + done / 2),
  })
  const start = scatter(ids, task, tools.random)
  const first = refit(attempt(start, false, task, during(0)), task)
  const fitting = ids.filter((id) => !findPlacement(first.leftOut, id))
  if (first.leftOut.length === 0 || fitting.length === 0) {
    return first
  }
  const again = attempt(scatter(fitting, task, tools.random), false, task, during(0.5))
  const second = refit({ ...again, leftOut: [...again.leftOut, ...first.leftOut] }, task)
  return second.leftOut.length <= first.leftOut.length ? second : first
}

function arrangeGently(ids: ReadonlyArray<string>, task: Task, tools: AnnealTools): Attempt | null {
  const there = task.current.filter(({ stickerId }) => ids.includes(stickerId))
  const moved = refit(attempt(there, true, task, tools), task)
  if (moved.leftOut.length > 0) {
    return null
  }
  const returning = ids.filter((id) => !findPlacement(there, id))
  return refit({ ...moved, leftOut: scatter(returning, task, tools.random) }, task)
}

export function toRules(keepClear: ReadonlyArray<Rect>, minShowing: number): Rules {
  return { maxHidden: 1 - minShowing, forbidden: forbiddenCells(keepClear) }
}

/**
 * Finds a layout where every sticker follows the rules. Ones that can't are left out, except pinned
 * ones, which stay even where they break a rule.
 */
export function arrange(request: ArrangeRequest, tools: AnnealTools): Arranged {
  const { silhouettes, current, gentle, keepClear, minShowing } = request
  const pins = current.filter(({ stickerId, pinned }) => pinned && silhouettes.has(stickerId))
  const ids = [...silhouettes.keys()].filter((id) => !findPlacement(pins, id))
  const task = { ...request, pins, rules: toRules(keepClear, minShowing) }
  const { placements, leftOut } =
    (gentle && arrangeGently(ids, task, tools)) || arrangeAfresh(ids, task, tools)
  return { placements, leftOut: leftOut.map(({ stickerId }) => stickerId) }
}
