import { snapAngle } from '../../shared/lib/geometry.ts'
import type { Point } from '../../shared/lib/geometry.ts'
import { LID, MAX_ON_LID } from '../../shared/lib/model.ts'
import type { Placement } from '../../shared/lib/model.ts'
import { findPlacement, onTop, replacePlacement } from '../../shared/lib/placements.ts'
import { stickerAt } from './art.ts'
import { handlePoint, touchesHandle } from './overlay.ts'
import { LID_FULL, usePlanner } from './store.ts'
import { panBy, project, toLid, zoomAt } from './view.ts'

const DRAG_THRESHOLD_PX = 4
const OFF_LID_CM = 1
export const TURN_STEP = 5

type Gesture =
  | { kind: 'press'; from: Point }
  | { kind: 'pan'; last: Point }
  | { kind: 'pinch' }
  | { kind: 'lift'; id: string; from: Point; grip: Point }
  | { kind: 'move'; placement: Placement; grip: Point; outside: boolean }
  | { kind: 'turn'; placement: Placement; startTurn: number; moved: boolean }

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const turnTowards = (centre: Placement, point: Point) =>
  (Math.atan2(point.y - centre.yCm, point.x - centre.xCm) * 180) / Math.PI

function lidPoint(pixel: Point): Point {
  const { view, viewport } = usePlanner.getState()
  return toLid(pixel, project(view, viewport))
}

function begin(pixel: Point): Gesture {
  const { history, stickers, selectedId, view, viewport } = usePlanner.getState()
  const byId = new Map(stickers.map((sticker) => [sticker.id, sticker]))
  const projection = project(view, viewport)
  const point = toLid(pixel, projection)
  const selected = selectedId ? findPlacement(history.present, selectedId) : undefined
  const selectedSticker = selectedId ? byId.get(selectedId) : undefined
  if (selected && selectedSticker) {
    const handle = handlePoint(selected, selectedSticker, projection, viewport)
    if (touchesHandle(point, handle, projection)) {
      const startTurn = turnTowards(selected, point) - selected.angle
      return { kind: 'turn', placement: selected, startTurn, moved: false }
    }
  }
  const id = stickerAt(point, history.present, byId)
  const placement = id ? findPlacement(history.present, id) : undefined
  if (!id || !placement) {
    return { kind: 'press', from: pixel }
  }
  usePlanner.getState().select(id)
  const grip = { x: point.x - placement.xCm, y: point.y - placement.yCm }
  return { kind: 'lift', id, from: pixel, grip }
}

export interface LidGestures {
  /** Whether the page should not scroll for the touch that just started. */
  readonly ownsTouch: (touches: number) => boolean
  readonly isActive: () => boolean
  readonly cancel: () => void
  readonly pointerDown: (event: PointerEvent) => void
  /** Starts dragging a sticker that is still in the tray. */
  readonly pullFromTray: (id: string, event: PointerEvent) => void
  readonly pointerMove: (event: PointerEvent) => void
  readonly pointerUp: (event: PointerEvent) => void
  readonly pointerCancel: (event: PointerEvent) => void
}

/**
 * Drags on the lid: move and turn stickers, pan and pinch-zoom the view, and pull stickers in from
 * the tray. Moves are shown as a draft and become one undo step when the pointer lifts.
 */
export function createLidGestures(canvas: HTMLCanvasElement): LidGestures {
  const pointers = new Map<number, Point>()
  let gesture: Gesture | null = null

  const pixelOf = (event: { clientX: number; clientY: number }): Point => {
    const box = canvas.getBoundingClientRect()
    return { x: event.clientX - box.left, y: event.clientY - box.top }
  }

  const moveTo = (pixel: Point, current: Extract<Gesture, { kind: 'move' }>) => {
    const { history, setDraft } = usePlanner.getState()
    const point = lidPoint(pixel)
    const placement = {
      ...current.placement,
      xCm: Math.min(LID.widthCm, Math.max(0, point.x - current.grip.x)),
      yCm: Math.min(LID.heightCm, Math.max(0, point.y - current.grip.y)),
    }
    const outside =
      point.x < -OFF_LID_CM ||
      point.y < -OFF_LID_CM ||
      point.x > LID.widthCm + OFF_LID_CM ||
      point.y > LID.heightCm + OFF_LID_CM
    gesture = { ...current, placement, outside }
    setDraft(onTop(history.present, placement))
  }

  const pinch = (id: number, pixel: Point) => {
    const previous = pointers.get(id)
    const other = [...pointers].find(([key]) => key !== id)?.[1]
    if (!previous || !other) {
      return
    }
    const { view, viewport, setView } = usePlanner.getState()
    const middle = { x: (pixel.x + other.x) / 2, y: (pixel.y + other.y) / 2 }
    const before = { x: (previous.x + other.x) / 2, y: (previous.y + other.y) / 2 }
    const spread = distance(previous, other)
    const factor = spread > 0 ? distance(pixel, other) / spread : 1
    const zoomed = zoomAt(view, viewport, factor, before)
    setView(panBy(zoomed, viewport, { x: middle.x - before.x, y: middle.y - before.y }))
  }

  const cancel = () => {
    gesture = null
    pointers.clear()
    usePlanner.getState().dropDraft()
  }

  const finish = (current: Gesture) => {
    const { select, commitDraft, dropDraft, takeOff } = usePlanner.getState()
    if (current.kind === 'press') {
      select(null)
    } else if (current.kind === 'move' && current.outside) {
      dropDraft()
      takeOff(current.placement.stickerId)
    } else if (current.kind === 'move') {
      select(current.placement.stickerId)
      commitDraft(current.placement.stickerId, { dragged: true })
    } else if (current.kind === 'turn' && current.moved) {
      commitDraft(current.placement.stickerId)
    }
  }

  return {
    ownsTouch: (touches: number) =>
      touches > 1 || (gesture !== null && gesture.kind !== 'press' && gesture.kind !== 'pan'),

    isActive: () => gesture !== null,

    cancel,

    pointerDown(event: PointerEvent) {
      const { phase, arranging } = usePlanner.getState()
      if (phase !== 'ready' || arranging !== null || event.button !== 0) {
        return
      }
      const pixel = pixelOf(event)
      pointers.set(event.pointerId, pixel)
      if (pointers.size === 1) {
        gesture = begin(pixel)
      } else if (pointers.size === 2) {
        usePlanner.getState().dropDraft()
        gesture = { kind: 'pinch' }
      }
    },

    pullFromTray(id: string, event: PointerEvent) {
      if (gesture) {
        return
      }
      const { arranging, history, setNote } = usePlanner.getState()
      if (arranging !== null) {
        return
      }
      if (history.present.length >= MAX_ON_LID) {
        setNote(LID_FULL)
        return
      }
      const { x, y } = lidPoint(pixelOf(event))
      pointers.set(event.pointerId, pixelOf(event))
      gesture = {
        kind: 'move',
        placement: { stickerId: id, xCm: x, yCm: y, angle: 0 },
        grip: { x: 0, y: 0 },
        outside: true,
      }
      moveTo(pixelOf(event), gesture)
    },

    pointerMove(event: PointerEvent) {
      if (!gesture || !pointers.has(event.pointerId)) {
        return
      }
      const pixel = pixelOf(event)
      const { history, view, viewport, setView, setDraft } = usePlanner.getState()
      switch (gesture.kind) {
        case 'press':
          if (distance(pixel, gesture.from) >= DRAG_THRESHOLD_PX) {
            gesture = { kind: 'pan', last: pixel }
          }
          break
        case 'pan':
          setView(
            panBy(view, viewport, { x: pixel.x - gesture.last.x, y: pixel.y - gesture.last.y }),
          )
          gesture = { kind: 'pan', last: pixel }
          break
        case 'pinch':
          pinch(event.pointerId, pixel)
          break
        case 'lift': {
          const placement = findPlacement(history.present, gesture.id)
          if (placement && distance(pixel, gesture.from) >= DRAG_THRESHOLD_PX) {
            const { grip } = gesture
            moveTo(pixel, { kind: 'move', placement, grip, outside: false })
          }
          break
        }
        case 'move':
          moveTo(pixel, gesture)
          break
        case 'turn': {
          const turned = turnTowards(gesture.placement, lidPoint(pixel)) - gesture.startTurn
          const angle = snapAngle(turned, TURN_STEP)
          if (angle !== gesture.placement.angle || gesture.moved) {
            const placement = { ...gesture.placement, angle }
            gesture = { ...gesture, moved: true }
            setDraft(replacePlacement(history.present, placement))
          }
          break
        }
      }
      pointers.set(event.pointerId, pixel)
    },

    pointerUp(event: PointerEvent) {
      if (!pointers.delete(event.pointerId) || !gesture) {
        return
      }
      if (pointers.size === 0) {
        const current = gesture
        gesture = null
        finish(current)
      }
    },

    pointerCancel(event: PointerEvent) {
      if (pointers.has(event.pointerId)) {
        cancel()
      }
    },
  }
}
