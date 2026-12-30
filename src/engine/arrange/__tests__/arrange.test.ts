import { describe, expect, it } from 'vitest'

import { LID } from '../../../shared/lib/model.ts'
import { arrange } from '../arrange.ts'
import { mixed, offenders, request, silent } from './requests.ts'
import { seeded } from './shapes.ts'

describe('arrange', () => {
  it.each([1, 2, 3])('places a full lid with every rule kept (seed %i)', (seed) => {
    const asked = request({ keepClear: [LID.logo] })
    const result = arrange(asked, silent(seed))
    const everyone = [...result.placements.map(({ stickerId }) => stickerId), ...result.leftOut]
    expect(everyone.toSorted()).toEqual([...asked.silhouettes.keys()].toSorted())
    expect(result.placements.length).toBeGreaterThanOrEqual(30)
    expect(offenders(asked, result)).toEqual([])
    expect(result.placements.every(({ angle }) => Math.abs(angle) <= 15)).toBe(true)
  })

  it('places one sticker, and copes with none', () => {
    expect(arrange(request({ silhouettes: mixed(1) }), silent(1)).placements).toHaveLength(1)
    expect(arrange(request({ silhouettes: new Map() }), silent(1))).toEqual({
      placements: [],
      leftOut: [],
    })
  })

  it('gives the same layout for the same random numbers', () => {
    const asked = request({ silhouettes: mixed(6) })
    expect(arrange(asked, silent(9))).toEqual(arrange(asked, silent(9)))
  })

  it('stops early when time runs out', () => {
    let clock = 0
    let frames = 0
    arrange(request({ silhouettes: mixed(6) }), {
      random: seeded(1),
      now: () => (clock += 50),
      onProgress: () => frames++,
    })
    expect(frames).toBe(1)
  })
})
