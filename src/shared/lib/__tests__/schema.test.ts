import { describe, expect, it } from 'vitest'

import {
  NewerDataError,
  SCHEMA_VERSION,
  inStoredOrder,
  parseLayout,
  parseSticker,
} from '../schema.ts'

const cutout = new Blob(['x'], { type: 'image/png' })
const row = { version: 1, id: 'a', name: 'Cat', widthCm: 4, heightCm: 3, cutout }
const place = (stickerId: string) => ({ stickerId, xCm: 1, yCm: 2, angle: 0 })

describe('parseSticker', () => {
  it('reads a stored sticker, ignoring fields it does not know', () => {
    expect(parseSticker({ ...row, extra: true })).toEqual({
      id: 'a',
      name: 'Cat',
      widthCm: 4,
      heightCm: 3,
      cutout,
    })
  })

  it('rejects rows it cannot draw', () => {
    const bad = [
      null,
      'a',
      { ...row, widthCm: 0 },
      { ...row, heightCm: Number.NaN },
      { ...row, cutout: 'png' },
      { ...row, id: 7 },
    ]
    expect(bad.map(parseSticker)).toEqual(bad.map(() => null))
  })

  it('refuses data from a newer version', () => {
    expect(() => parseSticker({ ...row, version: SCHEMA_VERSION + 1 })).toThrow(NewerDataError)
  })
})

describe('parseLayout', () => {
  it('drops repeats, unknown stickers and broken entries', () => {
    const placements = [place('a'), place('a'), place('gone'), { stickerId: 'b' }, 4, place('c')]
    const layout = parseLayout({ version: 1, placements }, new Set(['a', 'b', 'c']))
    expect(layout.placements.map(({ stickerId }) => stickerId)).toEqual(['a', 'c'])
  })

  it('is empty when nothing is stored', () => {
    expect(parseLayout(undefined, new Set())).toEqual({ placements: [] })
  })

  it('refuses data from a newer version', () => {
    expect(() => parseLayout({ version: SCHEMA_VERSION + 1 }, new Set())).toThrow(NewerDataError)
  })
})

it('sorts by the stored order, with unlisted stickers last', () => {
  const stickers = ['a', 'b', 'c'].map((id) => ({ id, name: id, widthCm: 1, heightCm: 1, cutout }))
  const sorted = inStoredOrder(stickers, { stickerOrder: ['c', 'a'] })
  expect(sorted.map(({ id }) => id)).toEqual(['c', 'a', 'b'])
})
