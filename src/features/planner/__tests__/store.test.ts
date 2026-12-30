import { beforeEach, describe, expect, it } from 'vitest'

import { arrange } from '../../../engine/arrange/arrange.ts'
import type { Arrange } from '../../../engine/arrange/client.ts'
import {
  DEFAULT_SETTINGS,
  LID,
  MAX_ON_LID,
  MIN_SPOT_CM,
  NOTHING_ON_LID,
} from '../../../shared/lib/model.ts'
import type { PlannerData, Sticker } from '../../../shared/lib/model.ts'
import { findPlacement, stickNumber } from '../../../shared/lib/placements.ts'
import { NewerDataError } from '../../../shared/lib/schema.ts'
import { rectangleSilhouette } from '../../../shared/lib/sticker-art.ts'
import type { PlannerStorage } from '../../../shared/lib/storage.ts'
import { createPlannerStore } from '../store.ts'

const UNPINNED = { ...DEFAULT_SETTINGS, pinOnDrop: false }

const sticker = (id: string): Sticker => ({
  id,
  name: id,
  widthCm: 4,
  heightCm: 2,
  cutout: new Blob([id]),
  groupId: null,
})
const place = (stickerId: string) => ({ stickerId, xCm: 5, yCm: 5, angle: 0, pinned: false })
const many = (count: number) => Array.from({ length: count }, (_, index) => sticker(`s${index}`))

class MemoryStorage implements PlannerStorage {
  saved: PlannerData = {
    stickers: [],
    layout: { ...NOTHING_ON_LID, groups: [], settings: UNPINNED },
  }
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

const arrangeHere: Arrange = async (request, onProgress) =>
  arrange(request, { random: Math.random, now: () => performance.now() * 20, onProgress })

const storeOn = (storage: PlannerStorage, arrangeWith = arrangeHere, still = false) =>
  createPlannerStore({
    storage,
    silhouettes: { of: rectangleSilhouette, read: () => Promise.resolve() },
    arrange: arrangeWith,
    prefersStill: () => still,
  })

let storage = new MemoryStorage()
let store = storeOn(storage)
const placed = () => store.getState().history.present.placements.map(({ stickerId }) => stickerId)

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
  store = storeOn(storage)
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

  it('makes one undo step out of a drag', async () => {
    store.getState().addStickers([sticker('a')])
    store.getState().putOnLid('a', { x: 5, y: 5 })
    for (const xCm of [6, 7, 8]) {
      store.getState().setDraft({ placements: [{ ...place('a'), xCm, yCm: 5 }] })
    }
    await store.getState().commitDraft('a')
    expect(store.getState().history.present.placements[0]).toMatchObject({ xCm: 8 })
    store.getState().undo()
    expect(store.getState().history.present.placements[0]).toMatchObject({ xCm: 5 })
  })

  it('brings a sticker dragged over the edge back onto the lid', () => {
    store.getState().addStickers([sticker('a')])
    store.getState().putOnLid('a', { x: 0, y: 10 })
    expect(store.getState().history.present.placements[0]).toMatchObject({ xCm: 2, yCm: 10 })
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

const drag = async (stickerId: string, xCm: number, yCm: number) => {
  const others = store
    .getState()
    .history.present.placements.filter((one) => one.stickerId !== stickerId)
  const { pinOnDrop } = store.getState().settings
  const moved = { ...place(stickerId), xCm, yCm, pinned: pinOnDrop }
  store.getState().setDraft({ placements: [...others, moved] })
  await store.getState().commitDraft(stickerId, { dragged: true })
}

describe('moving by hand', () => {
  it('shifts a sticker that would bury another', async () => {
    store.getState().addStickers(many(2))
    store.getState().putOnLid('s0', { x: 6, y: 6 })
    store.getState().putOnLid('s1', { x: 20, y: 6 })
    await drag('s1', 6, 6)
    expect(store.getState().note).toContain('Shifted')
    const [below, above] = store.getState().history.present.placements
    const apart = Math.hypot(above.xCm - below.xCm, above.yCm - below.yCm)
    expect(apart).toBeGreaterThan(1.3)
    expect(apart).toBeLessThan(4)
  })

  it('sends a sticker back when there is no room, and keeps the layout as it was', async () => {
    const plank = (id: string): Sticker => ({ ...sticker(id), widthCm: 30, heightCm: 21 })
    store.getState().addStickers([plank('big'), sticker('a')])
    store.getState().putOnLid('big')
    const before = store.getState().history
    store.getState().setSettings({ minShowing: 100 })
    await drag('a', 15, 11)
    expect(store.getState().note).toContain('went back')
    expect(store.getState().history).toBe(before)
    store.getState().putOnLid('a')
    expect(store.getState().note).toContain('No room')
  })
})

describe('arranging', () => {
  it('uses as many as asked, as one undo step', async () => {
    store.getState().addStickers(many(8))
    store.getState().setSettings({ useCount: 5 })
    await store.getState().arrangeAll()
    expect(placed()).toHaveLength(5)
    expect(store.getState().arranging).toBeNull()
    store.getState().undo()
    expect(placed()).toEqual([])
  })

  it('re-arranges only what is on the lid', async () => {
    store.getState().addStickers(many(8))
    store.getState().putOnLid('s3')
    store.getState().putOnLid('s6')
    await store.getState().rearrange()
    expect(placed().toSorted()).toEqual(['s3', 's6'])
  })

  it('locks the lid until it is done', async () => {
    const watched = storeOn(storage, async (request, onProgress) => {
      onProgress([], 0.5)
      watched.getState().putOnLid('s0')
      watched.getState().undo()
      watched.getState().deleteSticker('s0')
      watched.getState().dropDraft()
      expect(watched.getState()).toMatchObject({
        arranging: 0.5,
        draft: { placements: [] },
      })
      return arrangeHere(request, onProgress)
    })
    await watched.getState().load()
    watched.getState().addStickers(many(2))
    await watched.getState().arrangeAll()
    expect(watched.getState().history.present.placements).toHaveLength(2)
    expect(watched.getState().history.past).toHaveLength(1)
  })

  it('leaves the layout alone when arranging breaks', async () => {
    const broken = storeOn(storage, () => Promise.reject(new Error('crashed')))
    await broken.getState().load()
    broken.getState().addStickers(many(2))
    broken.getState().putOnLid('s0')
    const before = broken.getState().history
    await broken.getState().arrangeAll()
    expect(broken.getState()).toMatchObject({ history: before, arranging: null, draft: null })
    expect(broken.getState().note).toContain("didn't work")
  })

  it('says how many stickers break a stricter rule', () => {
    store.getState().addStickers([sticker('a')])
    store.getState().putOnLid('a', { x: LID.widthCm / 2, y: LID.heightCm / 2 })
    store.getState().setSettings({ keepLogoClear: true })
    expect(store.getState().note).toBe('1 sticker breaks that rule now. Arrange to fix it.')
  })
})

const where = (id: string) => findPlacement(store.getState().history.present.placements, id)
const inSpot = () =>
  store
    .getState()
    .history.present.placements.filter(({ xCm, yCm }) => xCm < 13.5 && yCm < 12.5)
    .map(({ stickerId }) => stickerId)
const groupsOf = () => store.getState().stickers.map(({ groupId }) => groupId)

describe('pins', () => {
  beforeEach(() => {
    store.getState().addStickers(many(4))
    store.getState().putOnLid('s0', { x: 6, y: 6 })
    store.getState().putOnLid('s1', { x: 20, y: 6 })
    store.getState().setSettings({ pinOnDrop: true })
  })

  it('stay where they were dropped, and the others make way in the same undo step', async () => {
    const before = store.getState().history
    await drag('s1', 6.3, 6.1)
    expect(where('s1')).toMatchObject({ xCm: 6.3, yCm: 6.1, pinned: true })
    expect(where('s0')).not.toEqual(findPlacement(before.present.placements, 's0'))
    expect(store.getState().note).toBe('Pinned. The others made way.')
    store.getState().undo()
    expect(store.getState().history.present).toBe(before.present)
  })

  it('leave the others alone when nothing is in the way', async () => {
    const before = where('s0')
    await drag('s1', 25, 15)
    expect(where('s0')).toBe(before)
    expect(store.getState().note).toBe('Pinned.')
  })

  it('stay on when everything is taken off or arranged again', async () => {
    await store.getState().pin('s0')
    const pin = where('s0')
    await store.getState().arrangeAll()
    expect(where('s0')).toEqual(pin)
    expect(placed()).toHaveLength(4)
    store.getState().takeAllOff()
    expect(placed()).toEqual(['s0'])
    store.getState().unpinAll()
    store.getState().takeAllOff()
    expect(placed()).toEqual([])
  })

  it('only give way to other pins', async () => {
    await store.getState().pin('s0')
    const pin = where('s0')
    await drag('s1', 6.2, 6)
    expect(where('s0')).toEqual(pin)
    expect(where('s1')?.pinned).toBe(true)
    expect(store.getState().note).toContain('nearest place')
  })
})

describe('empty spots', () => {
  const spot = { id: 'spot', xCm: 0, yCm: 0, widthCm: 12, heightCm: 12 }
  it('push stickers out, and undo brings both back', async () => {
    store.getState().addStickers(many(2))
    store.getState().putOnLid('s0', { x: 6, y: 6 })
    await store.getState().saveSpot(spot)
    expect(inSpot()).toEqual([])
    expect(placed()).toEqual(['s0'])
    store.getState().undo()
    expect(store.getState().history.present.emptySpots).toEqual([])
    expect(inSpot()).toEqual(['s0'])
  })

  it('say when a pinned sticker is in the way', async () => {
    store.getState().addStickers(many(1))
    store.getState().putOnLid('s0', { x: 6, y: 6 })
    await store.getState().pin('s0')
    await store.getState().saveSpot(spot)
    expect(inSpot()).toEqual(['s0'])
    expect(store.getState().note).toContain('pinned sticker')
  })

  it('bring back the stickers they pushed off once they are gone', async () => {
    store.getState().addStickers([{ ...sticker('wide'), widthCm: 28, heightCm: 8 }])
    store.getState().putOnLid('wide', { x: 15, y: 11 })
    await store.getState().saveSpot({ ...spot, xCm: 10, widthCm: 8, heightCm: 22 })
    expect(placed()).toEqual([])
    await store.getState().removeSpot('spot')
    expect(placed()).toEqual(['wide'])
  })

  it('stay a usable size inside the lid', async () => {
    await store.getState().saveSpot({ ...spot, xCm: 40, widthCm: 0 })
    expect(store.getState().history.present.emptySpots).toEqual([
      { ...spot, xCm: LID.widthCm - MIN_SPOT_CM, widthCm: MIN_SPOT_CM },
    ])
  })
})

describe('stick order', () => {
  it('follows the layers, bottom first', () => {
    const numbers = () =>
      ['s0', 's1', 's2', 's3'].map((id) =>
        stickNumber(store.getState().history.present.placements, id),
      )
    store.getState().addStickers(many(4))
    store.getState().putOnLid('s0', { x: 5, y: 5 })
    store.getState().putOnLid('s1', { x: 15, y: 5 })
    store.getState().putOnLid('s2', { x: 25, y: 5 })
    expect(numbers()).toEqual([1, 2, 3, null])
    store.getState().bringToFront('s0')
    expect(numbers()).toEqual([3, 1, 2, null])
    store.getState().sendToBack('s2')
    expect(numbers()).toEqual([3, 2, 1, null])
  })
})

describe('groups', () => {
  it('hold a sticker once, and disappear when empty', () => {
    store.getState().addStickers(many(3))
    store.getState().saveGroup({ id: 'cats', name: 'Cats' }, new Set(['s0', 's1']))
    store.getState().saveGroup({ id: 'dogs', name: 'Dogs' }, new Set(['s1', 's2']))
    expect(groupsOf()).toEqual(['cats', 'dogs', 'dogs'])
    store.getState().saveGroup({ id: 'dogs', name: 'All' }, new Set(['s0', 's1', 's2']))
    expect(store.getState().groups).toEqual([{ id: 'dogs', name: 'All' }])
    store.getState().deleteGroup('dogs')
    expect(groupsOf()).toEqual([null, null, null])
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
    expect(store.getState().history.present.placements[0]).toMatchObject({ xCm: 6, yCm: 3 })
  })
})

describe('saving', () => {
  it('saves changes and reads them back', async () => {
    store.getState().addStickers([sticker('a')])
    store.getState().putOnLid('a')
    await storeReaches(() => storage.saved.layout.placements.length === 1)
    const reopened = storeOn(storage)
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
    const reader = storeOn(locked)
    await reader.getState().load()
    expect(reader.getState()).toMatchObject({ phase: 'ready', saveProblem: 'newer-data' })

    locked.failure = null
    reader.getState().addStickers([sticker('a')])
    expect(locked.saves).toBe(0)
  })
})
