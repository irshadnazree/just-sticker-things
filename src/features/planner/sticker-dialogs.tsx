import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogTitle,
  Field,
  Input,
  NumberField,
} from '@irshadnazree/just-things-ui'
import { useState } from 'react'

import { formatCm } from '../../shared/lib/format-cm.ts'
import { MAX_STICKER_CM, MIN_STICKER_CM } from '../../shared/lib/model.ts'
import type { Sticker } from '../../shared/lib/model.ts'
import { usePlanner } from './store.ts'

function EditForm({ sticker, onDone }: { sticker: Sticker; onDone: () => void }) {
  const [name, setName] = useState(sticker.name)
  const [widthCm, setWidthCm] = useState<number | null>(sticker.widthCm)
  const height = widthCm ? (widthCm * sticker.heightCm) / sticker.widthCm : null

  return (
    <form
      className="dialog-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (widthCm) {
          usePlanner
            .getState()
            .editSticker(sticker.id, { name: name.trim() || sticker.name, widthCm })
          onDone()
        }
      }}
    >
      <DialogBody className="dialog-fields">
        <Field label="Name">
          <Input value={name} onChange={(event) => setName(event.currentTarget.value)} />
        </Field>
        <Field
          label="Width"
          description={height ? `Height follows its shape: ${formatCm(height)} cm.` : undefined}
        >
          <NumberField
            suffix="cm"
            min={MIN_STICKER_CM}
            max={MAX_STICKER_CM}
            step={0.1}
            value={widthCm}
            onValueChange={setWidthCm}
          />
        </Field>
      </DialogBody>
      <DialogFooter>
        <DialogClose render={<Button variant="ghost" />}>Cancel</DialogClose>
        <Button type="submit" variant="primary" disabled={!widthCm}>
          Save
        </Button>
      </DialogFooter>
    </form>
  )
}

interface StickerDialogProps {
  sticker: Sticker | undefined
  onClose: () => void
}

export function EditStickerDialog({ sticker, onClose }: StickerDialogProps) {
  return (
    <Dialog open={sticker !== undefined} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogTitle>Edit sticker</DialogTitle>
        {sticker && <EditForm key={sticker.id} sticker={sticker} onDone={onClose} />}
      </DialogContent>
    </Dialog>
  )
}

export function DeleteStickerDialog({ sticker, onClose }: StickerDialogProps) {
  return (
    <ConfirmDialog
      open={sticker !== undefined}
      onOpenChange={(open) => !open && onClose()}
      title="Delete this sticker?"
      description={`${sticker?.name ?? 'It'} is removed from this browser for good. Undo won't bring it back.`}
      confirmLabel="Delete"
      tone="danger"
      onConfirm={() => sticker && usePlanner.getState().deleteSticker(sticker.id)}
    />
  )
}
