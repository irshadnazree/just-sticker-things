import {
  AddStickersButton,
  AddStickersEmpty,
  DropOverlay,
} from './features/add-stickers/intake.tsx'
import { SizeDialog } from './features/add-stickers/size-dialog.tsx'
import { PlannerPage } from './features/planner/planner-page.tsx'
import { usePlanner } from './features/planner/store.ts'
import { SiteHeader } from './shared/components/site-header.tsx'
import type { Sticker } from './shared/lib/model.ts'

function addToPlanner(stickers: ReadonlyArray<Sticker>) {
  usePlanner.getState().addStickers(stickers)
  if ('storage' in navigator) {
    void navigator.storage.persist()
  }
}

export function App() {
  return (
    <div className="app">
      <SiteHeader />
      <PlannerPage addButton={<AddStickersButton />} emptyState={<AddStickersEmpty />} />
      <SizeDialog onAdd={addToPlanner} />
      <DropOverlay />
    </div>
  )
}
