import {
  ArrowUUpLeftIcon,
  ArrowUUpRightIcon,
  Button,
  MinusIcon,
  PlusIcon,
} from '@irshadnazree/just-things-ui'

import { usePlanner } from './store.ts'
import { MAX_ZOOM, MIN_ZOOM, WHOLE_LID, stepZoom } from './view.ts'

export function StageToolbar() {
  const canUndo = usePlanner((state) => state.arranging === null && state.history.past.length > 0)
  const canRedo = usePlanner((state) => state.arranging === null && state.history.future.length > 0)
  const view = usePlanner((state) => state.view)
  const viewport = usePlanner((state) => state.viewport)
  const { undo, redo, setView } = usePlanner.getState()

  return (
    <div className="stage-toolbar" role="toolbar" aria-label="Lid">
      <Button size="sm" variant="ghost" disabled={!canUndo} title="Undo (⌘Z)" onClick={undo}>
        <ArrowUUpLeftIcon />
        Undo
      </Button>
      <Button size="sm" variant="ghost" disabled={!canRedo} title="Redo (⇧⌘Z)" onClick={redo}>
        <ArrowUUpRightIcon />
        Redo
      </Button>
      <span className="spacer" />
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
        title="Show the whole lid (0)"
        disabled={view.zoom === MIN_ZOOM}
        onClick={() => setView(WHOLE_LID)}
      >
        Fit
      </Button>
    </div>
  )
}
