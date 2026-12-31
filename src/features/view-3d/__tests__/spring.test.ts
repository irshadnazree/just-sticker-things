import { expect, it } from 'vitest'

import { stepSpring } from '../spring.ts'
import type { Spring } from '../spring.ts'

const FRAME = 1 / 60

function run(from: Spring, target: number) {
  const path = [from]
  while (path.length < 600 && (path.at(-1)?.value !== target || path.at(-1)?.velocity !== 0)) {
    path.push(stepSpring(path.at(-1) ?? from, target, FRAME))
  }
  return path
}

it('reaches the target in under a second and a half without passing it', () => {
  const path = run({ value: 1, velocity: 0 }, 0)
  expect(path.at(-1)).toEqual({ value: 0, velocity: 0 })
  expect(path.length * FRAME).toBeLessThan(1.5)
  expect(Math.min(...path.map(({ value }) => value))).toBeGreaterThanOrEqual(0)
})

it('turns around halfway without a jump', () => {
  const half = run({ value: 1, velocity: 0 }, 0)[12]
  const back = stepSpring(half, 1, FRAME)
  expect(back.value - half.value).toBeCloseTo(half.velocity * FRAME, 1)
  expect(run(half, 1).at(-1)?.value).toBe(1)
})

it('does not depend on the frame rate', () => {
  const start = { value: 1, velocity: 0 }
  const twice = stepSpring(stepSpring(start, 0, FRAME), 0, FRAME)
  expect(stepSpring(start, 0, FRAME * 2).value).toBeCloseTo(twice.value)
})
