import { PING, REPLACED_CODE, readDelivery } from '../../shared/lib/phone-relay.ts'
import { relayUrl } from './link.ts'
import type { ReceiverLink } from './link.ts'
import { openPhoto } from './sealed-photo.ts'

const PING_EVERY_MS = 30_000
const FIRST_RETRY_MS = 1000
const LONGEST_RETRY_MS = 30_000

interface Listener {
  readonly onPhoto: (photo: File) => void
  readonly onConnectedChange: (isConnected: boolean) => void
  /** The link was opened in another tab, which gets the photos from now on. */
  readonly onReplaced: () => void
}

/** Receives photos sent over the link, reconnecting when the connection drops. Returns how to stop. */
export function listenForPhotos(link: ReceiverLink, listener: Listener): () => void {
  let socket: WebSocket | null = null
  let retryMs = FIRST_RETRY_MS
  let retry: ReturnType<typeof setTimeout> | undefined
  let isAwaitingPong = false

  const receive = async (from: WebSocket, frame: ArrayBuffer) => {
    const { id, sealed } = readDelivery(frame)
    const photo = await openPhoto(link, sealed).catch(() => null)
    if (photo && socket === from) {
      listener.onPhoto(photo)
      from.send(id)
    }
  }

  const connect = () => {
    clearTimeout(retry)
    const current = new WebSocket(relayUrl(link).replace(/^http/, 'ws'), link.receiverSecret)
    current.binaryType = 'arraybuffer'
    socket = current
    isAwaitingPong = false
    current.addEventListener('open', () => {
      if (socket === current) {
        retryMs = FIRST_RETRY_MS
        listener.onConnectedChange(true)
      }
    })
    current.addEventListener('message', ({ data }: MessageEvent<string | ArrayBuffer>) => {
      isAwaitingPong = false
      if (typeof data !== 'string') {
        void receive(current, data)
      }
    })
    current.addEventListener('close', ({ code }) => {
      if (socket !== current) {
        return
      }
      if (code === REPLACED_CODE) {
        stop()
        listener.onReplaced()
      } else {
        lose()
      }
    })
  }

  const drop = () => {
    const dropped = socket
    socket = null
    dropped?.close()
  }

  const lose = () => {
    drop()
    listener.onConnectedChange(false)
    clearTimeout(retry)
    retry = setTimeout(connect, retryMs)
    retryMs = Math.min(retryMs * 2, LONGEST_RETRY_MS)
  }

  const ping = setInterval(() => {
    if (socket?.readyState !== WebSocket.OPEN) {
      return
    }
    if (isAwaitingPong) {
      lose()
    } else {
      isAwaitingPong = true
      socket.send(PING)
    }
  }, PING_EVERY_MS)

  const onOnline = () => {
    if (socket?.readyState !== WebSocket.OPEN) {
      drop()
      connect()
    }
  }
  window.addEventListener('online', onOnline)

  const stop = () => {
    clearInterval(ping)
    clearTimeout(retry)
    window.removeEventListener('online', onOnline)
    drop()
  }

  connect()
  return stop
}
