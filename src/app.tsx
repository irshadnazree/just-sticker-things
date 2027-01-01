import { useCallback } from 'react'

import {
  AddStickersArea,
  AddStickersButton,
  AddStickersEmpty,
  DropOverlay,
} from './features/add-stickers/intake.tsx'
import { SizeDialog } from './features/add-stickers/size-dialog.tsx'
import { useAddStickers } from './features/add-stickers/store.ts'
import { PhoneLinkButton } from './features/phone-link/phone-link-button.tsx'
import { PhoneLinkReceiver } from './features/phone-link/phone-link-receiver.tsx'
import { art, onArtReady } from './features/planner/art.ts'
import { paintNumbers } from './features/planner/overlay.ts'
import { PlannerPage } from './features/planner/planner-page.tsx'
import type { View3dSlots } from './features/planner/planner-page.tsx'
import { usePlanner } from './features/planner/store.ts'
import { project } from './features/planner/view.ts'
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

function addFromPhone(photo: File) {
  void useAddStickers.getState().addFiles([photo])
}

function PlannerIn3d(slots: View3dSlots) {
  const stickers = usePlanner((state) => state.stickers)
  const placements = usePlanner((state) => state.history.present.placements)
  const showNumbers = usePlanner((state) => state.showNumbers)
  const view = usePlanner((state) => state.view)
  const viewport = usePlanner((state) => state.viewport)
  const paintOrder = useCallback(
    (paint: Paint, scale: number) => paintNumbers(paint, placements, scale),
    [placements],
  )
  return (
    <LidIn3d
      {...slots}
      lidOnStage={{ ...project(view, viewport), visibleHeight: viewport.height }}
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
        uploadArea={
          <>
            <AddStickersArea />
            <PhoneLinkButton />
          </>
        }
        addButton={<AddStickersButton />}
        emptyState={<AddStickersEmpty />}
        view3d={(slots) => <PlannerIn3d {...slots} />}
      />
      <SizeDialog onAdd={addToPlanner} />
      <PhoneLinkReceiver onPhoto={addFromPhone} />
      <DropOverlay />
    </div>
  )
}
