import { describe, expect, it } from 'vitest'

import { LID } from '../../../shared/lib/model.ts'
import { arrange } from '../arrange.ts'
import { hurried, mixed, offenders, request } from './requests.ts'
import { box } from './shapes.ts'

describe('stickers that do not fit', () => {
  it('leaves out what is too big for the lid', () => {
    const silhouettes = new Map([...mixed(3), ['huge', box(45, 4)], ['tall', box(3, 40)]])
    const result = arrange(request({ silhouettes, maxTilt: 40 }), hurried(5))
    expect(result.leftOut.toSorted()).toEqual(['huge', 'tall'])
    expect(result.placements).toHaveLength(3)
  })

  it.each([1, 2, 3])('leaves no hole where a sticker that is too big was (seed %i)', (seed) => {
    const silhouettes = new Map([...mixed(24), ['huge', box(20, 26)]])
    const { placements, leftOut } = arrange(request({ silhouettes }), hurried(seed))
    expect(leftOut).toEqual(['huge'])
    const fromMiddle = placements.map(({ xCm, yCm }) =>
      Math.hypot(xCm - LID.widthCm / 2, yCm - LID.heightCm / 2),
    )
    expect(Math.min(...fromMiddle)).toBeLessThan(4)
  })

  it('leaves stickers out instead of burying them', () => {
    const silhouettes = new Map(Array.from({ length: 8 }, (_, index) => [`b${index}`, box(9, 9)]))
    const asked = request({ silhouettes, minShowing: 1, maxTilt: 0 })
    const result = arrange(asked, hurried(2))
    expect(result.leftOut.length).toBeGreaterThan(0)
    expect(result.placements.length).toBeGreaterThanOrEqual(4)
    expect(offenders(asked, result)).toEqual([])
  })
})
