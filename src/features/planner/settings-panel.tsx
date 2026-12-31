import { Button, Kbd, SegmentedControl, Select, Slider, Switch } from '@irshadnazree/just-things-ui'
import { useState } from 'react'
import type { ReactNode } from 'react'

import { Section } from '../../shared/components/section.tsx'
import { formatCm } from '../../shared/lib/format-cm.ts'
import { LID, MAX_ON_LID, createId } from '../../shared/lib/model.ts'
import type { Group } from '../../shared/lib/model.ts'
import { GroupDialog } from './group-dialog.tsx'
import { savePicture } from './save-picture.ts'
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

const DEVICES = [{ value: LID.name, label: LID.name }]

function DeviceSection() {
  return (
    <Section title="Device">
      <Select aria-label="Device" items={DEVICES} value={LID.name} />
      <p className="note jt-muted jt-num">
        Lid: {formatCm(LID.widthCm)} × {formatCm(LID.heightCm)} cm
      </p>
    </Section>
  )
}

function ArrangeSection() {
  const settings = usePlanner((state) => state.settings)
  const stickerCount = usePlanner((state) => state.stickers.length)
  const isLocked = usePlanner((state) => state.arranging !== null)
  const isLidEmpty = usePlanner((state) => state.history.present.placements.length === 0)
  const { setSettings, rearrange, takeAllOff } = usePlanner.getState()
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
      <Button disabled={isLocked || isLidEmpty} onClick={() => void rearrange()}>
        {"Re-arrange only what's on"}
      </Button>
      <Button disabled={isLocked || isLidEmpty} onClick={takeAllOff}>
        Take all off
      </Button>
    </Section>
  )
}

function PinSection() {
  const pinOnDrop = usePlanner((state) => state.settings.pinOnDrop)
  const isLocked = usePlanner((state) => state.arranging !== null)
  const pins = usePlanner(
    (state) => state.history.present.placements.filter(({ pinned }) => pinned).length,
  )
  return (
    <Section title="Pins">
      <Switch
        label="Pin stickers where I drop them"
        description="The others make way. When this is off, a dropped sticker fits in around them."
        disabled={isLocked}
        checked={pinOnDrop}
        onCheckedChange={(on) => usePlanner.getState().setSettings({ pinOnDrop: on })}
      />
      <Button disabled={isLocked || pins === 0} onClick={() => usePlanner.getState().unpinAll()}>
        {pins > 0 ? `Unpin all ${pins}` : 'Unpin all'}
      </Button>
    </Section>
  )
}

function GroupSection() {
  const groups = usePlanner((state) => state.groups)
  const stickers = usePlanner((state) => state.stickers)
  const keepsTogether = usePlanner((state) => state.settings.keepGroupsTogether)
  const isLocked = usePlanner((state) => state.arranging !== null)
  const [editing, setEditing] = useState<Group | null>(null)
  return (
    <Section title="Groups">
      {groups.length > 0 ? (
        <>
          <ul className="group-list">
            {groups.map((group) => (
              <li key={group.id}>
                <Button
                  className="group-button"
                  disabled={isLocked}
                  aria-label={`Edit ${group.name}`}
                  onClick={() => setEditing(group)}
                >
                  <span className="group-name">{group.name}</span>
                  <span className="jt-muted jt-num">
                    {stickers.filter(({ groupId }) => groupId === group.id).length}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
          <Switch
            label="Keep groups together"
            disabled={isLocked}
            checked={keepsTogether}
            onCheckedChange={(on) => usePlanner.getState().setSettings({ keepGroupsTogether: on })}
          />
        </>
      ) : (
        <p className="note jt-muted">Group stickers that should sit next to each other.</p>
      )}
      <Button
        disabled={isLocked || stickers.length < 2}
        onClick={() => setEditing({ id: createId(), name: '' })}
      >
        New group
      </Button>
      <GroupDialog group={editing} onClose={() => setEditing(null)} />
    </Section>
  )
}

function StickSection() {
  const showNumbers = usePlanner((state) => state.showNumbers)
  const canSave = usePlanner(
    (state) => state.history.present.placements.length > 0 && state.arranging === null,
  )
  const [saving, setSaving] = useState(false)
  const { setShowNumbers, setNote } = usePlanner.getState()
  const save = async () => {
    const { history, stickers } = usePlanner.getState()
    setSaving(true)
    try {
      await savePicture({
        placements: history.present.placements,
        stickers,
        withNumbers: showNumbers,
      })
      setNote('Picture saved to your downloads.')
    } catch {
      setNote("The picture couldn't be saved. Try again.")
    } finally {
      setSaving(false)
    }
  }
  return (
    <Section title="Stick them on">
      <Switch
        label="Show the order to stick them on"
        description="Start with 1. Higher numbers go over lower ones."
        checked={showNumbers}
        onCheckedChange={setShowNumbers}
      />
      <Button disabled={!canSave || saving} onClick={() => void save()}>
        Save as a picture
      </Button>
    </Section>
  )
}

interface SettingsPanelProps {
  /** Where stickers are added, or `null` when the page offers that elsewhere. */
  uploadArea: ReactNode
}

export function SettingsPanel({ uploadArea }: SettingsPanelProps) {
  const phase = usePlanner((state) => state.phase)
  const in3d = usePlanner((state) => state.in3d)
  return (
    <>
      <DeviceSection />
      {uploadArea && <Section title="Stickers">{uploadArea}</Section>}
      <ArrangeSection key={phase} />
      <PinSection />
      <GroupSection />
      <StickSection />
      {!in3d && (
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
      )}
    </>
  )
}
