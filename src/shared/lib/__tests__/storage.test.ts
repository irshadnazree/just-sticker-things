import 'fake-indexeddb/auto'
import { expect, it } from 'vitest'

import type { Sticker } from '../model.ts'
import { NewerDataError } from '../schema.ts'
import { createPlannerStorage } from '../storage.ts'

const sticker = (id: string, picture = id): Sticker => ({
  id,
  name: `Sticker ${id}`,
  widthCm: 4,
  heightCm: 3,
  cutout: new Blob([picture], { type: 'image/png' }),
})
const place = (stickerId: string) => ({ stickerId, xCm: 3, yCm: 4, angle: -15 })

async function writeRow(name: string, row: unknown) {
  const database = await new Promise<IDBDatabase>((resolve) => {
    const request = indexedDB.open(name)
    request.addEventListener('success', () => resolve(request.result))
  })
  await new Promise((resolve) => {
    const transaction = database.transaction('stickers', 'readwrite')
    transaction.objectStore('stickers').put(row)
    transaction.addEventListener('complete', resolve)
  })
  database.close()
}

it('starts empty', async () => {
  expect(await createPlannerStorage('empty').load()).toEqual({
    stickers: [],
    layout: { placements: [] },
  })
})

it('gives back what was saved, in the same order, with its pictures', async () => {
  const stickers = [sticker('z', 'zebra'), sticker('a', 'ant')]
  const layout = { placements: [place('a'), place('z')] }
  await createPlannerStorage('round-trip').save({ stickers, layout })

  const loaded = await createPlannerStorage('round-trip').load()
  expect(loaded.layout).toEqual(layout)
  expect(loaded.stickers.map(({ id }) => id)).toEqual(['z', 'a'])
  expect(await Promise.all(loaded.stickers.map(({ cutout }) => cutout.text()))).toEqual([
    'zebra',
    'ant',
  ])
})

it('removes deleted stickers', async () => {
  const storage = createPlannerStorage('delete')
  const [kept, gone] = [sticker('kept'), sticker('gone')]
  await storage.save({ stickers: [kept, gone], layout: { placements: [] } })
  await storage.save({ stickers: [kept], layout: { placements: [] } })
  const { stickers } = await createPlannerStorage('delete').load()
  expect(stickers.map(({ id }) => id)).toEqual(['kept'])
})

it('leaves the last save alone when a later one fails halfway', async () => {
  const storage = createPlannerStorage('atomic')
  const first = sticker('first')
  await storage.save({ stickers: [first], layout: { placements: [place('first')] } })
  const unstorable = { ...sticker('second'), cutout: new Proxy(new Blob(), {}) }
  await expect(
    storage.save({
      stickers: [{ ...first, name: 'Renamed' }, unstorable],
      layout: { placements: [] },
    }),
  ).rejects.toThrow()

  const loaded = await createPlannerStorage('atomic').load()
  expect(loaded.stickers.map(({ name }) => name)).toEqual(['Sticker first'])
  expect(loaded.layout.placements).toEqual([place('first')])
})

it('refuses to open data from a newer version', async () => {
  const storage = createPlannerStorage('newer')
  await storage.load()
  await writeRow('newer', { ...sticker('a'), version: 99 })
  await expect(storage.load()).rejects.toThrow(NewerDataError)
})
