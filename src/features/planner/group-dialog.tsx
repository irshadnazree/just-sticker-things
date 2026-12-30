import {
  Button,
  Checkbox,
  CheckboxGroup,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
  Field,
  Input,
} from '@irshadnazree/just-things-ui'
import { useState } from 'react'

import { CutoutImage } from '../../shared/components/cutout-image.tsx'
import type { Group } from '../../shared/lib/model.ts'
import { usePlanner } from './store.ts'

const MIN_STICKERS = 2

function GroupForm({ group, onDone }: { group: Group; onDone: () => void }) {
  const stickers = usePlanner((state) => state.stickers)
  const groups = usePlanner((state) => state.groups)
  const [name, setName] = useState(group.name)
  const [chosen, setChosen] = useState(() =>
    stickers.filter(({ groupId }) => groupId === group.id).map(({ id }) => id),
  )
  const exists = groups.some(({ id }) => id === group.id)
  const nameOf = (groupId: string | null) =>
    groups.find(({ id }) => id === groupId && id !== group.id)?.name

  return (
    <form
      className="dialog-form"
      onSubmit={(event) => {
        event.preventDefault()
        usePlanner.getState().saveGroup({ ...group, name: name.trim() }, new Set(chosen))
        onDone()
      }}
    >
      <DialogBody className="dialog-fields">
        <Field label="Name">
          <Input
            required
            placeholder="Cats"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
          />
        </Field>
        <CheckboxGroup
          aria-label="Stickers in this group"
          className="group-stickers"
          value={chosen}
          onValueChange={setChosen}
        >
          {stickers.map((sticker) => {
            const other = nameOf(sticker.groupId)
            return (
              <Checkbox
                key={sticker.id}
                value={sticker.id}
                className="group-sticker"
                label={
                  <span className="group-sticker-label">
                    <CutoutImage cutout={sticker.cutout} className="group-sticker-image" />
                    <span className="group-sticker-text">
                      <span className="tile-name">{sticker.name}</span>
                      {other && <span className="tile-name jt-muted">Now in {other}</span>}
                    </span>
                  </span>
                }
              />
            )
          })}
        </CheckboxGroup>
      </DialogBody>
      <DialogFooter>
        {exists && (
          <Button
            variant="ghost"
            className="push-start"
            onClick={() => {
              usePlanner.getState().deleteGroup(group.id)
              onDone()
            }}
          >
            Ungroup
          </Button>
        )}
        <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
        <Button
          type="submit"
          variant="primary"
          disabled={!name.trim() || chosen.length < MIN_STICKERS}
        >
          Save
        </Button>
      </DialogFooter>
    </form>
  )
}

/** Names a group and picks its stickers. Closed while `group` is `null`. */
export function GroupDialog({ group, onClose }: { group: Group | null; onClose: () => void }) {
  return (
    <Dialog open={group !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>{group?.name ? 'Edit group' : 'New group'}</DialogTitle>
        {group && <GroupForm key={group.id} group={group} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  )
}
