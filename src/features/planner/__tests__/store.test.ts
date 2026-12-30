import { beforeEach, describe, expect, it } from 'vitest'

import { MAX_ON_LID } from '../../../shared/lib/model.ts'
import type { PlannerData, Sticker } from '../../../shared/lib/model.ts'
import { NewerDataError } from '../../../shared/lib/schema.ts'
import type { PlannerStorage } from '../../../shared/lib/storage.ts'
import { createPlannerStore } from '../store.ts'

const sticker = (id: string): Sticker => ({
  id,
  name: id,
  widthCm: 4,
  heightCm: 2,
  cutout: new Blob([id]),
})
const many = (count: number) => Array.from({ length: count }, (_, index) => sticker(`s${index}`))

class MemoryStorage implements PlannerStorage {
  saved: PlannerData = { stickers: [], layout: { placements: [] } }
  saves = 0
  failure: Error | null = null

  load = async () => {
    if (this.failure) {
      throw this.failure
    }
    return this.saved
  }

  save = async (data: PlannerData) => {
    this.saves++
    if (this.failure) {
      throw this.failure
    }
    this.saved = data
  }
}

let storage = new MemoryStorage()
let store = createPlannerStore(storage)
const placed = () => store.getState().history.present.map(({ stickerId }) => stickerId)

function storeReaches(reached: () => boolean): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (reached()) {
        stop()
        resolve()
      }
    }
    const stop = store.subscribe(check)
    check()
  })
}

beforeEach(async () => {
  storage = new MemoryStorage()
  store = createPlannerStore(storage)
  await store.getState().load()
})

describe('the lid', () => {
  it(`takes ${MAX_ON_LID} stickers and says why it refuses more`, () => {
    store.getState().addStickers(many(MAX_ON_LID + 1))
    for (const { id } of store.getState().stickers) {
      store.getState().putOnLid(id)
    }
    expect(placed()).toHaveLength(MAX_ON_LID)
    expect(store.getState().note).toContain('full')
  })

  it('makes one undo step out of a drag', () => {
    store.getState().addStickers([sticker('a')])
    store.getState().putOnLid('a', { x: 5, y: 5 })
    for (const xCm of [6, 7, 8]) {
      store.getState().setDraft([{ stickerId: 'a', xCm, yCm: 5, angle: 0 }])
    }
    store.getState().commitDraft()
    expect(store.getState().history.present[0]).toMatchObject({ xCm: 8 })
    store.getState().undo()
    expect(store.getState().history.present[0]).toMatchObject({ xCm: 5 })
  })

  it('brings a sticker dragged over the edge back onto the lid', () => {
    store.getState().addStickers([sticker('a')])
    store.getState().putOnLid('a', { x: 0, y: 0 })
    expect(store.getState().history.present[0]).toMatchObject({ xCm: 2, yCm: 1 })
  })

  it('undoes taking everything off', () => {
    store.getState().addStickers(many(3))
    many(3).forEach(({ id }) => store.getState().putOnLid(id))
    store.getState().takeAllOff()
    expect(placed()).toEqual([])
    store.getState().undo()
    expect(placed()).toEqual(['s0', 's1', 's2'])
  })

  it('changes the stack order', () => {
    store.getState().addStickers(many(3))
    many(3).forEach(({ id }) => store.getState().putOnLid(id))
    store.getState().sendToBack('s2')
    expect(placed()).toEqual(['s2', 's0', 's1'])
    store.getState().bringToFront('s0')
    expect(placed()).toEqual(['s2', 's1', 's0'])
  })
})

describe('stickers', () => {
  it('only deletes from the tray, and undo does not bring a deleted one back', () => {
    store.getState().addStickers(many(2))
    store.getState().putOnLid('s0')
    store.getState().deleteSticker('s0')
    expect(store.getState().stickers).toHaveLength(2)

    store.getState().takeOff('s0')
    store.getState().deleteSticker('s0')
    store.getState().undo()
    expect(store.getState().stickers.map(({ id }) => id)).toEqual(['s1'])
    expect(placed()).toEqual([])
  })

  it('keeps the shape when the width changes, and keeps it on the lid', () => {
    store.getState().addStickers([sticker('a')])
    store.getState().putOnLid('a', { x: 2, y: 1 })
    store.getState().editSticker('a', { name: 'Big', widthCm: 12 })
    expect(store.getState().stickers[0]).toMatchObject({ name: 'Big', widthCm: 12, heightCm: 6 })
    expect(store.getState().history.present[0]).toMatchObject({ xCm: 6, yCm: 3 })
  })
})

describe('saving', () => {
  it('saves changes and reads them back', async () => {
    store.getState().addStickers([sticker('a')])
    store.getState().putOnLid('a')
    await storeReaches(() => storage.saved.layout.placements.length === 1)
    const reopened = createPlannerStore(storage)
    await reopened.getState().load()
    expect(reopened.getState().stickers).toEqual(store.getState().stickers)
    expect(reopened.getState().history.present).toEqual(store.getState().history.present)
  })

  it('says storage is full, keeps the change on screen, and recovers', async () => {
    store.getState().addStickers([sticker('a')])
    await storeReaches(() => storage.saved.stickers.length === 1)
    storage.failure = new DOMException('No room', 'QuotaExceededError')
    store.getState().putOnLid('a')
    await storeReaches(() => store.getState().saveProblem === 'full')
    expect(placed()).toEqual(['a'])
    expect(storage.saved.stickers).toHaveLength(1)

    storage.failure = null
    store.getState().bringToFront('a')
    await storeReaches(() => store.getState().saveProblem === null)
    expect(storage.saved.layout.placements).toHaveLength(1)
  })

  it('never writes over data it could not read', async () => {
    const locked = new MemoryStorage()
    locked.failure = new NewerDataError()
    const reader = createPlannerStore(locked)
    await reader.getState().load()
    expect(reader.getState()).toMatchObject({ phase: 'ready', saveProblem: 'newer-data' })

    locked.failure = null
    reader.getState().addStickers([sticker('a')])
    expect(locked.saves).toBe(0)
  })
})
