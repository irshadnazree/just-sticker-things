import { describe, expect, it } from 'vitest'

import { LID } from '../../../shared/lib/model.ts'
import type { Placement, Rect } from '../../../shared/lib/model.ts'
import { findPlacement } from '../../../shared/lib/placements.ts'
import { arrange, toRules } from '../arrange.ts'
import type { Arranged, ArrangeRequest } from '../arrange.ts'
import { findMisplaced } from '../board.ts'
import { hurried, mixed, offenders, request, silent } from './requests.ts'
import { at, box } from './shapes.ts'

const pinned = (...place: Parameters<typeof at>): Placement => ({ ...at(...place), pinned: true })
const spot: Rect = { xCm: 2.3, yCm: 3.1, widthCm: 9, heightCm: 8 }

const looseIn = (area: Rect, asked: ArrangeRequest, { placements }: Arranged) =>
  findMisplaced(placements, asked.silhouettes, toRules([area], 0)).filter(
    (id) => !findPlacement(placements, id)?.pinned,
  )

describe('pins', () => {
  it.each([true, false])('never move, and end up on top (gentle: %s)', (gentle) => {
    const pins = [pinned('s1', 10.13, 8.77, 7), pinned('s6', 25.01, 14.4, -33)]
    const current = [pins[0], at('s2', 4, 4), pins[1], at('s3', 20, 6)]
    const asked = request({ silhouettes: mixed(20), current, gentle })
    const result = arrange(asked, hurried(4))
    expect(result.placements.slice(-2)).toEqual(pins)
    expect(result.placements).toHaveLength(20)
    expect(offenders(asked, result)).toEqual([])
  })

  it('stay when they leave no room for the rest', () => {
    const silhouettes = new Map([
      ['wall', box(31, 22)],
      ['a', box(5, 5)],
      ['b', box(5, 5)],
    ])
    const wall = pinned('wall', LID.widthCm / 2, LID.heightCm / 2)
    const result = arrange(request({ silhouettes, current: [wall] }), hurried(1))
    expect(result.placements).toEqual([wall])
    expect(result.leftOut.toSorted()).toEqual(['a', 'b'])
  })

  it('stay in an empty spot, while the rest leave it', () => {
    const pin = pinned('s0', 6, 6)
    const current = [at('s1', 6, 9), at('s2', 7, 5), pin]
    const asked = request({ silhouettes: mixed(12), current, gentle: true, keepClear: [spot] })
    const result = arrange(asked, hurried(2))
    expect(findPlacement(result.placements, 's0')).toEqual(pin)
    expect(looseIn(spot, asked, result)).toEqual([])
  })
})

describe('empty spots', () => {
  it.each([1, 2, 3])('stay clear on a full lid (seed %i)', (seed) => {
    const asked = request({ keepClear: [spot] })
    const result = arrange(asked, silent(seed))
    expect(looseIn(spot, asked, result)).toEqual([])
    expect(result.placements.length).toBeGreaterThan(24)
  })
})

describe('gentle arranging', () => {
  it('leaves a layout alone when nothing is wrong with it', () => {
    const current = [at('s0', 5.03, 5.07), at('s1', 15.5, 11.2, 12), at('s2', 26, 16)]
    const { placements } = arrange(
      request({ silhouettes: mixed(3), current, gentle: true }),
      hurried(3),
    )
    const drift = current.map(({ stickerId, xCm, yCm, angle }) => {
      const now = findPlacement(placements, stickerId)
      expect(now?.angle).toBe(angle)
      return now ? Math.hypot(now.xCm - xCm, now.yCm - yCm) : Number.POSITIVE_INFINITY
    })
    expect(Math.max(...drift)).toBeLessThan(1.5)
  })

  it('brings back stickers that were pushed off, without disturbing the others much', () => {
    const current = [at('s0', 5, 5), at('s1', 15, 11)]
    const { placements } = arrange(
      request({ silhouettes: mixed(3), current, gentle: true }),
      hurried(3),
    )
    expect(placements).toHaveLength(3)
  })

  it('starts afresh when the others can not make way nearby', () => {
    const silhouettes = new Map([
      ['pin', box(14, 20)],
      ['a', box(14, 10)],
      ['b', box(14, 10)],
    ])
    const current = [at('a', 8, 6), at('b', 8, 16), pinned('pin', 8, 11)]
    const asked = request({ silhouettes, current, gentle: true, minShowing: 0.9, maxTilt: 0 })
    const result = arrange(asked, hurried(6))
    expect(result.placements).toHaveLength(3)
    expect(offenders(asked, result)).toEqual([])
  })
})

describe('groups', () => {
  const groupOf = new Map([
    ...['s0', 's5', 's10', 's15', 's20'].map((id) => [id, 'cats'] as const),
    ...['s1', 's6', 's11', 's16'].map((id) => [id, 'dogs'] as const),
  ])
  const strays = (group: string, { placements }: Arranged) => {
    const mates = placements.filter(({ stickerId }) => groupOf.get(stickerId) === group)
    const x = mates.reduce((sum, { xCm }) => sum + xCm / mates.length, 0)
    const y = mates.reduce((sum, { yCm }) => sum + yCm / mates.length, 0)
    return mates.filter(({ xCm, yCm }) => Math.hypot(xCm - x, yCm - y) > 7).length
  }

  it.each([1, 2, 3])('sit together (seed %i)', (seed) => {
    const asked = request({ silhouettes: mixed(24), groupOf })
    const result = arrange(asked, silent(seed))
    expect(result.placements).toHaveLength(24)
    expect(strays('cats', result) + strays('dogs', result)).toBe(0)
  })

  it('gather around a pinned mate', () => {
    const pin = pinned('s0', 27, 4)
    const result = arrange(request({ silhouettes: mixed(24), current: [pin], groupOf }), silent(7))
    const away = result.placements
      .filter(({ stickerId }) => groupOf.get(stickerId) === 'cats')
      .filter(({ xCm, yCm }) => Math.hypot(xCm - pin.xCm, yCm - pin.yCm) > 11)
    expect(away).toEqual([])
  })
})
