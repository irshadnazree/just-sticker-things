import { expect, it } from 'vitest'

import { createAutosave } from '../autosave.ts'

it('writes the first and the last of a burst', async () => {
  const written: Array<number> = []
  const autosave = createAutosave<number>(
    async (value) => {
      await Promise.resolve()
      written.push(value)
    },
    () => undefined,
  )
  await Promise.all([1, 2, 3, 4].map(autosave))
  expect(written).toEqual([1, 4])
})

it('reports a failure, then clears it once a save works', async () => {
  const outcomes: Array<unknown> = []
  const failure = new Error('no room')
  const autosave = createAutosave<boolean>(
    async (fails) => {
      if (fails) {
        throw failure
      }
    },
    (error) => outcomes.push(error),
  )
  await autosave(true)
  await autosave(false)
  expect(outcomes).toEqual([failure, null])
})
