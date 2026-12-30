import { expect, it } from 'vitest'

import { LID } from '../../../shared/lib/model.ts'
import {
  MAX_ZOOM,
  WHOLE_LID,
  keepInView,
  panBy,
  project,
  stepZoom,
  toLid,
  zoomAt,
} from '../view.ts'

const viewport = { width: 900, height: 500 }

it('fits the whole lid at zoom 1', () => {
  const projection = project(WHOLE_LID, viewport)
  const corner = toLid({ x: 0, y: 0 }, projection)
  const opposite = toLid({ x: 900, y: 500 }, projection)
  expect(corner.x).toBeLessThan(0)
  expect(corner.y).toBeLessThan(0)
  expect(opposite.x).toBeGreaterThan(LID.widthCm)
  expect(opposite.y).toBeGreaterThan(LID.heightCm)
})

it('keeps the point under the pointer while zooming', () => {
  const anchor = { x: 520, y: 210 }
  const before = toLid(anchor, project(WHOLE_LID, viewport))
  const after = toLid(anchor, project(zoomAt(WHOLE_LID, viewport, 3, anchor), viewport))
  expect(after.x).toBeCloseTo(before.x)
  expect(after.y).toBeCloseTo(before.y)
})

it('stops at the zoom limits and at the edge of the lid', () => {
  const close = [1, 2, 3, 4, 5, 6].reduce((view) => stepZoom(view, viewport, 1), WHOLE_LID)
  expect(close.zoom).toBe(MAX_ZOOM)
  const dragged = panBy(close, viewport, { x: 99_999, y: 99_999 })
  expect(keepInView(dragged, viewport)).toEqual(dragged)
  expect(toLid({ x: 0, y: 0 }, project(dragged, viewport)).x).toBeGreaterThan(-1)
})
