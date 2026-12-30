import { Loader, Surface } from '@irshadnazree/just-things-ui'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'

import { SettingsDock } from '../../shared/components/settings-dock.tsx'
import { art } from './art.ts'
import type { LidGestures } from './gestures.ts'
import { LidStage } from './lid-stage.tsx'
import { SelectedSticker } from './selected-sticker.tsx'
import { SettingsPanel } from './settings-panel.tsx'
import { StageToolbar } from './stage-toolbar.tsx'
import { StatusBar } from './status-bar.tsx'
import { DeleteStickerDialog, EditStickerDialog } from './sticker-dialogs.tsx'
import { shownPlacements, usePlanner } from './store.ts'
import type { PlannerState } from './store.ts'
import { Tray } from './tray.tsx'

interface PlannerPageProps {
  /** Sits on the tray once there are stickers. */
  addButton: ReactNode
  /** Fills the work area until there are stickers. */
  emptyState: ReactNode
  /** Takes the place of the flat lid while the person looks in 3D. */
  view3d: ReactNode
}

function useArtOnLid() {
  useEffect(() => {
    const keepArt = (state: PlannerState) => {
      const placed = new Set(shownPlacements(state).map(({ stickerId }) => stickerId))
      art.keep(state.stickers.filter(({ id }) => placed.has(id)))
    }
    keepArt(usePlanner.getState())
    return usePlanner.subscribe((state, previous) => {
      if (
        state.stickers !== previous.stickers ||
        shownPlacements(state) !== shownPlacements(previous)
      ) {
        keepArt(state)
      }
    })
  }, [])
}

function useUndoKeys() {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const typing = document.activeElement?.closest('input, textarea, [role="dialog"]')
      if (!(event.metaKey || event.ctrlKey) || typing) {
        return
      }
      const key = event.key.toLowerCase()
      if (key === 'z') {
        event.preventDefault()
        usePlanner.getState()[event.shiftKey ? 'redo' : 'undo']()
      } else if (key === 'y') {
        event.preventDefault()
        usePlanner.getState().redo()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])
}

export function PlannerPage({ addButton, emptyState, view3d }: PlannerPageProps) {
  const phase = usePlanner((state) => state.phase)
  const stickers = usePlanner((state) => state.stickers)
  const settingsOpen = usePlanner((state) => state.settingsOpen)
  const [gestures, setGestures] = useState<LidGestures | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const in3d = usePlanner((state) => state.in3d)
  useUndoKeys()
  useArtOnLid()

  useEffect(() => {
    void usePlanner.getState().load()
  }, [])

  const workArea = () => {
    if (phase === 'loading') {
      return (
        <div className="empty">
          <Surface padding="none" className="empty-surface">
            <Loader label="Opening your stickers" variant="overlay" />
          </Surface>
        </div>
      )
    }
    if (stickers.length === 0) {
      return <div className="empty">{emptyState}</div>
    }
    return (
      <Surface padding="none" className="workspace">
        <StageToolbar />
        {in3d ? (
          view3d
        ) : (
          <>
            <LidStage onGestures={setGestures} />
            <SelectedSticker onEdit={setEditing} />
          </>
        )}
        <Tray
          addButton={addButton}
          gestures={gestures}
          onEdit={setEditing}
          onDelete={setDeleting}
        />
      </Surface>
    )
  }

  return (
    <>
      <SettingsDock
        open={settingsOpen}
        onOpenChange={usePlanner.getState().setSettingsOpen}
        footer={<StatusBar />}
      >
        <SettingsPanel />
      </SettingsDock>
      <main className="main">{workArea()}</main>
      <EditStickerDialog
        sticker={stickers.find(({ id }) => id === editing)}
        onClose={() => setEditing(null)}
      />
      <DeleteStickerDialog
        sticker={stickers.find(({ id }) => id === deleting)}
        onClose={() => setDeleting(null)}
      />
    </>
  )
}
