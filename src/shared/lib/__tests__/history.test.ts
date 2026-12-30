import { expect, it } from 'vitest'

import { record, redo, rewrite, startHistory, undo } from '../history.ts'

const filled = [1, 2, 3].reduce(record<number>, startHistory(0))

it('walks back and forward', () => {
  const back = undo(undo(filled))
  expect(back.present).toBe(1)
  expect(redo(back).present).toBe(2)
})

it('forgets undone steps after a new one', () => {
  const branched = record(undo(filled), 9)
  expect(redo(branched)).toBe(branched)
  expect(undo(branched).present).toBe(2)
})

it('returns the same history at either end', () => {
  const start = startHistory(0)
  expect(undo(start)).toBe(start)
  expect(redo(filled)).toBe(filled)
})

it('keeps the newest 80 steps', () => {
  const long = Array.from({ length: 200 }, (_, step) => step + 1).reduce(
    record<number>,
    startHistory(0),
  )
  expect(long.past).toHaveLength(80)
  expect(long.past[0]).toBe(120)
})

it('rewrites past, present and future', () => {
  const doubled = rewrite(undo(filled), (value) => value * 2)
  expect(doubled).toEqual({ past: [0, 2], present: 4, future: [6] })
})
