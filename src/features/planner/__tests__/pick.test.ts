import { expect, it } from 'vitest'

import type { Sticker } from '../../../shared/lib/model.ts'
import { pickStickers } from '../pick.ts'

const sticker = (id: string, groupId: string | null = null): Sticker => ({
  id,
  name: id,
  widthCm: 3,
  heightCm: 3,
  cutout: new Blob(),
  groupId,
})

const stickers = [
  ...['a', 'b', 'c', 'd', 'e'].map((id) => sticker(id)),
  ...['x1', 'x2', 'x3'].map((id) => sticker(id, 'x')),
  ...['y1', 'y2', 'y3', 'y4'].map((id) => sticker(id, 'y')),
]

const pick = (count: number, pinned: Array<string> = [], groupsTogether = true) =>
  pickStickers(stickers, {
    count,
    pinned: new Set(pinned),
    groupsTogether,
    random: Math.random,
  }).map(({ id }) => id)

it('picks exactly as many as asked, each once', () => {
  for (let count = 1; count <= stickers.length; count++) {
    expect(new Set(pick(count)).size).toBe(count)
    expect(pick(count, [], false)).toHaveLength(count)
  }
})

it('always picks pinned stickers, even more than asked', () => {
  expect(pick(2, ['a', 'b', 'c']).toSorted()).toEqual(['a', 'b', 'c'])
})

it('picks the rest of a pinned sticker’s group first', () => {
  expect(pick(4, ['y2']).toSorted()).toEqual(['y1', 'y2', 'y3', 'y4'])
})

it('fills up with part of a group only when nothing whole fits', () => {
  const loners = stickers.filter(({ groupId }) => groupId === 'y')
  const picked = pickStickers(loners, {
    count: 3,
    pinned: new Set(),
    groupsTogether: true,
    random: Math.random,
  })
  expect(picked).toHaveLength(3)
})
