import { Button, Select, Slider } from '@irshadnazree/just-things-ui'

import { formatCm } from '../../shared/lib/format-cm.ts'
import { findPlacement, replacePlacement, stickNumber } from '../../shared/lib/placements.ts'
import { TURN_STEP } from './gestures.ts'
import { SpotControls } from './selected-spot.tsx'
import { findSpot, shownArrangement, shownPlacements, usePlanner } from './store.ts'

const ORDINAL_RULES = new Intl.PluralRules('en', { type: 'ordinal' })
const ORDINAL_ENDINGS = new Map<Intl.LDMLPluralRule, string>([
  ['one', 'st'],
  ['two', 'nd'],
  ['few', 'rd'],
])

const ordinal = (count: number) =>
  `${count}${ORDINAL_ENDINGS.get(ORDINAL_RULES.select(count)) ?? 'th'}`

/**
 * Controls for one sticker or empty spot on the lid. The picker also makes all of them reachable by
 * keyboard.
 */
export function SelectedSticker({ onEdit }: { onEdit: (id: string) => void }) {
  const stickers = usePlanner((state) => state.stickers)
  const onLid = usePlanner((state) => state.history.present.placements)
  const selectedId = usePlanner((state) => state.selectedId)
  const placement = usePlanner((state) =>
    state.selectedId ? findPlacement(shownPlacements(state), state.selectedId) : undefined,
  )
  const spots = usePlanner((state) => state.history.present.emptySpots)
  const spot = usePlanner((state) =>
    state.selectedId ? findSpot(shownArrangement(state), state.selectedId) : undefined,
  )
  const isArranging = usePlanner((state) => state.arranging !== null)
  const { select, setDraft, commitDraft, bringToFront, sendToBack, takeOff, pin, unpin } =
    usePlanner.getState()
  const sticker = stickers.find(({ id }) => id === selectedId)
  const placedIds = new Set(onLid.map(({ stickerId }) => stickerId))
  const items = [
    ...stickers
      .filter(({ id }) => placedIds.has(id))
      .map(({ id, name }) => ({ value: id, label: name })),
    ...spots.map(({ id }, index) => ({ value: id, label: `Empty spot ${index + 1}` })),
  ]
  const facts = () => {
    if (spot) {
      return `Starts ${formatCm(spot.xCm)} cm from the left and ${formatCm(spot.yCm)} cm from the top. Drag to move it, or drag its corner to resize it.`
    }
    if (sticker && placement) {
      return `Goes on ${ordinal(stickNumber(onLid, sticker.id) ?? onLid.length + 1)}. ${formatCm(sticker.widthCm)} × ${formatCm(sticker.heightCm)} cm, centred ${formatCm(placement.xCm)} cm from the left and ${formatCm(placement.yCm)} cm from the top.`
    }
    return 'Select a sticker to turn it, change its layer or see where to stick it.'
  }

  return (
    <section className="selected" aria-label="Selection">
      <div className="selected-head">
        <Select
          className="selected-picker"
          aria-label="Selected sticker or empty spot"
          placeholder={items.length > 0 ? 'Choose a sticker' : 'Nothing on the lid'}
          items={items}
          value={placement || spot ? selectedId : null}
          disabled={items.length === 0 || isArranging}
          onValueChange={select}
        />
        <p className="selected-facts jt-muted jt-num">{facts()}</p>
      </div>
      {spot && <SpotControls key={spot.id} spot={spot} />}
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
              setDraft({
                placements: replacePlacement(onLid, {
                  ...placement,
                  angle: angle === 180 ? -180 : angle,
                }),
              })
            }
            onValueCommit={() => void commitDraft(sticker.id)}
          />
          <div className="selected-actions">
            <Button
              size="sm"
              onClick={() => (placement.pinned ? unpin(sticker.id) : void pin(sticker.id))}
            >
              {placement.pinned ? 'Unpin' : 'Pin here'}
            </Button>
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
