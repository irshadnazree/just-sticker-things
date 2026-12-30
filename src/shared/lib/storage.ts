import type { PlannerData, Sticker } from './model.ts'
import { SCHEMA_VERSION, inStoredOrder, parseLayout, parseSticker } from './schema.ts'

const STICKERS = 'stickers'
const LAYOUT = 'layout'
const LAYOUT_KEY = 'current'

export interface PlannerStorage {
  /** @throws NewerDataError when a newer release wrote the data. */
  load: () => Promise<PlannerData>
  /** Writes everything or nothing: when it rejects, the last saved data is still there. */
  save: (data: PlannerData) => Promise<void>
}

function openDatabase(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name, 1)
    request.addEventListener('upgradeneeded', () => {
      request.result.createObjectStore(STICKERS, { keyPath: 'id' })
      request.result.createObjectStore(LAYOUT)
    })
    request.addEventListener('success', () => resolve(request.result))
    request.addEventListener('error', () => reject(request.error))
  })
}

function finished(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.addEventListener('complete', () => resolve())
    transaction.addEventListener('abort', () =>
      reject(transaction.error ?? new Error('The save was cancelled')),
    )
  })
}

export function createPlannerStorage(name = 'just-sticker-things'): PlannerStorage {
  let database: Promise<IDBDatabase> | null = null
  let saved = new Map<string, Sticker>()

  const connect = () => {
    database ??= openDatabase(name).catch((error: unknown) => {
      database = null
      throw error
    })
    return database
  }

  return {
    async load() {
      const transaction = (await connect()).transaction([STICKERS, LAYOUT], 'readonly')
      const stickerRows = transaction.objectStore(STICKERS).getAll()
      const layoutRow = transaction.objectStore(LAYOUT).get(LAYOUT_KEY)
      await finished(transaction)
      const storedLayout: unknown = layoutRow.result
      const stickers = inStoredOrder(
        stickerRows.result.flatMap((row: unknown) => parseSticker(row) ?? []),
        storedLayout,
      )
      saved = new Map(stickers.map((sticker) => [sticker.id, sticker]))
      return { stickers, layout: parseLayout(storedLayout, new Set(saved.keys())) }
    },

    async save({ stickers, layout }) {
      const transaction = (await connect()).transaction([STICKERS, LAYOUT], 'readwrite')
      const done = finished(transaction)
      const next = new Map(stickers.map((sticker) => [sticker.id, sticker]))
      try {
        const store = transaction.objectStore(STICKERS)
        for (const sticker of stickers) {
          if (saved.get(sticker.id) !== sticker) {
            store.put({ version: SCHEMA_VERSION, ...sticker })
          }
        }
        for (const id of saved.keys()) {
          if (!next.has(id)) {
            store.delete(id)
          }
        }
        transaction
          .objectStore(LAYOUT)
          .put({ version: SCHEMA_VERSION, stickerOrder: [...next.keys()], ...layout }, LAYOUT_KEY)
      } catch (error) {
        transaction.abort()
        await done.catch(() => undefined)
        throw error
      }
      await done
      saved = next
    },
  }
}
