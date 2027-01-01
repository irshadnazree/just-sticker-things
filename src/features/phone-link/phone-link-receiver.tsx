import {
  Button,
  CheckIcon,
  CopyIcon,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  Tag,
} from '@irshadnazree/just-things-ui'
import { useEffect, useMemo, useState } from 'react'
import { encode } from 'uqr'

import { sendPageUrl } from './link.ts'
import type { PhoneLink } from './link.ts'
import { listenForPhotos } from './listen.ts'
import { usePhoneLink } from './store.ts'

const QUIET_ZONE = 4

function LinkCode({ url }: { url: string }) {
  const { size, path } = useMemo(() => {
    const code = encode(url, { ecc: 'M', border: QUIET_ZONE })
    const squares = code.data.flatMap((row, y) =>
      row.flatMap((isDark, x) => (isDark ? `M${x} ${y}h1v1h-1z` : [])),
    )
    return { size: code.size, path: squares.join('') }
  }, [url])
  return (
    <svg
      className="link-code"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="QR code for the phone link"
    >
      <path d={path} fill="currentColor" />
    </svg>
  )
}

function CopyLinkButton({ url }: { url: string }) {
  const [result, setResult] = useState<'copied' | 'failed' | null>(null)
  const copy = () =>
    navigator.clipboard.writeText(url).then(
      () => setResult('copied'),
      () => setResult('failed'),
    )
  return (
    <Button onClick={() => void copy()}>
      {result === 'copied' ? <CheckIcon /> : <CopyIcon />}
      <span aria-live="polite">
        {result === 'copied' ? 'Copied' : result === 'failed' ? "Couldn't copy" : 'Copy link'}
      </span>
    </Button>
  )
}

function LinkDetails({ link }: { link: PhoneLink }) {
  const isConnected = usePhoneLink((state) => state.isConnected)
  const url = sendPageUrl(link)
  return (
    <DialogBody className="link-body">
      <LinkCode url={url} />
      <Tag tone={isConnected ? 'good' : 'neutral'} role="status">
        {isConnected ? 'Ready for photos' : 'Connecting'}
      </Tag>
      <CopyLinkButton url={url} />
      <p className="link-note jt-caption jt-muted">
        Photos are encrypted on your phone and not kept online. Anyone with this link can send
        photos here until you turn it off or close this tab.
      </p>
    </DialogBody>
  )
}

/** Hands over photos sent from the phone while the link is on, and shows the link when asked. */
export function PhoneLinkReceiver({ onPhoto }: { onPhoto: (photo: File) => void }) {
  const link = usePhoneLink((state) => state.link)
  const isDialogOpen = usePhoneLink((state) => state.isDialogOpen)
  const { closeDialog, setConnected, turnOff } = usePhoneLink.getState()

  useEffect(
    () =>
      link
        ? listenForPhotos(link, {
            onPhoto: (photo) => {
              closeDialog()
              onPhoto(photo)
            },
            onConnectedChange: setConnected,
            onReplaced: turnOff,
          })
        : undefined,
    [link, onPhoto, closeDialog, setConnected, turnOff],
  )

  return (
    <Dialog open={isDialogOpen} onOpenChange={(open) => !open && closeDialog()}>
      <DialogContent>
        <DialogTitle>Add from your phone</DialogTitle>
        <DialogDescription>
          Scan this with your phone’s camera. Photos you send show up here, on Wi-Fi or mobile data.
        </DialogDescription>
        {link && <LinkDetails link={link} />}
        <DialogFooter>
          <Button variant="ghost" className="push-start" onClick={turnOff}>
            Turn off link
          </Button>
          <Button variant="primary" onClick={closeDialog}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
