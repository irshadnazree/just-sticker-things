import {
  Button,
  EmptyState,
  Glass,
  ImageIcon,
  PlusIcon,
  Surface,
  UploadIcon,
} from '@irshadnazree/just-things-ui'
import { useEffect, useRef, useState } from 'react'

import { useAddStickers } from './store.ts'

function useFilePicker() {
  const input = useRef<HTMLInputElement>(null)
  const picker = (
    <input
      ref={input}
      type="file"
      accept="image/*"
      multiple
      hidden
      onChange={(event) => {
        const files = [...(event.currentTarget.files ?? [])]
        event.currentTarget.value = ''
        void useAddStickers.getState().addFiles(files)
      }}
    />
  )
  return { picker, choose: () => input.current?.click() }
}

export function AddStickersButton({ prominent = false }: { prominent?: boolean }) {
  const { picker, choose } = useFilePicker()
  return (
    <>
      {picker}
      <Button
        size={prominent ? 'md' : 'sm'}
        variant={prominent ? 'primary' : 'secondary'}
        onClick={choose}
      >
        <PlusIcon />
        Add stickers
      </Button>
    </>
  )
}

/** Opens the file picker. Files can be dropped on it too, because `DropOverlay` covers the page. */
export function AddStickersArea() {
  const { picker, choose } = useFilePicker()
  return (
    <>
      {picker}
      <button type="button" className="upload-area" onClick={choose}>
        <UploadIcon size={24} />
        <span className="upload-title">
          <span className="for-pointer">Drop sticker pictures or browse</span>
          <span className="for-touch">Add sticker pictures</span>
        </span>
        <span className="jt-caption jt-muted">PNG or WebP with a transparent background</span>
      </button>
    </>
  )
}

export function AddStickersEmpty() {
  return (
    <Surface padding="none" className="empty-surface">
      <EmptyState
        titleAs="h1"
        icon={<ImageIcon size={40} />}
        title={
          <>
            <span className="for-pointer">Drop your sticker pictures here</span>
            <span className="for-touch">Add your sticker pictures</span>
          </>
        }
        description="See how your stickers fit on the laptop lid, at their real size, before you stick them. Pictures stay in this browser."
        actions={<AddStickersButton prominent />}
        footer="PNG or WebP with a transparent background"
      />
    </Surface>
  )
}

const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false

/** Takes files dropped anywhere on the page, or pasted. */
export function DropOverlay() {
  const [active, setActive] = useState(false)

  useEffect(() => {
    let depth = 0
    const settle = (next: number) => {
      depth = Math.max(0, next)
      setActive(depth > 0)
    }
    const onEnter = (event: DragEvent) => {
      if (hasFiles(event)) {
        event.preventDefault()
        settle(depth + 1)
      }
    }
    const onOver = (event: DragEvent) => {
      if (hasFiles(event)) {
        event.preventDefault()
      }
    }
    const onLeave = () => settle(depth - 1)
    const onDrop = (event: DragEvent) => {
      if (hasFiles(event)) {
        event.preventDefault()
        settle(0)
        void useAddStickers.getState().addFiles([...(event.dataTransfer?.files ?? [])])
      }
    }
    const onPaste = (event: ClipboardEvent) => {
      if (!document.activeElement?.closest('input, textarea')) {
        void useAddStickers.getState().addFiles([...(event.clipboardData?.files ?? [])])
      }
    }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
      window.removeEventListener('paste', onPaste)
    }
  }, [])

  if (!active) {
    return null
  }
  return (
    <div className="drop-overlay" aria-hidden="true">
      <Glass className="drop-overlay-inner">Drop to add stickers</Glass>
    </div>
  )
}
