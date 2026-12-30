import { expect, it } from 'vitest'

import { hasTransparency, visibleBox } from '../trim.ts'

function picture(rows: ReadonlyArray<string>) {
  const width = rows[0].length
  const data = new Uint8ClampedArray(width * rows.length * 4)
  rows.forEach((row, y) =>
    Array.from(row).forEach((pixel, x) => {
      data[(y * width + x) * 4 + 3] = pixel === '#' ? 255 : pixel === '.' ? 5 : 0
    }),
  )
  return { data, width, height: rows.length }
}

it('finds the box around the visible pixels, ignoring faint specks', () => {
  expect(visibleBox(picture(['.    ', '  #  ', ' ### ', '    .']))).toEqual({
    x: 1,
    y: 1,
    width: 3,
    height: 2,
  })
})

it('has no box for an empty picture', () => {
  expect(visibleBox(picture(['   ', ' . ']))).toBeNull()
})

it('tells a cutout from a full rectangle', () => {
  expect(hasTransparency(picture(['# #']))).toBe(true)
  expect(hasTransparency(picture(['###']))).toBe(false)
})
