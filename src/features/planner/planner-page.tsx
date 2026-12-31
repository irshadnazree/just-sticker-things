import { Loader, Surface } from '@irshadnazree/just-things-ui'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

import { SettingsDock } from '../../shared/components/settings-dock.tsx'
import { useIsPhone } from '../../shared/components/use-media-query.ts'
import type { FlatLid } from '../../shared/lib/flat-lid.ts'
import { LID } from '../../shared/lib/model.ts'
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
import { project } from './view.ts'

/** What the 3D view needs to take over from the flat lid and give it back. */
export interface View3dSlots {
  /** Holds the 3D view's own controls, on the toolbar. */
  readonly controlsSlot: Element | null
  readonly flatLid: () => FlatLid
  readonly isFlatHidden: boolean
  readonly onFlatHiddenChange: (isHidden: boolean) => void
  readonly isLeaving: boolean
  readonly onLeft: () => void
}

interface PlannerPageProps {
  /** Sits in the settings card on wide screens. */
  uploadArea: ReactNode
  /** Sits on the tray on phones, where the settings are out of sight. */
  addButton: ReactNode
  /** Fills the work area on phones until there are stickers. */
  emptyState: ReactNode
  /** Lies over the flat lid in 3D, and until it has handed the lid back. */
  view3d: (slots: View3dSlots) => ReactNode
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

function useStageSlide() {
  const stage = useRef<HTMLDivElement>(null)
  const lastTop = useRef<number | null>(null)
  useLayoutEffect(() => {
    const top = stage.current?.offsetTop ?? null
    const moved = top === null || lastTop.current === null ? 0 : lastTop.current - top
    lastTop.current = top
    if (moved !== 0 && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const underToolbar = Math.max(0, -moved)
      stage.current?.animate(
        {
          transform: [`translateY(${moved}px)`, 'translateY(0)'],
          clipPath: [`inset(${underToolbar}px -100vw -100vh)`, 'inset(0 -100vw -100vh)'],
        },
        { duration: 240, easing: 'cubic-bezier(0.77, 0, 0.175, 1)' },
      )
    }
  })
  return stage
}

export function PlannerPage({ uploadArea, addButton, emptyState, view3d }: PlannerPageProps) {
  const isPhone = useIsPhone()
  const phase = usePlanner((state) => state.phase)
  const stickers = usePlanner((state) => state.stickers)
  const settingsOpen = usePlanner((state) => state.settingsOpen)
  const [gestures, setGestures] = useState<LidGestures | null>(null)
  const [controlsSlot, setControlsSlot] = useState<Element | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const in3d = usePlanner((state) => state.in3d)
  const [flatArea, setFlatArea] = useState<Element | null>(null)
  const [has3d, setHas3d] = useState(in3d)
  const [isFlatHidden, setIsFlatHidden] = useState(false)
  if (in3d && !has3d) {
    setHas3d(true)
  }
  const flatLid = useCallback((): FlatLid => {
    const { view, viewport } = usePlanner.getState()
    const { scale, x, y } = project(view, viewport)
    const { left, top } = flatArea?.getBoundingClientRect() ?? { left: 0, top: 0 }
    return {
      centreX: left + x + (LID.widthCm / 2) * scale,
      centreY: top + y + (LID.heightCm / 2) * scale,
      pxPerCm: scale,
    }
  }, [flatArea])
  const onLeft = useCallback(() => {
    setHas3d(false)
    setIsFlatHidden(false)
  }, [])
  const stageArea = useStageSlide()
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
    if (isPhone && stickers.length === 0) {
      return <div className="empty">{emptyState}</div>
    }
    return (
      <Surface padding="none" className="workspace">
        <StageToolbar slotFor3d={setControlsSlot} />
        <div ref={stageArea} className="stage-area">
          <div
            ref={setFlatArea}
            className="stage-flat"
            data-hidden={isFlatHidden || undefined}
            data-behind={in3d || undefined}
            inert={in3d}
          >
            <LidStage onGestures={setGestures} />
            <SelectedSticker onEdit={setEditing} />
          </div>
          {has3d &&
            view3d({
              controlsSlot,
              flatLid,
              isFlatHidden,
              onFlatHiddenChange: setIsFlatHidden,
              isLeaving: !in3d,
              onLeft,
            })}
        </div>
        <Tray
          addButton={isPhone ? addButton : null}
          gestures={in3d ? null : gestures}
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
        <SettingsPanel uploadArea={isPhone ? null : uploadArea} />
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
