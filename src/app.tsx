import { useCallback } from 'react'

import {
  AddStickersArea,
  AddStickersButton,
  AddStickersEmpty,
  DropOverlay,
} from './features/add-stickers/intake.tsx'
import { SizeDialog } from './features/add-stickers/size-dialog.tsx'
import { art, onArtReady } from './features/planner/art.ts'
import { paintNumbers } from './features/planner/overlay.ts'
import { PlannerPage } from './features/planner/planner-page.tsx'
import { usePlanner } from './features/planner/store.ts'
import { LidIn3d } from './features/view-3d/lid-in-3d.tsx'
import { SiteHeader } from './shared/components/site-header.tsx'
import type { Sticker } from './shared/lib/model.ts'
import type { Paint } from './shared/lib/paint-lid.ts'

function addToPlanner(stickers: ReadonlyArray<Sticker>) {
  usePlanner.getState().addStickers(stickers)
  if ('storage' in navigator) {
    void navigator.storage.persist()
  }
}

function PlannerIn3d({ controlsSlot }: { controlsSlot: Element | null }) {
  const stickers = usePlanner((state) => state.stickers)
  const placements = usePlanner((state) => state.history.present.placements)
  const showNumbers = usePlanner((state) => state.showNumbers)
  const paintOrder = useCallback(
    (paint: Paint, scale: number) => paintNumbers(paint, placements, scale),
    [placements],
  )
  return (
    <LidIn3d
      controlsSlot={controlsSlot}
      stickers={stickers}
      placements={placements}
      paintOver={showNumbers ? paintOrder : null}
      artOf={art.get}
      onArtReady={onArtReady}
    />
  )
}

export function App() {
  return (
    <div className="app">
      <SiteHeader />
      <PlannerPage
        uploadArea={<AddStickersArea />}
        addButton={<AddStickersButton />}
        emptyState={<AddStickersEmpty />}
        view3d={(controlsSlot) => <PlannerIn3d controlsSlot={controlsSlot} />}
      />
      <SizeDialog onAdd={addToPlanner} />
      <DropOverlay />
    </div>
  )
}
