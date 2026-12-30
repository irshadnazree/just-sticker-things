import { describe, expect, it } from 'vitest'

import { LID } from '../../../shared/lib/model.ts'
import { toRules } from '../arrange.ts'
import { Board, findBuried } from '../board.ts'
import { rasterise } from '../raster.ts'
import { at, box, disc, seeded } from './shapes.ts'

const rules = toRules([], 0.75)

describe('rasterise', () => {
  it('covers the sticker in 2 mm cells at any angle', () => {
    const shape = box(4, 2)
    const areaCells = 4 * 2 * 25
    for (const angle of [0, 15, 45, 90, -120]) {
      expect(Math.abs(rasterise(shape, angle).count / areaCells - 1)).toBeLessThan(0.12)
    }
  })

  it('weighs the middle more than the edge', () => {
    const raster = rasterise(disc(4), 0)
    expect(raster.weightAt(0, 0)).toBeGreaterThan(raster.weightAt(raster.left, 0) * 3)
  })

  it('never makes a sticker vanish', () => {
    expect(rasterise({ width: 5, height: 5, solid: new Uint8Array(25) }, 0).count).toBe(1)
  })
})

describe('Board', () => {
  it('counts only what is visible from above', () => {
    const shapes = new Map([
      ['low', box(4, 4)],
      ['high', box(4, 4)],
    ])
    const board = new Board([at('low', 10, 4), at('high', 12, 4)], shapes, rules)
    expect(board.hidden(0)).toBeCloseTo(0.5, 1)
    expect(board.hidden(1)).toBe(0)
  })

  it('stays exact with 32 stickers after thousands of moves', () => {
    const random = seeded(4)
    const ids = Array.from({ length: 32 }, (_, index) => `s${index}`)
    const shapes = new Map(ids.map((id, index) => [id, index % 2 ? disc(4) : box(5, 3)]))
    const start = ids.map((id) => at(id, random() * 31, random() * 22, Math.round(random() * 360)))
    const board = new Board(start, shapes, rules)
    for (let step = 0; step < 4000; step++) {
      const index = Math.floor(random() * 32)
      board.move([index], () => {
        board.pieces[index].x = Math.floor(random() * 150)
        board.pieces[index].y = Math.floor(random() * 105)
      })
    }
    const rebuilt = ids.map(() => ({ hiddenCells: 0, forbiddenCells: 0 }))
    board.pieces.forEach((piece, index) => {
      const { raster } = piece
      for (let cell = 0; cell < raster.count; cell++) {
        const x = piece.x + raster.dx[cell]
        const y = piece.y + raster.dy[cell]
        const onBoard = x >= 0 && y >= 0 && x < 156 && y < 110
        const covered = board.pieces.slice(index + 1).some((above) => {
          const dx = x - above.x
          const dy = y - above.y
          const { left, right, top, bottom, weightAt } = above.raster
          const inBox = dx >= left && dx <= right && dy >= top && dy <= bottom
          return inBox && weightAt(dx, dy) > 0
        })
        rebuilt[index].hiddenCells += onBoard && covered ? 1 : 0
        rebuilt[index].forbiddenCells += !onBoard || rules.forbidden[y * 156 + x] ? 1 : 0
      }
    })
    expect(
      board.pieces.map(({ hiddenCells, forbiddenCells }) => ({ hiddenCells, forbiddenCells })),
    ).toEqual(rebuilt)
  })

  it('flags stickers on the logo or too big for the lid', () => {
    const shapes = new Map([
      ['logo', disc(3)],
      ['huge', box(40, 3)],
      ['fine', disc(3)],
    ])
    const board = new Board(
      [at('logo', LID.widthCm / 2, LID.heightCm / 2), at('huge', 15, 3), at('fine', 5, 15)],
      shapes,
      toRules([LID.logo], 0.75),
    )
    expect([0, 1, 2].map((index) => board.isMisplaced(index))).toEqual([true, true, false])
  })
})

it('names the buried stickers', () => {
  const shapes = new Map(['a', 'b', 'c'].map((id) => [id, box(4, 4)]))
  const layout = [at('a', 6, 6), at('b', 7, 6), at('c', 20, 6)]
  expect(findBuried(layout, shapes, rules)).toEqual(['a'])
})
