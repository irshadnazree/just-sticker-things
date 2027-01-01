const RELAY_PATH = /^\/link\/([0-9a-f]{32})$/

export const relayPath = (linkId: string) => `/link/${linkId}`

/** The link ID in a relay path, or `null` for any other path. */
export const linkIdIn = (path: string) => RELAY_PATH.exec(path)?.[1] ?? null

/** Largest encrypted photo, in bytes. Leaves room under Cloudflare's 32 MiB WebSocket limit. */
export const MAX_SEALED_BYTES = 24 * 1024 * 1024

/** How the relay answers the phone. */
export const RELAY_STATUS = {
  delivered: 204,
  noComputer: 409,
  tooLarge: 413,
  noAnswer: 504,
} as const

/** WebSocket close code for a computer whose link was opened in another tab. */
export const REPLACED_CODE = 4000

export const PING = 'ping'
export const PONG = 'pong'

const DELIVERY_ID_BYTES = 16

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

/** Puts a new delivery ID in front of an encrypted photo. The computer sends the ID back once it has the photo. */
export function frameDelivery(sealed: ArrayBuffer) {
  const id = crypto.getRandomValues(new Uint8Array(DELIVERY_ID_BYTES))
  const frame = new Uint8Array(DELIVERY_ID_BYTES + sealed.byteLength)
  frame.set(id)
  frame.set(new Uint8Array(sealed), DELIVERY_ID_BYTES)
  return { id: toHex(id), frame }
}

export function readDelivery(frame: ArrayBuffer) {
  return {
    id: toHex(new Uint8Array(frame, 0, DELIVERY_ID_BYTES)),
    sealed: frame.slice(DELIVERY_ID_BYTES),
  }
}
