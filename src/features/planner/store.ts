import { create } from 'zustand'

import { createAutosave } from '../../shared/lib/autosave.ts'
import { errorName } from '../../shared/lib/error-name.ts'
import { keepOnLid } from '../../shared/lib/geometry.ts'
import type { Point } from '../../shared/lib/geometry.ts'
import { record, redo, rewrite, startHistory, undo } from '../../shared/lib/history.ts'
import type { History } from '../../shared/lib/history.ts'
import { LID, MAX_ON_LID } from '../../shared/lib/model.ts'
import type { Placement, PlannerData, Sticker } from '../../shared/lib/model.ts'
import { atBottom, findPlacement, onTop, withoutSticker } from '../../shared/lib/placements.ts'
import type { Placements } from '../../shared/lib/placements.ts'
import { NEWER_DATA_ERROR } from '../../shared/lib/schema.ts'
import { createPlannerStorage } from '../../shared/lib/storage.ts'
import type { PlannerStorage } from '../../shared/lib/storage.ts'
import { WHOLE_LID } from './view.ts'
import type { View, Viewport } from './view.ts'

/**
 * Why changes aren't reaching the browser's storage. After `newer-data` and `unreadable` nothing is
 * written until the page is reloaded, so what is stored stays as it was.
 */
export type SaveProblem = 'full' | 'failed' | 'newer-data' | 'unreadable'

export interface PlannerState {
  phase: 'loading' | 'ready'
  /** In the order they were added. */
  stickers: ReadonlyArray<Sticker>
  history: History<Placements>
  /** Placements while something is being dragged, turned or nudged. Not in the history or saved yet. */
  draft: Placements | null
  selectedId: string | null
  /** What just happened, in one sentence. Empty when there is nothing to say. */
  note: string
  saveProblem: SaveProblem | null
  settingsOpen: boolean
  view: View
  viewport: Viewport

  load: () => Promise<void>
  addStickers: (stickers: ReadonlyArray<Sticker>) => void
  editSticker: (id: string, change: { name: string; widthCm: number }) => void
  /** Removes a sticker for good. Only stickers in the tray can be deleted. */
  deleteSticker: (id: string) => void
  select: (id: string | null) => void
  /** Puts a sticker from the tray on top of the lid. */
  putOnLid: (id: string, at?: Point) => void
  takeOff: (id: string) => void
  takeAllOff: () => void
  bringToFront: (id: string) => void
  sendToBack: (id: string) => void
  setDraft: (placements: Placements) => void
  /** Makes the draft one undo step, moving stickers that hang over the edge back onto the lid. */
  commitDraft: (note?: string) => void
  dropDraft: () => void
  undo: () => void
  redo: () => void
  setNote: (note: string) => void
  setSettingsOpen: (open: boolean) => void
  setView: (view: View) => void
  setViewport: (viewport: Viewport) => void
}

export const shownPlacements = (state: PlannerState): Placements =>
  state.draft ?? state.history.present

export const LID_FULL = `The lid is full at ${MAX_ON_LID} stickers. Take one off first.`

export function createPlannerStore(storage: PlannerStorage) {
  return create<PlannerState>()((set, get) => {
    let loaded = false

    const autosave = createAutosave<PlannerData>(storage.save, (error) => {
      set({
        saveProblem: error ? (errorName(error) === 'QuotaExceededError' ? 'full' : 'failed') : null,
      })
    })

    const save = () => {
      const { stickers, history } = get()
      if (loaded) {
        void autosave({ stickers, layout: { placements: history.present } })
      }
    }

    const commit = (placements: Placements, note: string, selectedId = get().selectedId) => {
      set({ history: record(get().history, placements), draft: null, selectedId, note })
      save()
    }

    const fit = (placement: Placement): Placement => {
      const sticker = get().stickers.find(({ id }) => id === placement.stickerId)
      return sticker ? keepOnLid(placement, sticker, LID) : placement
    }

    const step = (move: typeof undo<Placements>, note: string) => {
      const { history, draft, selectedId } = get()
      const next = move(history)
      if (draft || next === history) {
        return
      }
      const stillThere = selectedId !== null && findPlacement(next.present, selectedId)
      set({ history: next, selectedId: stillThere ? selectedId : null, note })
      save()
    }

    const restack = (id: string, stack: typeof onTop, note: string) => {
      const { present } = get().history
      const placement = findPlacement(present, id)
      if (placement) {
        commit(stack(present, placement), note)
      }
    }

    return {
      phase: 'loading',
      stickers: [],
      history: startHistory<Placements>([]),
      draft: null,
      selectedId: null,
      note: '',
      saveProblem: null,
      settingsOpen: false,
      view: WHOLE_LID,
      viewport: { width: 0, height: 0 },

      async load() {
        try {
          const { stickers, layout } = await storage.load()
          loaded = true
          set({ phase: 'ready', stickers, history: startHistory(layout.placements) })
        } catch (error) {
          const saveProblem = errorName(error) === NEWER_DATA_ERROR ? 'newer-data' : 'unreadable'
          set({ phase: 'ready', saveProblem })
        }
      },

      addStickers(added) {
        const count = added.length === 1 ? 'Sticker' : `${added.length} stickers`
        set({
          stickers: [...get().stickers, ...added],
          note: `${count} added to the tray.`,
        })
        save()
      },

      editSticker(id, { name, widthCm }) {
        const stickers = get().stickers.map((sticker) =>
          sticker.id === id
            ? {
                ...sticker,
                name,
                widthCm,
                heightCm: (widthCm * sticker.heightCm) / sticker.widthCm,
              }
            : sticker,
        )
        set({ stickers })
        set({
          history: rewrite(get().history, (placements) =>
            placements.map((placement) =>
              placement.stickerId === id ? fit(placement) : placement,
            ),
          ),
          note: 'Sticker updated.',
        })
        save()
      },

      deleteSticker(id) {
        const { stickers, history } = get()
        const sticker = stickers.find((candidate) => candidate.id === id)
        if (!sticker || findPlacement(history.present, id)) {
          return
        }
        set({
          stickers: stickers.filter((candidate) => candidate !== sticker),
          history: rewrite(history, (placements) => withoutSticker(placements, id)),
          note: `${sticker.name} deleted.`,
        })
        save()
      },

      select(id) {
        set({ selectedId: id })
      },

      putOnLid(id, at = { x: LID.widthCm / 2, y: LID.heightCm / 2 }) {
        const { history, stickers } = get()
        const sticker = stickers.find((candidate) => candidate.id === id)
        if (!sticker || findPlacement(history.present, id)) {
          return
        }
        if (history.present.length >= MAX_ON_LID) {
          set({ note: LID_FULL })
          return
        }
        const placement = fit({ stickerId: id, xCm: at.x, yCm: at.y, angle: 0 })
        commit(onTop(history.present, placement), `${sticker.name} is on the lid.`, id)
      },

      takeOff(id) {
        const { present } = get().history
        if (findPlacement(present, id)) {
          commit(withoutSticker(present, id), 'Taken off the lid.', null)
        }
      },

      takeAllOff() {
        if (get().history.present.length > 0) {
          commit([], 'Everything is off the lid. Undo brings it back.', null)
        }
      },

      bringToFront: (id) => restack(id, onTop, 'Moved to the front.'),
      sendToBack: (id) => restack(id, atBottom, 'Moved to the back.'),

      setDraft(draft) {
        set({ draft })
      },

      commitDraft(note = '') {
        const { draft } = get()
        if (draft) {
          commit(draft.map(fit), note)
        }
      },

      dropDraft() {
        set({ draft: null })
      },

      undo: () => step(undo, 'Undone.'),
      redo: () => step(redo, 'Redone.'),
      setNote: (note) => set({ note }),
      setSettingsOpen: (settingsOpen) => set({ settingsOpen }),
      setView: (view) => set({ view }),
      setViewport: (viewport) => set({ viewport }),
    }
  })
}

export const usePlanner = createPlannerStore(createPlannerStorage())
