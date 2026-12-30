import type { Silhouette } from '../../../shared/lib/sticker-art.ts'
import { toRules } from '../arrange.ts'
import type { Arranged, ArrangeRequest } from '../arrange.ts'
import { findOffenders } from '../board.ts'
import { box, disc, seeded } from './shapes.ts'

export const silent = (seed: number) => ({
  random: seeded(seed),
  now: () => 0,
  onProgress: () => undefined,
})

export const mixed = (count: number): Map<string, Silhouette> =>
  new Map(
    Array.from({ length: count }, (_, index) => [
      `s${index}`,
      [disc(4), box(6, 3), box(3, 5), disc(3)][index % 4],
    ]),
  )

export const request = (change: Partial<ArrangeRequest> = {}): ArrangeRequest => ({
  silhouettes: mixed(32),
  current: [],
  gentle: false,
  groupOf: new Map(),
  keepClear: [],
  minShowing: 0.75,
  maxTilt: 15,
  ...change,
})

export const offenders = (asked: ArrangeRequest, { placements }: Arranged) =>
  findOffenders(placements, asked.silhouettes, toRules(asked.keepClear, asked.minShowing))

/** Runs out of time after about a quarter of the usual steps, the same way every time. */
export const hurried = (seed: number) => {
  let clock = 0
  return { ...silent(seed), now: () => (clock += 0.25) }
}
