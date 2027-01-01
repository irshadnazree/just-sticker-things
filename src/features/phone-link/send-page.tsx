import { Button, EmptyState, ImageIcon, Spinner, Surface, Tag } from '@irshadnazree/just-things-ui'
import { useRef, useState, useSyncExternalStore } from 'react'

import { CutoutImage } from '../../shared/components/cutout-image.tsx'
import { SiteHeader } from '../../shared/components/site-header.tsx'
import { createId } from '../../shared/lib/model.ts'
import { parseFragment } from './link.ts'
import type { PhoneLink } from './link.ts'
import { sendPhoto } from './send-photo.ts'
import type { SendResult } from './send-photo.ts'

interface OutgoingPhoto {
  readonly id: string
  readonly photo: File
  readonly status: 'sending' | SendResult
}

const PROBLEMS = {
  unreadable: "This photo couldn't be opened.",
  'too-large': 'This photo is too large to send.',
  'no-computer':
    "Your computer isn't connected. Open the planner there, check its phone link, then try again.",
  'no-answer': "Your computer didn't answer. Try again.",
  'too-many': 'Too many photos at once. Wait a minute, then try again.',
  'no-connection': "Couldn't send. Check your connection and try again.",
} as const

const isRetryable = (status: keyof typeof PROBLEMS) =>
  status !== 'unreadable' && status !== 'too-large'

function useOutgoing(link: PhoneLink) {
  const [outgoing, setOutgoing] = useState<ReadonlyArray<OutgoingPhoto>>([])
  const queue = useRef(Promise.resolve())

  const setStatus = (id: string, status: OutgoingPhoto['status']) =>
    setOutgoing((all) => all.map((entry) => (entry.id === id ? { ...entry, status } : entry)))

  const enqueue = ({ id, photo }: OutgoingPhoto) => {
    queue.current = queue.current.then(async () => setStatus(id, await sendPhoto(link, photo)))
  }

  return {
    outgoing,
    send(photos: ReadonlyArray<File>) {
      const added = photos.map((photo) => ({ id: createId(), photo, status: 'sending' as const }))
      setOutgoing((all) => [...added.toReversed(), ...all])
      added.forEach(enqueue)
    },
    retry(entry: OutgoingPhoto) {
      setStatus(entry.id, 'sending')
      enqueue(entry)
    },
  }
}

interface PhotoButtonProps {
  label: string
  fromCamera?: boolean
  onPhotos: (photos: ReadonlyArray<File>) => void
}

function PhotoButton({ label, fromCamera = false, onPhotos }: PhotoButtonProps) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        capture={fromCamera ? 'environment' : undefined}
        multiple={!fromCamera}
        hidden
        onChange={(event) => {
          const photos = [...(event.currentTarget.files ?? [])]
          event.currentTarget.value = ''
          onPhotos(photos)
        }}
      />
      <Button variant={fromCamera ? 'primary' : 'secondary'} onClick={() => input.current?.click()}>
        {label}
      </Button>
    </>
  )
}

function OutgoingRow({ entry, onRetry }: { entry: OutgoingPhoto; onRetry: () => void }) {
  const { photo, status } = entry
  return (
    <li className="send-row">
      {status === 'unreadable' ? (
        <span className="send-thumb checker" />
      ) : (
        <CutoutImage cutout={photo} className="send-thumb checker" />
      )}
      <div className="send-status" role="status">
        {status === 'sending' ? (
          <Spinner label="Sending" />
        ) : status === 'sent' ? (
          <Tag tone="good">On your computer</Tag>
        ) : (
          <p className="error-text">{PROBLEMS[status]}</p>
        )}
      </div>
      {status !== 'sending' && status !== 'sent' && isRetryable(status) && (
        <Button size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </li>
  )
}

function Sender({ link }: { link: PhoneLink }) {
  const { outgoing, ...photos } = useOutgoing(link)
  return (
    <Surface padding="none">
      <EmptyState
        titleAs="h1"
        icon={<ImageIcon size={40} />}
        title="Send photos to your computer"
        description="Keep the planner open there. Each photo shows up as soon as it's sent."
        actions={
          <>
            <PhotoButton
              fromCamera
              label="Take a photo"
              onPhotos={(chosen) => photos.send(chosen)}
            />
            <PhotoButton label="Choose photos" onPhotos={(chosen) => photos.send(chosen)} />
          </>
        }
      />
      {outgoing.length > 0 && (
        <ul className="send-list">
          {outgoing.map((entry) => (
            <OutgoingRow key={entry.id} entry={entry} onRetry={() => photos.retry(entry)} />
          ))}
        </ul>
      )}
    </Surface>
  )
}

function BrokenLink() {
  return (
    <Surface>
      <EmptyState
        titleAs="h1"
        title="This link is incomplete"
        description="On your computer, choose Add from your phone, then scan the code."
      />
    </Surface>
  )
}

function subscribeToHash(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

/** The page a phone opens from the link, to send photos to the computer. */
export function SendPage() {
  const fragment = useSyncExternalStore(subscribeToHash, () => window.location.hash)
  const link = parseFragment(fragment)
  return (
    <>
      <SiteHeader badge="Encrypted" />
      <main className="single">
        {link ? <Sender key={fragment} link={link} /> : <BrokenLink />}
      </main>
    </>
  )
}
