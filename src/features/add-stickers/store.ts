import { create } from 'zustand'

import { createId } from '../../shared/lib/model.ts'
import { readCutout } from './read-cutout.ts'
import type { Cutout } from './read-cutout.ts'

/** A sticker being added, waiting for its real width. */
export interface Draft {
  readonly id: string
  readonly name: string
  readonly widthCm: number | null
  readonly cutout: Cutout
}

interface AddStickersState {
  open: boolean
  /** Files still being read. */
  reading: number
  drafts: ReadonlyArray<Draft>
  /** Names of files that couldn't be used. */
  rejected: ReadonlyArray<string>
  addFiles: (files: ReadonlyArray<File>) => Promise<void>
  edit: (id: string, change: Partial<Pick<Draft, 'name' | 'widthCm'>>) => void
  discard: (id: string) => void
  close: () => void
}

const EMPTY = { open: false, reading: 0, drafts: [], rejected: [] }

const nameOf = (file: File) => file.name.replace(/\.[^.]+$/, '').trim() || 'Sticker'

export const useAddStickers = create<AddStickersState>()((set, get) => {
  let batch = 0
  return {
    ...EMPTY,

    async addFiles(files) {
      if (files.length === 0) {
        return
      }
      const current = batch
      set({ open: true, reading: get().reading + files.length })
      for (const file of files) {
        const result = await readCutout(file).catch(() => null)
        if (current !== batch) {
          return
        }
        set((state) => ({
          reading: state.reading - 1,
          ...(result
            ? {
                drafts: [
                  ...state.drafts,
                  { id: createId(), name: nameOf(file), widthCm: null, cutout: result },
                ],
              }
            : { rejected: [...state.rejected, file.name] }),
        }))
      }
    },

    edit(id, change) {
      set({
        drafts: get().drafts.map((draft) => (draft.id === id ? { ...draft, ...change } : draft)),
      })
    },

    discard(id) {
      const drafts = get().drafts.filter((draft) => draft.id !== id)
      set({ drafts })
      if (drafts.length === 0 && get().reading === 0) {
        get().close()
      }
    },

    close() {
      batch++
      set(EMPTY)
    },
  }
})
