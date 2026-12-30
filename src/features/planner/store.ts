import { create } from 'zustand'

import { toRules } from '../../engine/arrange/arrange.ts'
import { findBuried, findOffenders } from '../../engine/arrange/board.ts'
import type { Rules, Silhouettes } from '../../engine/arrange/board.ts'
import { createWorkerArrange } from '../../engine/arrange/client.ts'
import type { Arrange } from '../../engine/arrange/client.ts'
import { ANYWHERE, settle, swapPlaces } from '../../engine/arrange/settle.ts'
import { createAutosave } from '../../shared/lib/autosave.ts'
import { errorName } from '../../shared/lib/error-name.ts'
import { keepOnLid } from '../../shared/lib/geometry.ts'
import type { Point } from '../../shared/lib/geometry.ts'
import { record, redo, rewrite, startHistory, undo } from '../../shared/lib/history.ts'
import type { History } from '../../shared/lib/history.ts'
import { DEFAULT_SETTINGS, LID, MAX_ON_LID } from '../../shared/lib/model.ts'
import type { ArrangeSettings, Placement, PlannerData, Sticker } from '../../shared/lib/model.ts'
import {
  atBottom,
  findPlacement,
  onTop,
  replacePlacement,
  withoutSticker,
} from '../../shared/lib/placements.ts'
import type { Placements } from '../../shared/lib/placements.ts'
import { NEWER_DATA_ERROR } from '../../shared/lib/schema.ts'
import { createPlannerStorage } from '../../shared/lib/storage.ts'
import type { PlannerStorage } from '../../shared/lib/storage.ts'
import { silhouettes } from './art.ts'
import type { SilhouetteSource } from './silhouettes.ts'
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
  settings: ArrangeSettings
  /** How far along arranging is, from 0 to 1. `null` when it isn't running; the lid is locked while it is. */
  arranging: number | null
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
  /**
   * Makes the draft one undo step. The sticker that was moved is shifted when it would bury another,
   * and goes back when there is no room near it.
   */
  commitDraft: (movedId: string, how?: { dragged: boolean }) => void
  dropDraft: () => void
  setSettings: (change: Partial<ArrangeSettings>) => void
  /** Arranges a mix of all stickers, as many as the settings allow. */
  arrangeAll: () => Promise<void>
  /** Arranges only the stickers that are on the lid. */
  rearrange: () => Promise<void>
  undo: () => void
  redo: () => void
  setNote: (note: string) => void
  setSettingsOpen: (open: boolean) => void
  setView: (view: View) => void
  setViewport: (viewport: Viewport) => void
}

export const shownPlacements = (state: PlannerState): Placements =>
  state.draft ?? state.history.present

const silhouettesOf = (source: SilhouetteSource, stickers: ReadonlyArray<Sticker>): Silhouettes =>
  new Map(stickers.map((sticker) => [sticker.id, source.of(sticker)]))

const keepClear = ({ keepLogoClear }: ArrangeSettings) => (keepLogoClear ? [LID.logo] : [])

const rulesOf = (settings: ArrangeSettings): Rules =>
  toRules(keepClear(settings), settings.minShowing / 100)

/** Stickers that show too little right now. */
export function buriedIds(state: PlannerState): ReadonlyArray<string> {
  const placements = shownPlacements(state)
  const shapes = silhouettesOf(silhouettes, state.stickers)
  return findBuried(placements, shapes, rulesOf(state.settings))
}

function shuffled<T>(items: ReadonlyArray<T>): Array<T> {
  return items
    .map((item) => ({ item, at: Math.random() }))
    .toSorted((a, b) => a.at - b.at)
    .map(({ item }) => item)
}

const DRAG_REACH_CM = 4
const SHIFT_REACH_CM = 7
const SHIFTED = 'Shifted a little so nothing gets buried.'

export const LID_FULL = `The lid is full at ${MAX_ON_LID} stickers. Take one off first.`

interface PlannerParts {
  storage: PlannerStorage
  silhouettes: SilhouetteSource
  arrange: Arrange
  /** Whether to keep the lid as it is until arranging is done. */
  prefersStill: () => boolean
}

export function createPlannerStore({
  storage,
  silhouettes: source,
  arrange,
  prefersStill,
}: PlannerParts) {
  return create<PlannerState>()((set, get) => {
    let loaded = false

    const autosave = createAutosave<PlannerData>(storage.save, (error) => {
      set({
        saveProblem: error ? (errorName(error) === 'QuotaExceededError' ? 'full' : 'failed') : null,
      })
    })

    const save = () => {
      const { stickers, history, settings } = get()
      if (loaded) {
        void autosave({ stickers, layout: { placements: history.present, settings } })
      }
    }

    const commit = (placements: Placements, note: string, selectedId = get().selectedId) => {
      set({ history: record(get().history, placements), draft: null, selectedId, note })
      save()
    }

    const isLocked = () => get().arranging !== null

    const settleOn = (placements: Placements, id: string, reachCm: number) => {
      const { stickers, settings } = get()
      return settle(placements, id, {
        silhouettes: silhouettesOf(source, stickers),
        rules: rulesOf(settings),
        reachCm,
      })
    }

    const fit = (placement: Placement): Placement => {
      const sticker = get().stickers.find(({ id }) => id === placement.stickerId)
      return sticker ? keepOnLid(placement, sticker, LID) : placement
    }

    const step = (move: typeof undo<Placements>, note: string) => {
      const { history, draft, selectedId } = get()
      const next = move(history)
      if (draft || isLocked() || next === history) {
        return
      }
      const stillThere = selectedId !== null && findPlacement(next.present, selectedId)
      set({ history: next, selectedId: stillThere ? selectedId : null, note })
      save()
    }

    const restack = (id: string, stack: typeof onTop, note: string) => {
      const { present } = get().history
      const placement = findPlacement(present, id)
      if (!placement || isLocked()) {
        return
      }
      const settled = settleOn(stack(present, placement), id, SHIFT_REACH_CM)
      if (settled) {
        commit(settled.placements, settled.shifted ? SHIFTED : note)
      } else {
        set({ note: 'That would cover too much of a sticker, so nothing changed.' })
      }
    }

    const arrangeIds = async (ids: ReadonlyArray<string>, whenAllFit: string) => {
      if (ids.length === 0 || isLocked() || get().draft) {
        return
      }
      const wanted = new Set(ids)
      const chosen = get().stickers.filter(({ id }) => wanted.has(id))
      const { settings } = get()
      set({ arranging: 0, selectedId: null, settingsOpen: false, note: '' })
      try {
        await source.read(chosen)
        const { placements, leftOut } = await arrange(
          {
            silhouettes: silhouettesOf(source, chosen),
            keepClear: keepClear(settings),
            minShowing: settings.minShowing / 100,
            maxTilt: settings.maxTilt,
          },
          (draft, arranging) => set(prefersStill() ? { arranging } : { draft, arranging }),
        )
        const are = leftOut.length === 1 ? 'is' : 'are'
        commit(
          placements,
          leftOut.length === 0
            ? `${placements.length} on the lid. ${whenAllFit}`
            : `${placements.length} on the lid. ${leftOut.length} didn't fit and ${are} in the tray. More overlap may make room.`,
        )
      } catch {
        set({ draft: null, note: "Arranging didn't work, so nothing changed. Try again." })
      } finally {
        set({ arranging: null })
      }
    }

    return {
      phase: 'loading',
      stickers: [],
      history: startHistory<Placements>([]),
      draft: null,
      settings: DEFAULT_SETTINGS,
      arranging: null,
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
          set({
            phase: 'ready',
            stickers,
            history: startHistory(layout.placements),
            settings: layout.settings,
          })
          void source.read(stickers)
        } catch (error) {
          const saveProblem = errorName(error) === NEWER_DATA_ERROR ? 'newer-data' : 'unreadable'
          set({ phase: 'ready', saveProblem })
        }
      },

      addStickers(added) {
        const count = added.length === 1 ? 'Sticker' : `${added.length} stickers`
        void source.read(added)
        set({
          stickers: [...get().stickers, ...added],
          note: `${count} added to the tray.`,
        })
        save()
      },

      editSticker(id, { name, widthCm }) {
        if (isLocked()) {
          return
        }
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
        if (!sticker || isLocked() || findPlacement(history.present, id)) {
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
        if (!sticker || isLocked() || findPlacement(history.present, id)) {
          return
        }
        if (history.present.length >= MAX_ON_LID) {
          set({ note: LID_FULL })
          return
        }
        const placement = fit({ stickerId: id, xCm: at.x, yCm: at.y, angle: 0 })
        const settled = settleOn(onTop(history.present, placement), id, ANYWHERE)
        if (settled) {
          commit(settled.placements, `${sticker.name} is on the lid.`, id)
        } else {
          set({
            note: `No room for ${sticker.name}. Take a sticker off, or let stickers overlap more.`,
          })
        }
      },

      takeOff(id) {
        const { present } = get().history
        if (findPlacement(present, id) && !isLocked()) {
          commit(withoutSticker(present, id), 'Taken off the lid.', null)
        }
      },

      takeAllOff() {
        if (get().history.present.length > 0 && !isLocked()) {
          commit([], 'Everything is off the lid. Undo brings it back.', null)
        }
      },

      bringToFront: (id) => restack(id, onTop, 'Moved to the front.'),
      sendToBack: (id) => restack(id, atBottom, 'Moved to the back.'),

      setDraft(draft) {
        if (!isLocked()) {
          set({ draft })
        }
      },

      commitDraft(movedId, { dragged } = { dragged: false }) {
        const { draft, history, stickers, settings } = get()
        const moved = draft && findPlacement(draft, movedId)
        if (!moved || isLocked()) {
          return
        }
        const reach = dragged ? DRAG_REACH_CM : SHIFT_REACH_CM
        const settled = settleOn(replacePlacement(draft, fit(moved)), movedId, reach)
        if (settled) {
          const isNew = !findPlacement(history.present, movedId)
          commit(settled.placements, settled.shifted ? SHIFTED : isNew ? 'Added to the lid.' : '')
          return
        }
        const shapes = { silhouettes: silhouettesOf(source, stickers), rules: rulesOf(settings) }
        const swapped = dragged ? swapPlaces(history.present, movedId, moved, shapes) : null
        if (swapped) {
          commit(swapped, 'Swapped places.')
        } else {
          set({ draft: null, note: 'No room there without burying a sticker, so it went back.' })
        }
      },

      dropDraft() {
        if (!isLocked()) {
          set({ draft: null })
        }
      },

      setSettings(change) {
        const settings = { ...get().settings, ...change }
        const { history, stickers } = get()
        const shapes = silhouettesOf(source, stickers)
        const broken = findOffenders(history.present, shapes, rulesOf(settings)).length
        const strict = change.minShowing !== undefined || change.keepLogoClear !== undefined
        const [who, breaks] = broken === 1 ? ['sticker', 'breaks'] : ['stickers', 'break']
        set({
          settings,
          note:
            strict && broken > 0
              ? `${broken} ${who} ${breaks} that rule now. Arrange to fix it.`
              : '',
        })
        save()
      },

      async arrangeAll() {
        const { stickers, settings } = get()
        const chosen = shuffled(stickers).slice(0, settings.useCount)
        await arrangeIds(
          chosen.map(({ id }) => id),
          `Arrange again for a different ${chosen.length < stickers.length ? 'mix' : 'layout'}.`,
        )
      },

      async rearrange() {
        const ids = get().history.present.map(({ stickerId }) => stickerId)
        await arrangeIds(ids, 'Arrange again for a different layout.')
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

export const usePlanner = createPlannerStore({
  storage: createPlannerStorage(),
  silhouettes,
  arrange: createWorkerArrange(),
  prefersStill: () => matchMedia('(prefers-reduced-motion: reduce)').matches,
})
