import {
  ArrowUUpLeftIcon,
  ArrowUUpRightIcon,
  Button,
  MinusIcon,
  PlusIcon,
  RectangleIcon,
} from '@irshadnazree/just-things-ui'

import { usePlanner } from './store.ts'
import { MAX_ZOOM, MIN_ZOOM, WHOLE_LID, stepZoom } from './view.ts'

export function StageToolbar() {
  const canUndo = usePlanner((state) => state.arranging === null && state.history.past.length > 0)
  const canRedo = usePlanner((state) => state.arranging === null && state.history.future.length > 0)
  const view = usePlanner((state) => state.view)
  const viewport = usePlanner((state) => state.viewport)
  const addingSpot = usePlanner((state) => state.addingSpot)
  const isArranging = usePlanner((state) => state.arranging !== null)
  const in3d = usePlanner((state) => state.in3d)
  const { undo, redo, setView, setAddingSpot, setIn3d } = usePlanner.getState()

  return (
    <div className="stage-toolbar" role="toolbar" aria-label="Lid">
      <Button
        size="sm"
        variant="ghost"
        disabled={!canUndo}
        aria-label="Undo"
        title="Undo (⌘Z)"
        onClick={undo}
      >
        <ArrowUUpLeftIcon />
        <span className="toolbar-word">Undo</span>
      </Button>
      <Button
        size="sm"
        variant="ghost"
        disabled={!canRedo}
        aria-label="Redo"
        title="Redo (⇧⌘Z)"
        onClick={redo}
      >
        <ArrowUUpRightIcon />
        <span className="toolbar-word">Redo</span>
      </Button>
      {!in3d && (
        <Button
          size="sm"
          variant="ghost"
          disabled={isArranging}
          title="Keep a part of the lid free of stickers"
          onClick={() => setAddingSpot(!addingSpot)}
        >
          <RectangleIcon />
          {addingSpot ? 'Cancel' : 'Empty spot'}
        </Button>
      )}
      <span className="spacer" />
      {!in3d && (
        <>
          <Button
            iconOnly
            size="sm"
            variant="ghost"
            aria-label="Zoom out"
            title="Zoom out (−)"
            disabled={view.zoom <= MIN_ZOOM}
            onClick={() => setView(stepZoom(view, viewport, -1))}
          >
            <MinusIcon />
          </Button>
          <output className="zoom-level jt-num" aria-label="Zoom level">
            {Math.round(view.zoom * 100)}%
          </output>
          <Button
            iconOnly
            size="sm"
            variant="ghost"
            aria-label="Zoom in"
            title="Zoom in (+)"
            disabled={view.zoom >= MAX_ZOOM}
            onClick={() => setView(stepZoom(view, viewport, 1))}
          >
            <PlusIcon />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="toolbar-fit"
            title="Show the whole lid (0)"
            disabled={view.zoom === MIN_ZOOM}
            onClick={() => setView(WHOLE_LID)}
          >
            Fit
          </Button>
        </>
      )}
      <Button size="sm" onClick={() => setIn3d(!in3d)}>
        {in3d ? (
          'Show flat'
        ) : (
          <>
            <span className="toolbar-word">Show in </span>3D
          </>
        )}
      </Button>
    </div>
  )
}
