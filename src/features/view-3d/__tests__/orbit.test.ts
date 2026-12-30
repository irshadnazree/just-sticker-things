import { expect, it } from 'vitest'

import {
  LAPTOP_VIEWS,
  LID_ANGLE_MAX,
  STICKER_SIDE,
  cameraAt,
  turnOrbit,
  zoomOrbit,
} from '../orbit.ts'

const { orbit } = STICKER_SIDE
const scenery = { lidAngle: 108, lidHeightCm: 22, aspect: 1.6 }

it('goes all the way around but not over the top or under the table', () => {
  expect(turnOrbit(orbit, 10, 0).yaw).toBeCloseTo(orbit.yaw + 10)
  for (const pitch of [-50, 50]) {
    const turned = turnOrbit(orbit, 0, pitch)
    expect(Math.abs(turned.pitch)).toBeLessThan(Math.PI / 2)
    expect(cameraAt(turned, scenery).position.y).toBeGreaterThan(0)
  }
})

it('keeps a usable distance', () => {
  const near = zoomOrbit(orbit, 0).distanceCm
  const far = zoomOrbit(orbit, 1000).distanceCm
  expect(near).toBeGreaterThan(0)
  expect(far).toBeGreaterThan(near)
  expect(zoomOrbit(zoomOrbit(orbit, 1.1), 1 / 1.1).distanceCm).toBeCloseTo(orbit.distanceCm)
})

it('steps back when the picture is narrow, so the laptop still fits', () => {
  const wide = cameraAt(orbit, scenery).position
  const narrow = cameraAt(orbit, { ...scenery, aspect: 0.7 }).position
  expect(Math.hypot(narrow.x, narrow.z)).toBeGreaterThan(Math.hypot(wide.x, wide.z) * 1.5)
})

it('offers views the controls can reach', () => {
  for (const view of LAPTOP_VIEWS) {
    expect(turnOrbit(zoomOrbit(view.orbit, 1), 0, 0)).toEqual(view.orbit)
    expect(view.lidAngle).toBeGreaterThanOrEqual(0)
    expect(view.lidAngle).toBeLessThanOrEqual(LID_ANGLE_MAX)
  }
})
