import { useCallback, useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'

import { keepSpotOnLid, normalizeAngle } from '../../shared/lib/geometry.ts'
import { LID } from '../../shared/lib/model.ts'
import { paintLid, paintSticker } from '../../shared/lib/paint-lid.ts'
import { findPlacement, replacePlacement } from '../../shared/lib/placements.ts'
import { art, onArtReady } from './art.ts'
import { TURN_STEP, createLidGestures, spotAround } from './gestures.ts'
import type { LidGestures } from './gestures.ts'
import {
  handlePoint,
  paintBuried,
  paintNumbers,
  paintPin,
  paintSelection,
  paintSpot,
} from './overlay.ts'
import {
  buriedIds,
  findSpot,
  shownArrangement,
  shownPlacements,
  usePlanner,
  withSpot,
} from './store.ts'
import { WHOLE_LID, panBy, project, stepZoom, zoomAt } from './view.ts'

const NUDGE_CM = 0.2
const BIG_NUDGE_CM = 1
const WHEEL_ZOOM_RATE = 0.01
const MAX_WHEEL_DELTA = 40

const NUDGES = new Map([
  ['ArrowLeft', { x: -1, y: 0 }],
  ['ArrowRight', { x: 1, y: 0 }],
  ['ArrowUp', { x: 0, y: -1 }],
  ['ArrowDown', { x: 0, y: 1 }],
])
const TURNS = new Map([
  ['[', -TURN_STEP],
  [']', TURN_STEP],
])

function drawStage(canvas: HTMLCanvasElement) {
  const state = usePlanner.getState()
  const { stickers, viewport, view, selectedId } = state
  const context = canvas.getContext('2d')
  if (!context || !viewport.width || !viewport.height) {
    return
  }
  const density = window.devicePixelRatio || 1
  const width = Math.round(viewport.width * density)
  const height = Math.round(viewport.height * density)
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width
    canvas.height = height
  }
  const projection = project(view, viewport)
  const byId = new Map(stickers.map((sticker) => [sticker.id, sticker]))
  const { placements, emptySpots } = shownArrangement(state)
  context.setTransform(1, 0, 0, 1, 0, 0)
  context.clearRect(0, 0, width, height)
  context.setTransform(
    projection.scale * density,
    0,
    0,
    projection.scale * density,
    projection.x * density,
    projection.y * density,
  )
  context.imageSmoothingQuality = 'high'
  paintLid(context, LID)
  for (const placement of placements) {
    const sticker = byId.get(placement.stickerId)
    const picture = sticker && art.get(sticker)
    if (picture) {
      paintSticker(context, placement, sticker, picture)
    }
  }
  for (const spot of emptySpots) {
    paintSpot(context, spot, spot.id === selectedId, projection)
  }
  if (state.showNumbers && state.arranging === null) {
    paintNumbers(context, placements, projection.scale)
  } else {
    for (const placement of placements) {
      if (placement.pinned) {
        paintPin(context, placement, projection)
      }
    }
  }
  if (state.draft && state.arranging === null) {
    for (const id of buriedIds(state)) {
      const placement = findPlacement(placements, id)
      const sticker = byId.get(id)
      if (placement && sticker) {
        paintBuried(context, placement, sticker, projection)
      }
    }
  }
  const selected = selectedId ? findPlacement(placements, selectedId) : undefined
  const selectedSticker = selectedId ? byId.get(selectedId) : undefined
  if (selected && selectedSticker) {
    const handle = handlePoint(selected, selectedSticker, projection, viewport)
    paintSelection(context, selected, selectedSticker, handle, projection)
  }
}

export function LidStage({ onGestures }: { onGestures: (gestures: LidGestures | null) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gesturesRef = useRef<LidGestures>(null)
  const count = usePlanner((state) => state.history.present.placements.length)
  const zoomed = usePlanner((state) => state.view.zoom > 1)
  const adding = usePlanner((state) => state.addingSpot)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }
    let frame = 0
    const requestDraw = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0
        drawStage(canvas)
      })
    }
    const keepArt = () => {
      const state = usePlanner.getState()
      const placed = new Set(shownPlacements(state).map(({ stickerId }) => stickerId))
      art.keep(state.stickers.filter(({ id }) => placed.has(id)))
    }
    keepArt()
    const stopWatchingArt = onArtReady(requestDraw)
    const stopWatchingStore = usePlanner.subscribe((state, previous) => {
      if (
        state.stickers !== previous.stickers ||
        shownPlacements(state) !== shownPlacements(previous)
      ) {
        keepArt()
      }
      requestDraw()
    })
    const observer = new ResizeObserver(() => {
      const { setViewport } = usePlanner.getState()
      setViewport({ width: canvas.clientWidth, height: canvas.clientHeight })
    })
    observer.observe(canvas)
    return () => {
      cancelAnimationFrame(frame)
      stopWatchingArt()
      stopWatchingStore()
      observer.disconnect()
    }
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) {
      return
    }
    const gestures = createLidGestures(canvas)
    gesturesRef.current = gestures
    onGestures(gestures)
    const holdPage = (event: TouchEvent) => {
      if (event.cancelable && gestures.ownsTouch(event.touches.length)) {
        event.preventDefault()
      }
    }
    const onWheel = (event: WheelEvent) => {
      const { view, viewport, setView } = usePlanner.getState()
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
        const delta = Math.max(-MAX_WHEEL_DELTA, Math.min(MAX_WHEEL_DELTA, event.deltaY))
        const box = canvas.getBoundingClientRect()
        const anchor = { x: event.clientX - box.left, y: event.clientY - box.top }
        setView(zoomAt(view, viewport, Math.exp(-delta * WHEEL_ZOOM_RATE), anchor))
      } else if (view.zoom > 1) {
        event.preventDefault()
        setView(panBy(view, viewport, { x: -event.deltaX, y: -event.deltaY }))
      }
    }
    canvas.addEventListener('pointerdown', gestures.pointerDown)
    canvas.addEventListener('touchstart', holdPage, { passive: false })
    canvas.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('pointermove', gestures.pointerMove)
    window.addEventListener('pointerup', gestures.pointerUp)
    window.addEventListener('pointercancel', gestures.pointerCancel)
    return () => {
      gestures.cancel()
      gesturesRef.current = null
      onGestures(null)
      canvas.removeEventListener('pointerdown', gestures.pointerDown)
      canvas.removeEventListener('touchstart', holdPage)
      canvas.removeEventListener('wheel', onWheel)
      window.removeEventListener('pointermove', gestures.pointerMove)
      window.removeEventListener('pointerup', gestures.pointerUp)
      window.removeEventListener('pointercancel', gestures.pointerCancel)
    }
  }, [onGestures])

  const onKeyDown = useCallback((event: KeyboardEvent) => {
    const state = usePlanner.getState()
    const { selectedId, view, viewport } = state
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return
    }
    if (event.key === 'Escape') {
      if (gesturesRef.current?.isActive()) {
        gesturesRef.current.cancel()
      } else if (state.addingSpot) {
        state.setAddingSpot(false)
      } else {
        state.select(null)
      }
      return
    }
    if (event.key === 'Enter' && state.addingSpot) {
      void state.saveSpot(spotAround({ x: LID.widthCm / 2, y: LID.heightCm / 2 }))
      return
    }
    if (event.key === '+' || event.key === '=') {
      state.setView(stepZoom(view, viewport, 1))
      return
    }
    if (event.key === '-') {
      state.setView(stepZoom(view, viewport, -1))
      return
    }
    if (event.key === '0') {
      state.setView(WHOLE_LID)
      return
    }
    if (!selectedId || state.arranging !== null || gesturesRef.current?.isActive()) {
      return
    }
    const { placements, emptySpots } = shownArrangement(state)
    const nudge = NUDGES.get(event.key)
    const reach = event.shiftKey ? BIG_NUDGE_CM : NUDGE_CM
    const removes = event.key === 'Delete' || event.key === 'Backspace'
    if (nudge || removes) {
      event.preventDefault()
    }
    const spot = findSpot({ placements, emptySpots }, selectedId)
    if (spot && nudge) {
      const xCm = spot.xCm + nudge.x * reach
      const yCm = spot.yCm + nudge.y * reach
      const moved = keepSpotOnLid({ ...spot, xCm, yCm }, LID)
      state.setDraft({ emptySpots: withSpot(emptySpots, moved) })
    } else if (spot && removes) {
      void state.removeSpot(spot.id)
    }
    const placement = findPlacement(placements, selectedId)
    if (!placement) {
      return
    }
    const turn = TURNS.get(event.key)
    if (nudge) {
      const moved = {
        ...placement,
        xCm: placement.xCm + nudge.x * reach,
        yCm: placement.yCm + nudge.y * reach,
      }
      state.setDraft({ placements: replacePlacement(placements, moved) })
    } else if (turn) {
      const turned = { ...placement, angle: normalizeAngle(placement.angle + turn) }
      state.setDraft({ placements: replacePlacement(placements, turned) })
    } else if (removes) {
      state.takeOff(placement.stickerId)
    }
  }, [])

  const finishKeys = useCallback(() => {
    if (!gesturesRef.current?.isActive()) {
      const { selectedId, draft, arranging, commitDraft, saveSpot } = usePlanner.getState()
      const spot = draft && selectedId ? findSpot(draft, selectedId) : undefined
      if (arranging !== null || !selectedId) {
        return
      }
      if (spot) {
        void saveSpot(spot)
      } else {
        void commitDraft(selectedId)
      }
    }
  }, [])

  return (
    <div
      className="lid-stage"
      data-zoomed={zoomed || undefined}
      data-adding={adding || undefined}
      role="application"
      tabIndex={0}
      aria-label={`Laptop lid with ${count} ${count === 1 ? 'sticker' : 'stickers'}. Arrow keys move the selected sticker, square brackets turn it, Delete takes it off.`}
      onKeyDown={onKeyDown}
      onKeyUp={finishKeys}
      onBlur={finishKeys}
    >
      <canvas ref={canvasRef} className="lid-canvas" />
    </div>
  )
}
