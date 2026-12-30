import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  Field,
  Input,
  NumberField,
  Spinner,
  XIcon,
} from '@irshadnazree/just-things-ui'

import { CutoutImage } from '../../shared/components/cutout-image.tsx'
import { formatCm } from '../../shared/lib/format-cm.ts'
import { MAX_STICKER_CM, MIN_STICKER_CM } from '../../shared/lib/model.ts'
import type { Sticker } from '../../shared/lib/model.ts'
import { useAddStickers } from './store.ts'
import type { Draft } from './store.ts'

function hint({ widthCm, cutout }: Draft): string {
  const height = widthCm ? `${formatCm(widthCm * cutout.shape)} cm tall.` : ''
  return cutout.transparent ? height : `${height} Its background isn't transparent.`.trim()
}

function toSticker({ id, name, widthCm, cutout }: Draft): Sticker | null {
  return widthCm
    ? {
        id,
        name: name.trim() || 'Sticker',
        widthCm,
        heightCm: widthCm * cutout.shape,
        cutout: cutout.picture,
        groupId: null,
      }
    : null
}

/** Asks for the real width of each new sticker. */
export function SizeDialog({ onAdd }: { onAdd: (stickers: ReadonlyArray<Sticker>) => void }) {
  const { open, reading, drafts, rejected, edit, discard, close } = useAddStickers()
  const ready = drafts.flatMap((draft) => toSticker(draft) ?? [])
  const complete = reading === 0 && ready.length > 0 && ready.length === drafts.length

  return (
    <Dialog open={open} onOpenChange={(next) => !next && close()}>
      <DialogContent size="lg">
        <DialogTitle>How big are they?</DialogTitle>
        <DialogDescription>
          Measure each sticker at its widest point, side to side.
        </DialogDescription>
        <form
          className="dialog-form"
          onSubmit={(event) => {
            event.preventDefault()
            if (complete) {
              onAdd(ready)
              close()
            }
          }}
        >
          <DialogBody className="size-body">
            {rejected.length > 0 && (
              <p className="error-text size-rejected" role="alert">
                {`Couldn't open ${rejected.join(', ')}. Try a PNG, WebP or JPEG.`}
              </p>
            )}
            {drafts.length > 0 && (
              <ul className="size-list">
                {drafts.map((draft) => (
                  <li key={draft.id} className="size-row">
                    <span className="size-thumb checker">
                      <CutoutImage cutout={draft.cutout.picture} className="tile-image" />
                    </span>
                    <Field label="Name" className="size-name">
                      <Input
                        value={draft.name}
                        onChange={(event) => edit(draft.id, { name: event.currentTarget.value })}
                      />
                    </Field>
                    <Field label="Width" className="size-width">
                      <NumberField
                        suffix="cm"
                        min={MIN_STICKER_CM}
                        max={MAX_STICKER_CM}
                        step={0.1}
                        value={draft.widthCm}
                        onValueChange={(widthCm) => edit(draft.id, { widthCm })}
                      />
                    </Field>
                    <Button
                      iconOnly
                      size="sm"
                      variant="ghost"
                      className="size-discard"
                      aria-label={`Don't add ${draft.name}`}
                      onClick={() => discard(draft.id)}
                    >
                      <XIcon />
                    </Button>
                    <p className="size-hint jt-caption jt-muted jt-num">{hint(draft)}</p>
                  </li>
                ))}
              </ul>
            )}
            {reading > 0 && <Spinner label="Reading pictures" />}
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={!complete}>
              {ready.length > 1 ? `Add ${ready.length} stickers` : 'Add sticker'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
