import { Button, Select, Slider } from '@irshadnazree/just-things-ui'

import { formatCm } from '../../shared/lib/format-cm.ts'
import { findPlacement, replacePlacement } from '../../shared/lib/placements.ts'
import { TURN_STEP } from './gestures.ts'
import { shownPlacements, usePlanner } from './store.ts'

/** Controls for one sticker on the lid. The picker also makes every sticker reachable by keyboard. */
export function SelectedSticker({ onEdit }: { onEdit: (id: string) => void }) {
  const stickers = usePlanner((state) => state.stickers)
  const onLid = usePlanner((state) => state.history.present)
  const selectedId = usePlanner((state) => state.selectedId)
  const placement = usePlanner((state) =>
    state.selectedId ? findPlacement(shownPlacements(state), state.selectedId) : undefined,
  )
  const isArranging = usePlanner((state) => state.arranging !== null)
  const { select, setDraft, commitDraft, bringToFront, sendToBack, takeOff } = usePlanner.getState()
  const sticker = stickers.find(({ id }) => id === selectedId)
  const placedIds = new Set(onLid.map(({ stickerId }) => stickerId))
  const items = stickers
    .filter(({ id }) => placedIds.has(id))
    .map(({ id, name }) => ({ value: id, label: name }))

  return (
    <section className="selected" aria-label="Selected sticker">
      <div className="selected-head">
        <Select
          className="selected-picker"
          aria-label="Selected sticker"
          placeholder={items.length > 0 ? 'Choose a sticker' : 'No stickers on the lid'}
          items={items}
          value={placement ? selectedId : null}
          disabled={items.length === 0 || isArranging}
          onValueChange={select}
        />
        <p className="selected-facts jt-muted jt-num">
          {sticker && placement
            ? `${formatCm(sticker.widthCm)} × ${formatCm(sticker.heightCm)} cm. Its centre is ${formatCm(placement.xCm)} cm from the left and ${formatCm(placement.yCm)} cm from the top.`
            : 'Select a sticker to turn it, change its layer or see where to stick it.'}
        </p>
      </div>
      {sticker && placement && (
        <div className="selected-controls">
          <Slider
            className="selected-turn"
            label="Turn"
            min={-180}
            max={180}
            step={TURN_STEP}
            value={placement.angle}
            formatValue={(value) => `${value}°`}
            onValueChange={(angle) =>
              setDraft(
                replacePlacement(onLid, { ...placement, angle: angle === 180 ? -180 : angle }),
              )
            }
            onValueCommit={() => commitDraft(sticker.id)}
          />
          <div className="selected-actions">
            <Button size="sm" onClick={() => bringToFront(sticker.id)}>
              To front
            </Button>
            <Button size="sm" onClick={() => sendToBack(sticker.id)}>
              To back
            </Button>
            <Button size="sm" onClick={() => onEdit(sticker.id)}>
              Edit
            </Button>
            <Button size="sm" onClick={() => takeOff(sticker.id)}>
              Take off
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
