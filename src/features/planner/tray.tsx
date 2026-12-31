import {
  Button,
  DotsThreeIcon,
  Menu,
  MenuContent,
  MenuItem,
  MenuTrigger,
} from '@irshadnazree/just-things-ui'
import { useEffect, useRef } from 'react'
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react'

import { CutoutImage } from '../../shared/components/cutout-image.tsx'
import { formatCm } from '../../shared/lib/format-cm.ts'
import type { Sticker } from '../../shared/lib/model.ts'
import type { LidGestures } from './gestures.ts'
import { usePlanner } from './store.ts'

const PULL_THRESHOLD_PX = 6

interface TrayProps {
  addButton: ReactNode
  gestures: LidGestures | null
  onEdit: (id: string) => void
  onDelete: (id: string) => void
}

function useMousePullFromTray(gestures: LidGestures | null) {
  const pulling = useRef<{ id: string; x: number; y: number } | null>(null)
  useEffect(() => {
    const onMove = (event: PointerEvent) => {
      const start = pulling.current
      if (
        start &&
        Math.hypot(event.clientX - start.x, event.clientY - start.y) > PULL_THRESHOLD_PX
      ) {
        pulling.current = null
        gestures?.pullFromTray(start.id, event)
      }
    }
    const onUp = () => {
      pulling.current = null
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
  }, [gestures])

  return (id: string, event: ReactPointerEvent) => {
    if (event.pointerType === 'mouse' && event.button === 0) {
      pulling.current = { id, x: event.clientX, y: event.clientY }
    }
  }
}

export function Tray({ addButton, gestures, onEdit, onDelete }: TrayProps) {
  const stickers = usePlanner((state) => state.stickers)
  const onLid = usePlanner((state) => state.history.present.placements)
  const isArranging = usePlanner((state) => state.arranging !== null)
  const startPull = useMousePullFromTray(gestures)
  const placed = new Set(onLid.map(({ stickerId }) => stickerId))
  const waiting = stickers.filter(({ id }) => !placed.has(id))

  const tile = (sticker: Sticker) => (
    <li key={sticker.id} className="tile">
      <button
        type="button"
        disabled={isArranging}
        className="tile-add"
        aria-label={`Put ${sticker.name} on the lid`}
        title={sticker.name}
        onPointerDown={(event) => startPull(sticker.id, event)}
        onClick={() => usePlanner.getState().putOnLid(sticker.id)}
      >
        <CutoutImage cutout={sticker.cutout} className="tile-image" />
        <span className="tile-name">{sticker.name}</span>
        <span className="jt-caption jt-muted jt-num">
          {formatCm(sticker.widthCm)} × {formatCm(sticker.heightCm)} cm
        </span>
      </button>
      <Menu>
        <MenuTrigger
          render={
            <Button
              iconOnly
              size="sm"
              variant="ghost"
              disabled={isArranging}
              className="tile-menu"
              aria-label={`More for ${sticker.name}`}
            />
          }
        >
          <DotsThreeIcon />
        </MenuTrigger>
        <MenuContent align="end">
          <MenuItem onSelect={() => onEdit(sticker.id)}>Edit</MenuItem>
          <MenuItem destructive onSelect={() => onDelete(sticker.id)}>
            Delete
          </MenuItem>
        </MenuContent>
      </Menu>
    </li>
  )

  return (
    <section className="tray" aria-label="Tray">
      <header className="tray-head">
        <h2 className="tray-title">
          Tray <span className="jt-muted jt-num">{waiting.length}</span>
        </h2>
        <span className="spacer" />
        {addButton}
      </header>
      {waiting.length > 0 ? (
        <ul className="tray-list">{waiting.map(tile)}</ul>
      ) : (
        <p className="tray-empty jt-muted">
          {stickers.length > 0
            ? 'Every sticker is on the lid.'
            : 'Stickers you add wait here until you put them on the lid.'}
        </p>
      )}
    </section>
  )
}
