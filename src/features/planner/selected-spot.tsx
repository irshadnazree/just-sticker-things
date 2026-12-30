import { Button, Field, NumberField } from '@irshadnazree/just-things-ui'

import { LID, MIN_SPOT_CM } from '../../shared/lib/model.ts'
import type { EmptySpot } from '../../shared/lib/model.ts'
import { usePlanner } from './store.ts'

/** Exact size and removal of the selected empty spot. */
export function SpotControls({ spot }: { spot: EmptySpot }) {
  const isArranging = usePlanner((state) => state.arranging !== null)
  const { saveSpot, removeSpot } = usePlanner.getState()
  const side = (label: string, value: number, max: number, change: 'widthCm' | 'heightCm') => (
    <Field label={label} className="spot-side">
      <NumberField
        suffix="cm"
        min={MIN_SPOT_CM}
        max={max}
        step={0.5}
        disabled={isArranging}
        value={Math.round(value * 10) / 10}
        onValueCommit={(next) => {
          if (next !== null) {
            void saveSpot({ ...spot, [change]: next })
          }
        }}
      />
    </Field>
  )
  return (
    <div className="selected-controls">
      <div className="spot-size">
        {side('Width', spot.widthCm, LID.widthCm, 'widthCm')}
        {side('Height', spot.heightCm, LID.heightCm, 'heightCm')}
      </div>
      <div className="selected-actions">
        <Button size="sm" disabled={isArranging} onClick={() => void removeSpot(spot.id)}>
          Remove spot
        </Button>
      </div>
    </div>
  )
}
