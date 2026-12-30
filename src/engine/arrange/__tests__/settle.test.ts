import { expect, it } from 'vitest'

import { LID } from '../../../shared/lib/model.ts'
import { toRules } from '../arrange.ts'
import { findOffenders } from '../board.ts'
import { ANYWHERE, settle, swapPlaces } from '../settle.ts'
import { at, box, disc } from './shapes.ts'

const rules = toRules([], 0.75)
const shapes = new Map([
  ['a', box(4, 4)],
  ['b', box(4, 4)],
  ['huge', box(31, 22)],
])

it('leaves a legal drop exactly where it is', () => {
  const layout = [at('a', 6.03, 6.07), at('b', 15.111, 6)]
  expect(settle(layout, 'b', { silhouettes: shapes, rules, reachCm: 7 })).toEqual({
    placements: layout,
    shifted: false,
  })
})

it('shifts a sticker just enough to stop burying another', () => {
  const settled = settle([at('a', 6, 6), at('b', 6.4, 6)], 'b', {
    silhouettes: shapes,
    rules,
    reachCm: 7,
  })
  expect(settled?.shifted).toBe(true)
  expect(settled && findOffenders(settled.placements, shapes, rules)).toEqual([])
  const moved = settled?.placements[1]
  expect(Math.hypot((moved?.xCm ?? 0) - 6.4, (moved?.yCm ?? 0) - 6)).toBeLessThan(3.5)
})

it('gives up when nothing within reach is legal', () => {
  const layout = [at('a', 15, 11), at('huge', 15.6, 11)]
  expect(settle(layout, 'huge', { silhouettes: shapes, rules, reachCm: ANYWHERE })).toBeNull()
})

it('moves off the logo when it must stay clear', () => {
  const clear = toRules([LID.logo], 0.75)
  const settled = settle([at('a', 15.6, 10.5)], 'a', {
    silhouettes: shapes,
    rules: clear,
    reachCm: 10,
  })
  expect(settled && findOffenders(settled.placements, shapes, clear)).toEqual([])
})

it('does not blame a sticker for others that were buried already', () => {
  const layout = [at('a', 6, 6), at('b', 6, 6), at('c', 20, 6)]
  const settled = settle(layout, 'c', {
    silhouettes: new Map([...shapes, ['c', disc(3)]]),
    rules,
    reachCm: 1,
  })
  expect(settled?.shifted).toBe(false)
})

it('trades places when both fit', () => {
  const swapped = swapPlaces([at('a', 6, 6), at('b', 20, 12)], 'a', at('b', 20, 12), {
    silhouettes: shapes,
    rules,
  })
  expect(swapped).toEqual([at('a', 20, 12), at('b', 6, 6)])
})
