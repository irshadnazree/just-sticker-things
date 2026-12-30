import { clamp, keepSpotOnLid, snapAngle } from '../../shared/lib/geometry.ts'
import type { Point } from '../../shared/lib/geometry.ts'
import { LID, MAX_ON_LID, createId } from '../../shared/lib/model.ts'
import type { EmptySpot, Placement } from '../../shared/lib/model.ts'
import { findPlacement, onTop, replacePlacement } from '../../shared/lib/placements.ts'
import { stickerAt } from './art.ts'
import { handlePoint, spotCorner, touchesHandle } from './overlay.ts'
import { LID_FULL, findSpot, usePlanner, withSpot } from './store.ts'
import { panBy, project, toLid, zoomAt } from './view.ts'

const DRAG_THRESHOLD_PX = 4
const OFF_LID_CM = 1
export const TURN_STEP = 5
const TAPPED_SPOT_CM = 5

type Reshape = (pointer: Point) => EmptySpot

type Gesture =
  | { kind: 'press'; from: Point }
  | { kind: 'pan'; last: Point }
  | { kind: 'pinch' }
  | { kind: 'lift'; id: string; from: Point; grip: Point }
  | { kind: 'move'; placement: Placement; grip: Point; outside: boolean }
  | { kind: 'turn'; placement: Placement; startTurn: number; moved: boolean }
  | { kind: 'spot'; from: Point; spot: EmptySpot; moved: boolean; reshape: Reshape }

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
const turnTowards = (centre: Placement, point: Point) =>
  (Math.atan2(point.y - centre.yCm, point.x - centre.xCm) * 180) / Math.PI

function lidPoint(pixel: Point): Point {
  const { view, viewport } = usePlanner.getState()
  return toLid(pixel, project(view, viewport))
}

/** A 5 × 5 cm empty spot around a point. */
export function spotAround({ x, y }: Point): EmptySpot {
  const size = TAPPED_SPOT_CM
  return keepSpotOnLid(
    { id: createId(), xCm: x - size / 2, yCm: y - size / 2, widthCm: size, heightCm: size },
    LID,
  )
}

function drawSpot(from: Point): Reshape {
  const start = { x: clamp(from.x, 0, LID.widthCm), y: clamp(from.y, 0, LID.heightCm) }
  const id = createId()
  return (point) => {
    const x = clamp(point.x, 0, LID.widthCm)
    const y = clamp(point.y, 0, LID.heightCm)
    return {
      id,
      xCm: Math.min(x, start.x),
      yCm: Math.min(y, start.y),
      widthCm: Math.abs(x - start.x),
      heightCm: Math.abs(y - start.y),
    }
  }
}

const resizeSpot =
  (spot: EmptySpot): Reshape =>
  ({ x, y }) =>
    keepSpotOnLid(
      {
        ...spot,
        widthCm: Math.min(x, LID.widthCm) - spot.xCm,
        heightCm: Math.min(y, LID.heightCm) - spot.yCm,
      },
      LID,
    )

const moveSpot =
  (spot: EmptySpot, from: Point): Reshape =>
  ({ x, y }) =>
    keepSpotOnLid({ ...spot, xCm: spot.xCm + x - from.x, yCm: spot.yCm + y - from.y }, LID)

const isInSpot = ({ x, y }: Point, { xCm, yCm, widthCm, heightCm }: EmptySpot) =>
  x >= xCm && y >= yCm && x <= xCm + widthCm && y <= yCm + heightCm

function begin(pixel: Point): Gesture {
  const { history, stickers, selectedId, addingSpot, view, viewport } = usePlanner.getState()
  const { placements, emptySpots } = history.present
  const byId = new Map(stickers.map((sticker) => [sticker.id, sticker]))
  const projection = project(view, viewport)
  const point = toLid(pixel, projection)
  if (addingSpot) {
    const reshape = drawSpot(point)
    return { kind: 'spot', from: pixel, spot: spotAround(point), moved: false, reshape }
  }
  const selectedSpot = selectedId ? findSpot(history.present, selectedId) : undefined
  if (selectedSpot && touchesHandle(point, spotCorner(selectedSpot), projection)) {
    const reshape = resizeSpot(selectedSpot)
    return { kind: 'spot', from: pixel, spot: selectedSpot, moved: false, reshape }
  }
  const selected = selectedId ? findPlacement(placements, selectedId) : undefined
  const selectedSticker = selectedId ? byId.get(selectedId) : undefined
  if (selected && selectedSticker) {
    const handle = handlePoint(selected, selectedSticker, projection, viewport)
    if (touchesHandle(point, handle, projection)) {
      const startTurn = turnTowards(selected, point) - selected.angle
      return { kind: 'turn', placement: selected, startTurn, moved: false }
    }
  }
  const id = stickerAt(point, placements, byId)
  const placement = id ? findPlacement(placements, id) : undefined
  if (!id || !placement) {
    const spot = emptySpots.findLast((candidate) => isInSpot(point, candidate))
    if (!spot) {
      return { kind: 'press', from: pixel }
    }
    usePlanner.getState().select(spot.id)
    return { kind: 'spot', from: pixel, spot, moved: false, reshape: moveSpot(spot, point) }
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
    const { history, settings, setDraft } = usePlanner.getState()
    const point = lidPoint(pixel)
    const placement = {
      ...current.placement,
      pinned: current.placement.pinned || settings.pinOnDrop,
      xCm: Math.min(LID.widthCm, Math.max(0, point.x - current.grip.x)),
      yCm: Math.min(LID.heightCm, Math.max(0, point.y - current.grip.y)),
    }
    const outside =
      point.x < -OFF_LID_CM ||
      point.y < -OFF_LID_CM ||
      point.x > LID.widthCm + OFF_LID_CM ||
      point.y > LID.heightCm + OFF_LID_CM
    gesture = { ...current, placement, outside }
    setDraft({ placements: onTop(history.present.placements, placement) })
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
    const { select, commitDraft, dropDraft, takeOff, addingSpot, saveSpot } = usePlanner.getState()
    if (current.kind === 'press') {
      select(null)
    } else if (current.kind === 'move' && current.outside) {
      dropDraft()
      takeOff(current.placement.stickerId)
    } else if (current.kind === 'move') {
      select(current.placement.stickerId)
      void commitDraft(current.placement.stickerId, { dragged: true })
    } else if (current.kind === 'turn' && current.moved) {
      void commitDraft(current.placement.stickerId)
    } else if (current.kind === 'spot' && (current.moved || addingSpot)) {
      void saveSpot(current.spot)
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
      if (history.present.placements.length >= MAX_ON_LID) {
        setNote(LID_FULL)
        return
      }
      const { x, y } = lidPoint(pixelOf(event))
      pointers.set(event.pointerId, pixelOf(event))
      moveTo(pixelOf(event), {
        kind: 'move',
        placement: { stickerId: id, xCm: x, yCm: y, angle: 0, pinned: false },
        grip: { x: 0, y: 0 },
        outside: true,
      })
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
          const placement = findPlacement(history.present.placements, gesture.id)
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
            setDraft({ placements: replacePlacement(history.present.placements, placement) })
          }
          break
        }
        case 'spot':
          if (gesture.moved || distance(pixel, gesture.from) >= DRAG_THRESHOLD_PX) {
            const spot = gesture.reshape(lidPoint(pixel))
            gesture = { ...gesture, spot, moved: true }
            setDraft({ emptySpots: withSpot(history.present.emptySpots, spot) })
          }
          break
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
