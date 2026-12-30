import { Button, Kbd } from '@irshadnazree/just-things-ui'

import { Section } from '../../shared/components/section.tsx'
import { formatCm } from '../../shared/lib/format-cm.ts'
import { LID } from '../../shared/lib/model.ts'
import { usePlanner } from './store.ts'

const SHORTCUTS: ReadonlyArray<{ keys: ReadonlyArray<string>; does: string }> = [
  { keys: ['←', '→', '↑', '↓'], does: 'Move by 2 mm' },
  { keys: ['⇧', '←'], does: 'Move by 1 cm' },
  { keys: ['[', ']'], does: 'Turn by 5°' },
  { keys: ['⌫'], does: 'Take off the lid' },
  { keys: ['+', '−', '0'], does: 'Zoom in, out, fit' },
  { keys: ['⌘', 'Z'], does: 'Undo' },
]

export function SettingsPanel() {
  const isEmpty = usePlanner((state) => state.history.present.length === 0)
  return (
    <>
      <Section title="Lid">
        <p className="note">
          {LID.name}
          <br />
          <span className="jt-muted jt-num">
            {formatCm(LID.widthCm)} × {formatCm(LID.heightCm)} cm
          </span>
        </p>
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
