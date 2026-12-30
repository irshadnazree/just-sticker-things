import { Button, Kbd, SegmentedControl, Slider, Switch } from '@irshadnazree/just-things-ui'
import { useState } from 'react'

import { Section } from '../../shared/components/section.tsx'
import { formatCm } from '../../shared/lib/format-cm.ts'
import { LID, MAX_ON_LID } from '../../shared/lib/model.ts'
import { usePlanner } from './store.ts'

const SHORTCUTS: ReadonlyArray<{ keys: ReadonlyArray<string>; does: string }> = [
  { keys: ['←', '→', '↑', '↓'], does: 'Move by 2 mm' },
  { keys: ['⇧', '←'], does: 'Move by 1 cm' },
  { keys: ['[', ']'], does: 'Turn by 5°' },
  { keys: ['⌫'], does: 'Take off the lid' },
  { keys: ['+', '−', '0'], does: 'Zoom in, out, fit' },
  { keys: ['⌘', 'Z'], does: 'Undo' },
]

const TILTS = [
  { value: 0, label: 'Straight' },
  { value: 15, label: 'A little' },
  { value: 40, label: 'Wild' },
] as const

function ArrangeSection() {
  const settings = usePlanner((state) => state.settings)
  const stickerCount = usePlanner((state) => state.stickers.length)
  const isLocked = usePlanner((state) => state.arranging !== null)
  const { setSettings } = usePlanner.getState()
  const [minShowing, setMinShowing] = useState(settings.minShowing)
  const most = Math.min(MAX_ON_LID, stickerCount)
  const useCount = Math.min(settings.useCount, most)
  return (
    <Section title="Arrange">
      <Slider
        label="Show at least this much of each"
        min={50}
        max={100}
        step={5}
        disabled={isLocked}
        value={minShowing}
        formatValue={(value) => `${value}%`}
        onValueChange={setMinShowing}
        onValueCommit={(value) => setSettings({ minShowing: value })}
      />
      <div className="setting">
        <span id="tilt-label">Tilt</span>
        <SegmentedControl
          size="sm"
          aria-labelledby="tilt-label"
          disabled={isLocked}
          options={TILTS}
          value={settings.maxTilt}
          onValueChange={(maxTilt) => setSettings({ maxTilt })}
        />
      </div>
      {most > 1 && (
        <Slider
          label="Stickers to use"
          min={1}
          max={most}
          step={1}
          disabled={isLocked}
          value={useCount}
          formatValue={(value) =>
            value === stickerCount ? `All ${value}` : `${value} of ${stickerCount}`
          }
          onValueChange={(count) => setSettings({ useCount: count === most ? MAX_ON_LID : count })}
        />
      )}
      <Switch
        label="Keep the logo clear"
        disabled={isLocked}
        checked={settings.keepLogoClear}
        onCheckedChange={(keepLogoClear) => setSettings({ keepLogoClear })}
      />
    </Section>
  )
}

export function SettingsPanel() {
  const phase = usePlanner((state) => state.phase)
  const isEmpty = usePlanner(
    (state) => state.history.present.length === 0 || state.arranging !== null,
  )
  return (
    <>
      <ArrangeSection key={phase} />
      <Section title="Lid">
        <p className="note">
          {LID.name}
          <br />
          <span className="jt-muted jt-num">
            {formatCm(LID.widthCm)} × {formatCm(LID.heightCm)} cm
          </span>
        </p>
        <Button disabled={isEmpty} onClick={() => void usePlanner.getState().rearrange()}>
          {"Re-arrange only what's on"}
        </Button>
        <Button disabled={isEmpty} onClick={() => usePlanner.getState().takeAllOff()}>
          Take all off
        </Button>
      </Section>
      <div className="for-pointer">
        <Section title="Keys for the selected sticker">
          <dl className="shortcuts">
            {SHORTCUTS.map(({ keys, does }) => (
              <div key={does} className="shortcut">
                <dt>{does}</dt>
                <dd>
                  {keys.map((key) => (
                    <Kbd key={key}>{key}</Kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </Section>
      </div>
    </>
  )
}
