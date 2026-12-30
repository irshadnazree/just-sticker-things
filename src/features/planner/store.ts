import { create } from 'zustand'

import { toRules } from '../../engine/arrange/arrange.ts'
import { findBuried, findMisplaced, findOffenders } from '../../engine/arrange/board.ts'
import type { Rules, Silhouettes } from '../../engine/arrange/board.ts'
import { createWorkerArrange } from '../../engine/arrange/client.ts'
import type { Arrange } from '../../engine/arrange/client.ts'
import { ANYWHERE, settle, swapPlaces } from '../../engine/arrange/settle.ts'
import { createAutosave } from '../../shared/lib/autosave.ts'
import { errorName } from '../../shared/lib/error-name.ts'
import { keepOnLid, keepSpotOnLid } from '../../shared/lib/geometry.ts'
import type { Point } from '../../shared/lib/geometry.ts'
import { record, redo, rewrite, startHistory, undo } from '../../shared/lib/history.ts'
import type { History } from '../../shared/lib/history.ts'
import { DEFAULT_SETTINGS, LID, MAX_ON_LID, NOTHING_ON_LID } from '../../shared/lib/model.ts'
import type {
  ArrangeSettings,
  Arrangement,
  EmptySpot,
  Group,
  Placement,
  PlannerData,
  Sticker,
} from '../../shared/lib/model.ts'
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
import { pickStickers } from './pick.ts'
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
  groups: ReadonlyArray<Group>
  history: History<Arrangement>
  /** The lid while something is being dragged, turned or nudged. Not in the history or saved yet. */
  draft: Arrangement | null
  settings: ArrangeSettings
  /** How far along arranging is, from 0 to 1. `null` when it isn't running; the lid is locked while it is. */
  arranging: number | null
  /** Stickers the last arranging had no room for. They return when an empty spot changes. */
  bumped: ReadonlyArray<string>
  /** The selected sticker or empty spot. */
  selectedId: string | null
  /** Whether the next press on the lid starts an empty spot. */
  addingSpot: boolean
  /** Whether the laptop is shown in 3D instead of the flat lid. */
  in3d: boolean
  /** Whether the lid shows the order to stick the stickers on, instead of the pins. */
  showNumbers: boolean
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
  /** Makes or changes a group. Its stickers leave the groups they were in. */
  saveGroup: (group: Group, stickerIds: ReadonlySet<string>) => void
  /** Its stickers stay, each on its own. */
  deleteGroup: (id: string) => void
  select: (id: string | null) => void
  /** Puts a sticker from the tray on top of the lid. */
  putOnLid: (id: string, at?: Point) => void
  takeOff: (id: string) => void
  /** Leaves pinned stickers where they are. */
  takeAllOff: () => void
  bringToFront: (id: string) => void
  sendToBack: (id: string) => void
  /** Pins a sticker where it is, and moves the others out of its way. */
  pin: (id: string) => Promise<void>
  unpin: (id: string) => void
  unpinAll: () => void
  setDraft: (change: Partial<Arrangement>) => void
  /**
   * Makes the draft one undo step. A pinned sticker stays where it was dropped and the others make
   * way. Any other is shifted when it would bury one, and goes back when there is no room near it.
   */
  commitDraft: (movedId: string, how?: { dragged: boolean }) => Promise<void>
  dropDraft: () => void
  setAddingSpot: (adding: boolean) => void
  /** Adds or changes an empty spot, and moves stickers out of it. */
  saveSpot: (spot: EmptySpot) => Promise<void>
  removeSpot: (id: string) => Promise<void>
  setSettings: (change: Partial<ArrangeSettings>) => void
  /** Arranges a mix of all stickers, as many as the settings allow. */
  arrangeAll: () => Promise<void>
  /** Arranges only the stickers that are on the lid. */
  rearrange: () => Promise<void>
  undo: () => void
  redo: () => void
  setIn3d: (in3d: boolean) => void
  setShowNumbers: (show: boolean) => void
  setNote: (note: string) => void
  setSettingsOpen: (open: boolean) => void
  setView: (view: View) => void
  setViewport: (viewport: Viewport) => void
}

export const shownArrangement = (state: PlannerState): Arrangement =>
  state.draft ?? state.history.present

export const shownPlacements = (state: PlannerState): Placements =>
  shownArrangement(state).placements

export const findSpot = ({ emptySpots }: Arrangement, id: string): EmptySpot | undefined =>
  emptySpots.find((spot) => spot.id === id)

/** Replaces the spot with the same id, or adds it. */
export const withSpot = (emptySpots: ReadonlyArray<EmptySpot>, spot: EmptySpot) =>
  emptySpots.some(({ id }) => id === spot.id)
    ? emptySpots.map((other) => (other.id === spot.id ? spot : other))
    : [...emptySpots, spot]

const withoutEmptyGroups = (groups: ReadonlyArray<Group>, stickers: ReadonlyArray<Sticker>) =>
  groups.filter(({ id }) => stickers.some(({ groupId }) => groupId === id))

const silhouettesOf = (source: SilhouetteSource, stickers: ReadonlyArray<Sticker>): Silhouettes =>
  new Map(stickers.map((sticker) => [sticker.id, source.of(sticker)]))

const keepClear = ({ keepLogoClear }: ArrangeSettings, emptySpots: ReadonlyArray<EmptySpot>) => [
  ...(keepLogoClear ? [LID.logo] : []),
  ...emptySpots,
]

const rulesOf = (settings: ArrangeSettings, emptySpots: ReadonlyArray<EmptySpot>): Rules =>
  toRules(keepClear(settings, emptySpots), settings.minShowing / 100)

/** Stickers that would show too little if the draft was dropped now, and that won't make way. */
export function buriedIds(state: PlannerState): ReadonlyArray<string> {
  const { draft, history, stickers, settings } = state
  const moved = draft?.placements.find((next) => !history.present.placements.includes(next))
  if (!draft || !moved || moved.pinned) {
    return []
  }
  const shapes = silhouettesOf(silhouettes, stickers)
  return findBuried(draft.placements, shapes, rulesOf(settings, draft.emptySpots))
}

const DRAG_REACH_CM = 4
const SHIFT_REACH_CM = 7
const SHIFTED = 'Shifted a little so nothing gets buried.'
const PIN_IN_THE_WAY = 'A pinned sticker is on a part to keep clear. Move or unpin it.'

export const LID_FULL = `The lid is full at ${MAX_ON_LID} stickers. Take one off first.`

interface PlannerParts {
  storage: PlannerStorage
  silhouettes: SilhouetteSource
  arrange: Arrange
  /** Whether to keep the lid as it is until arranging is done. */
  prefersStill: () => boolean
}

interface ArrangeJob {
  ids: ReadonlyArray<string>
  from: Arrangement
  gentle: boolean
  noteWhenAllFit: string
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
      const { stickers, groups, history, settings } = get()
      if (loaded) {
        void autosave({ stickers, layout: { ...history.present, groups, settings } })
      }
    }

    const commit = (change: Partial<Arrangement>, note: string, selectedId = get().selectedId) => {
      const { history } = get()
      const next = { ...history.present, ...change }
      set({ history: record(history, next), draft: null, selectedId, note })
      save()
    }

    const isLocked = () => get().arranging !== null

    const shapesAndRules = ({ emptySpots }: Arrangement) => {
      const { stickers, settings } = get()
      return {
        silhouettes: silhouettesOf(source, stickers),
        rules: rulesOf(settings, emptySpots),
      }
    }

    const settleOn = (placements: Placements, id: string, reachCm: number) =>
      settle(placements, id, { ...shapesAndRules(get().history.present), reachCm })

    const looseOffenders = (arrangement: Arrangement) => {
      const { silhouettes: shapes, rules } = shapesAndRules(arrangement)
      return findOffenders(arrangement.placements, shapes, rules).filter(
        (id) => !findPlacement(arrangement.placements, id)?.pinned,
      )
    }

    const isPinInTheWay = (arrangement: Arrangement) => {
      const { silhouettes: shapes, rules } = shapesAndRules(arrangement)
      return findMisplaced(arrangement.placements, shapes, rules).some(
        (id) => findPlacement(arrangement.placements, id)?.pinned,
      )
    }

    const fit = (placement: Placement): Placement => {
      const sticker = get().stickers.find(({ id }) => id === placement.stickerId)
      return sticker ? keepOnLid(placement, sticker, LID) : placement
    }

    const step = (move: typeof undo<Arrangement>, note: string) => {
      const { history, draft, selectedId } = get()
      const next = move(history)
      if (draft || isLocked() || next === history) {
        return
      }
      const stillThere =
        selectedId !== null &&
        (findPlacement(next.present.placements, selectedId) || findSpot(next.present, selectedId))
      set({ history: next, selectedId: stillThere ? selectedId : null, note })
      save()
    }

    const restack = (id: string, stack: typeof onTop, note: string) => {
      const { placements } = get().history.present
      const placement = findPlacement(placements, id)
      if (!placement || isLocked()) {
        return
      }
      const reach = placement.pinned ? 0 : SHIFT_REACH_CM
      const settled = settleOn(stack(placements, placement), id, reach)
      if (settled) {
        commit({ placements: settled.placements }, settled.shifted ? SHIFTED : note)
      } else {
        set({ note: 'That would cover too much of a sticker, so nothing changed.' })
      }
    }

    const outcome = (placed: Arrangement, leftOut: number, noteWhenAllFit: string) => {
      if (leftOut > 0) {
        const smaller = placed.emptySpots.length > 0 ? ' or a smaller empty spot' : ''
        return `${placed.placements.length} on the lid. ${leftOut} didn't fit and ${leftOut === 1 ? 'is' : 'are'} in the tray. More overlap${smaller} may make room.`
      }
      return isPinInTheWay(placed) ? PIN_IN_THE_WAY : noteWhenAllFit
    }

    const run = async ({ ids, from, gentle, noteWhenAllFit }: ArrangeJob) => {
      const wanted = new Set(ids)
      const { settings, groups, stickers, selectedId } = get()
      const chosen = stickers.filter(({ id }) => wanted.has(id))
      const known = new Set(settings.keepGroupsTogether ? groups.map(({ id }) => id) : [])
      const { emptySpots } = from
      set({
        arranging: 0,
        addingSpot: false,
        settingsOpen: false,
        note: '',
        draft: gentle ? from : null,
        selectedId: gentle ? selectedId : null,
      })
      try {
        await source.read(chosen)
        const { placements, leftOut } = await arrange(
          {
            silhouettes: silhouettesOf(source, chosen),
            current: from.placements,
            gentle,
            groupOf: new Map(
              chosen.flatMap(({ id, groupId }) =>
                groupId !== null && known.has(groupId) ? [[id, groupId]] : [],
              ),
            ),
            keepClear: keepClear(settings, emptySpots),
            minShowing: settings.minShowing / 100,
            maxTilt: settings.maxTilt,
          },
          (moving, arranging) =>
            set(
              prefersStill()
                ? { arranging }
                : { draft: { placements: moving, emptySpots }, arranging },
            ),
        )
        const placed = { placements, emptySpots }
        set({ bumped: leftOut })
        commit(placed, outcome(placed, leftOut.length, noteWhenAllFit))
      } catch {
        set({ draft: null, note: "Arranging didn't work, so nothing changed. Try again." })
      } finally {
        set({ arranging: null })
      }
    }

    const makeWay = async (
      next: Arrangement,
      { asIs, moved, returning = [] }: { asIs: string; moved: string; returning?: Array<string> },
    ) => {
      if (looseOffenders(next).length === 0 && returning.length === 0) {
        commit(next, isPinInTheWay(next) ? PIN_IN_THE_WAY : asIs)
        return
      }
      const onLid = next.placements.map(({ stickerId }) => stickerId)
      await run({
        ids: [...onLid, ...returning].slice(0, MAX_ON_LID),
        from: next,
        gentle: true,
        noteWhenAllFit: moved,
      })
    }

    const returning = () => {
      const { bumped, stickers, history } = get()
      return bumped.filter(
        (id) =>
          stickers.some((sticker) => sticker.id === id) &&
          !findPlacement(history.present.placements, id),
      )
    }

    const pinIn = async (placements: Placements, placement: Placement) => {
      const { emptySpots } = get().history.present
      const { stickerId } = placement
      const others = withoutSticker(placements, stickerId)
      const pins = others.filter(({ pinned }) => pinned)
      const settled = settleOn([...pins, { ...placement, pinned: true }], stickerId, SHIFT_REACH_CM)
      if (!settled) {
        set({ draft: null, note: 'No room for it there, so it went back.' })
        return
      }
      const next = [...others.filter(({ pinned }) => !pinned), ...settled.placements]
      const where = settled.shifted ? 'Pinned at the nearest place it fits.' : 'Pinned.'
      await makeWay(
        { placements: next, emptySpots },
        { asIs: where, moved: `${where} The others made way.` },
      )
    }

    return {
      phase: 'loading',
      stickers: [],
      groups: [],
      history: startHistory(NOTHING_ON_LID),
      draft: null,
      settings: DEFAULT_SETTINGS,
      arranging: null,
      bumped: [],
      selectedId: null,
      addingSpot: false,
      in3d: false,
      showNumbers: false,
      note: '',
      saveProblem: null,
      settingsOpen: false,
      view: WHOLE_LID,
      viewport: { width: 0, height: 0 },

      async load() {
        try {
          const { stickers, layout } = await storage.load()
          const { placements, emptySpots, groups, settings } = layout
          loaded = true
          set({
            phase: 'ready',
            stickers,
            groups,
            history: startHistory({ placements, emptySpots }),
            settings,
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
          history: rewrite(get().history, (arrangement) => ({
            ...arrangement,
            placements: arrangement.placements.map((placement) =>
              placement.stickerId === id ? fit(placement) : placement,
            ),
          })),
          note: 'Sticker updated.',
        })
        save()
      },

      deleteSticker(id) {
        const { stickers, groups, history } = get()
        const sticker = stickers.find((candidate) => candidate.id === id)
        if (!sticker || isLocked() || findPlacement(history.present.placements, id)) {
          return
        }
        const kept = stickers.filter((candidate) => candidate !== sticker)
        set({
          stickers: kept,
          groups: withoutEmptyGroups(groups, kept),
          history: rewrite(history, (arrangement) => ({
            ...arrangement,
            placements: withoutSticker(arrangement.placements, id),
          })),
          note: `${sticker.name} deleted.`,
        })
        save()
      },

      saveGroup(group, stickerIds) {
        const stickers = get().stickers.map((sticker) => {
          const groupId = stickerIds.has(sticker.id)
            ? group.id
            : sticker.groupId === group.id
              ? null
              : sticker.groupId
          return groupId === sticker.groupId ? sticker : { ...sticker, groupId }
        })
        const { groups } = get()
        const next = groups.some(({ id }) => id === group.id)
          ? groups.map((other) => (other.id === group.id ? group : other))
          : [...groups, group]
        set({
          stickers,
          groups: withoutEmptyGroups(next, stickers),
          note: `${group.name} saved. Arrange to bring its stickers together.`,
        })
        save()
      },

      deleteGroup(id) {
        const { stickers, groups } = get()
        set({
          stickers: stickers.map((sticker) =>
            sticker.groupId === id ? { ...sticker, groupId: null } : sticker,
          ),
          groups: groups.filter((group) => group.id !== id),
          note: 'Group removed. Its stickers are still here.',
        })
        save()
      },

      select(id) {
        set({ selectedId: id })
      },

      putOnLid(id, at = { x: LID.widthCm / 2, y: LID.heightCm / 2 }) {
        const { history, stickers } = get()
        const { placements } = history.present
        const sticker = stickers.find((candidate) => candidate.id === id)
        if (!sticker || isLocked() || findPlacement(placements, id)) {
          return
        }
        if (placements.length >= MAX_ON_LID) {
          set({ note: LID_FULL })
          return
        }
        const placement = fit({ stickerId: id, xCm: at.x, yCm: at.y, angle: 0, pinned: false })
        const settled = settleOn(onTop(placements, placement), id, ANYWHERE)
        if (settled) {
          commit({ placements: settled.placements }, `${sticker.name} is on the lid.`, id)
        } else {
          set({
            note: `No room for ${sticker.name}. Take a sticker off, or let stickers overlap more.`,
          })
        }
      },

      takeOff(id) {
        const { placements } = get().history.present
        if (findPlacement(placements, id) && !isLocked()) {
          commit({ placements: withoutSticker(placements, id) }, 'Taken off the lid.', null)
        }
      },

      takeAllOff() {
        const { placements } = get().history.present
        const pins = placements.filter(({ pinned }) => pinned)
        if (isLocked() || placements.length === 0) {
          return
        }
        if (pins.length === placements.length) {
          set({ note: 'Only pinned stickers are on the lid. Unpin them to take them off.' })
          return
        }
        const what = pins.length > 0 ? 'Everything but your pinned stickers' : 'Everything'
        commit({ placements: pins }, `${what} is off the lid. Undo brings it back.`, null)
      },

      bringToFront: (id) => restack(id, onTop, 'Moved to the front.'),
      sendToBack: (id) => restack(id, atBottom, 'Moved to the back.'),

      async pin(id) {
        const { placements } = get().history.present
        const placement = findPlacement(placements, id)
        if (placement && !placement.pinned && !isLocked()) {
          await pinIn(placements, placement)
        }
      },

      unpin(id) {
        const { placements } = get().history.present
        const placement = findPlacement(placements, id)
        if (placement?.pinned && !isLocked()) {
          const loose = { ...placement, pinned: false }
          commit(
            { placements: replacePlacement(placements, loose) },
            'Unpinned. It can move again.',
          )
        }
      },

      unpinAll() {
        const { placements } = get().history.present
        if (!isLocked() && placements.some(({ pinned }) => pinned)) {
          commit(
            { placements: placements.map((placement) => ({ ...placement, pinned: false })) },
            'Every sticker is unpinned.',
          )
        }
      },

      setDraft(change) {
        if (!isLocked()) {
          set({ draft: { ...get().history.present, ...change } })
        }
      },

      async commitDraft(movedId, { dragged } = { dragged: false }) {
        const { draft, history } = get()
        const moved = draft && findPlacement(draft.placements, movedId)
        if (!moved || isLocked()) {
          return
        }
        if (moved.pinned) {
          await pinIn(draft.placements, fit(moved))
          return
        }
        const { placements } = history.present
        const reach = dragged ? DRAG_REACH_CM : SHIFT_REACH_CM
        const settled = settleOn(replacePlacement(draft.placements, fit(moved)), movedId, reach)
        if (settled) {
          const note = findPlacement(placements, movedId) ? '' : 'Added to the lid.'
          commit({ placements: settled.placements }, settled.shifted ? SHIFTED : note)
          return
        }
        const swapped = dragged
          ? swapPlaces(placements, movedId, moved, shapesAndRules(history.present))
          : null
        if (swapped) {
          commit({ placements: swapped }, 'Swapped places.')
        } else {
          set({ draft: null, note: 'No room there without burying a sticker, so it went back.' })
        }
      },

      dropDraft() {
        if (!isLocked()) {
          set({ draft: null })
        }
      },

      setAddingSpot(addingSpot) {
        if (!isLocked()) {
          set({
            addingSpot,
            selectedId: null,
            note: addingSpot ? 'Drag a box on the lid, or tap for a 5 × 5 cm empty spot.' : '',
          })
        }
      },

      async saveSpot(spot) {
        if (isLocked()) {
          return
        }
        const { present } = get().history
        const isNew = !findSpot(present, spot.id)
        const emptySpots = withSpot(present.emptySpots, keepSpotOnLid(spot, LID))
        set({ addingSpot: false, selectedId: spot.id })
        const what = isNew ? 'Empty spot added.' : 'Empty spot changed.'
        await makeWay(
          { ...present, emptySpots },
          { asIs: what, moved: `${what} The stickers made way.`, returning: returning() },
        )
      },

      async removeSpot(id) {
        const { present } = get().history
        if (isLocked() || !findSpot(present, id)) {
          return
        }
        set({ selectedId: null })
        await makeWay(
          { ...present, emptySpots: present.emptySpots.filter((spot) => spot.id !== id) },
          {
            asIs: 'Empty spot removed. Arrange to use the space.',
            moved: 'Empty spot removed, and the stickers it pushed off are back.',
            returning: returning(),
          },
        )
      },

      setSettings(change) {
        const { history } = get()
        set({ settings: { ...get().settings, ...change } })
        const strict = change.minShowing !== undefined || change.keepLogoClear !== undefined
        const broken = strict ? looseOffenders(history.present).length : 0
        const [who, breaks] = broken === 1 ? ['sticker', 'breaks'] : ['stickers', 'break']
        const pinNote = strict && isPinInTheWay(history.present) ? PIN_IN_THE_WAY : ''
        set({
          note:
            broken > 0 ? `${broken} ${who} ${breaks} that rule now. Arrange to fix it.` : pinNote,
        })
        save()
      },

      async arrangeAll() {
        const { stickers, settings, history, draft } = get()
        const { present } = history
        const pinned = new Set(
          present.placements.filter((place) => place.pinned).map(({ stickerId }) => stickerId),
        )
        if (stickers.length === 0 || isLocked() || draft) {
          return
        }
        const count = Math.min(settings.useCount, stickers.length)
        const chosen = pickStickers(stickers, {
          count,
          pinned,
          groupsTogether: settings.keepGroupsTogether,
          random: Math.random,
        })
        const again = `Arrange again for a different ${chosen.length < stickers.length ? 'mix' : 'layout'}.`
        await run({
          ids: chosen.map(({ id }) => id),
          from: present,
          gentle: false,
          noteWhenAllFit:
            pinned.size > 0 && pinned.size >= count
              ? `Your ${pinned.size} pinned stickers stay on. Unpin some to change the mix.`
              : `${chosen.length} on the lid. ${again}`,
        })
      },

      async rearrange() {
        const { history, draft } = get()
        const { present } = history
        const ids = present.placements.map(({ stickerId }) => stickerId)
        if (ids.length > 0 && !isLocked() && !draft) {
          await run({
            ids,
            from: present,
            gentle: false,
            noteWhenAllFit: `${ids.length} on the lid. Arrange again for a different layout.`,
          })
        }
      },

      undo: () => step(undo, 'Undone.'),
      redo: () => step(redo, 'Redone.'),
      setIn3d(in3d) {
        set({ in3d, addingSpot: false })
      },

      setShowNumbers(showNumbers) {
        set({ showNumbers })
      },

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
