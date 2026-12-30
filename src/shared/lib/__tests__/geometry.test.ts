import { describe, expect, it } from 'vitest'

import {
  keepOnLid,
  normalizeAngle,
  rotatedSize,
  snapAngle,
  toStickerSpace,
  keepSpotOnLid,
} from '../geometry.ts'
import { LID } from '../model.ts'

const at = (xCm: number, yCm: number, angle = 0) => ({
  stickerId: 'a',
  xCm,
  yCm,
  angle,
  pinned: false,
})

describe('angles', () => {
  it('wraps to one turn, with 180 written as -180', () => {
    expect([180, 190, -190, 720, -180].map(normalizeAngle)).toEqual([-180, -170, 170, 0, -180])
  })

  it('snaps to the nearest step', () => {
    expect(snapAngle(12.6, 5)).toBe(15)
    expect(snapAngle(178, 5)).toBe(-180)
  })
})

describe('keepOnLid', () => {
  it('moves a sticker hanging over the edge back by the least amount', () => {
    const moved = keepOnLid(at(-3, 30), { widthCm: 4, heightCm: 2 }, LID)
    expect(moved).toEqual(at(2, LID.heightCm - 1))
  })

  it('uses the turned box', () => {
    const size = { widthCm: 10, heightCm: 2 }
    expect(rotatedSize(size, 90).widthCm).toBeCloseTo(2)
    expect(keepOnLid(at(0, 0, 90), size, LID).xCm).toBeCloseTo(1)
    expect(keepOnLid(at(0, 0, 90), size, LID).yCm).toBeCloseTo(5)
  })

  it('centres a sticker bigger than the lid', () => {
    const moved = keepOnLid(at(3, 3), { widthCm: 50, heightCm: 2 }, LID)
    expect(moved).toEqual(at(LID.widthCm / 2, 3))
  })
})

it('undoes the turn when reading a point on a sticker', () => {
  const point = toStickerSpace({ x: 5, y: 7 }, at(5, 5, 90))
  expect(point.x).toBeCloseTo(2)
  expect(point.y).toBeCloseTo(0)
})

describe('keepSpotOnLid', () => {
  const lid = { ...LID, widthCm: 30, heightCm: 20 }
  const spot = { id: 'a', xCm: 4, yCm: 4, widthCm: 6, heightCm: 5 }

  it('leaves a spot inside the lid as it is', () => {
    expect(keepSpotOnLid(spot, lid)).toEqual(spot)
  })

  it('moves a spot back in without resizing it', () => {
    expect(keepSpotOnLid({ ...spot, xCm: 28, yCm: -3 }, lid)).toEqual({ ...spot, xCm: 24, yCm: 0 })
  })

  it('shrinks a spot larger than the lid to the lid', () => {
    expect(keepSpotOnLid({ ...spot, widthCm: 90, heightCm: 90 }, lid)).toEqual({
      id: 'a',
      xCm: 0,
      yCm: 0,
      widthCm: 30,
      heightCm: 20,
    })
  })
})
