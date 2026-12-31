import {
  ArrowUUpLeftIcon,
  ArrowUUpRightIcon,
  Button,
  MinusIcon,
  PlusIcon,
  RectangleIcon,
  SegmentedControl,
  XIcon,
} from '@irshadnazree/just-things-ui'

import { usePlanner } from './store.ts'
import { MAX_ZOOM, MIN_ZOOM, WHOLE_LID, stepZoom } from './view.ts'

const VIEWS = [
  { value: 'flat', label: 'Flat', title: 'Place stickers on the flat lid' },
  { value: '3d', label: '3D', title: 'See the laptop in 3D' },
] as const

function ZoomControls() {
  const view = usePlanner((state) => state.view)
  const viewport = usePlanner((state) => state.viewport)
  const { setView } = usePlanner.getState()
  return (
    <div className="toolbar-group toolbar-zoom">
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
    </div>
  )
}

interface StageToolbarProps {
  /** Receives the element that holds the 3D view's own controls, and `null` when it goes away. */
  slotFor3d: (slot: Element | null) => void
}

export function StageToolbar({ slotFor3d }: StageToolbarProps) {
  const canUndo = usePlanner((state) => state.arranging === null && state.history.past.length > 0)
  const canRedo = usePlanner((state) => state.arranging === null && state.history.future.length > 0)
  const addingSpot = usePlanner((state) => state.addingSpot)
  const isArranging = usePlanner((state) => state.arranging !== null)
  const in3d = usePlanner((state) => state.in3d)
  const { undo, redo, setAddingSpot, setIn3d } = usePlanner.getState()

  return (
    <div className="stage-toolbar" role="toolbar" aria-label="Lid">
      <Button
        iconOnly
        size="sm"
        variant="ghost"
        disabled={!canUndo}
        aria-label="Undo"
        title="Undo (⌘Z)"
        onClick={undo}
      >
        <ArrowUUpLeftIcon />
      </Button>
      <Button
        iconOnly
        size="sm"
        variant="ghost"
        disabled={!canRedo}
        aria-label="Redo"
        title="Redo (⇧⌘Z)"
        onClick={redo}
      >
        <ArrowUUpRightIcon />
      </Button>
      {!in3d && (
        <Button
          size="sm"
          variant="ghost"
          disabled={isArranging}
          aria-label={addingSpot ? 'Cancel empty spot' : 'Empty spot'}
          title="Keep a part of the lid free of stickers"
          onClick={() => setAddingSpot(!addingSpot)}
        >
          {addingSpot ? <XIcon /> : <RectangleIcon />}
          <span className="toolbar-word">{addingSpot ? 'Cancel' : 'Empty spot'}</span>
        </Button>
      )}
      <span className="spacer" />
      {in3d ? <div ref={slotFor3d} className="toolbar-3d" /> : <ZoomControls />}
      <SegmentedControl
        size="sm"
        aria-label="View"
        options={VIEWS}
        value={in3d ? '3d' : 'flat'}
        onValueChange={(value) => setIn3d(value === '3d')}
      />
    </div>
  )
}
