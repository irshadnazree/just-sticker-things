const RELAY_PATH = /^\/link\/([0-9a-f]{32})$/

export const relayPath = (linkId: string) => `/link/${linkId}`

/** The link ID in a relay path, or `null` for any other path. */
export const linkIdIn = (path: string) => RELAY_PATH.exec(path)?.[1] ?? null

/** Largest encrypted photo, in bytes. */
export const MAX_SEALED_BYTES = 16 * 1024 * 1024

/** How the relay answers the phone. */
export const RELAY_STATUS = {
  delivered: 204,
  noComputer: 409,
  tooLarge: 413,
  tooMany: 429,
  noAnswer: 504,
} as const

/** WebSocket close code for a computer whose link was opened in another tab. */
export const REPLACED_CODE = 4000

export const PING = 'ping'
export const PONG = 'pong'

const ID_BYTES = 16

const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

export const randomHex = () => toHex(crypto.getRandomValues(new Uint8Array(ID_BYTES)))

/**
 * The link ID that belongs to a receiver secret. The relay only lets a computer listen on a link
 * when it knows the secret, which isn't part of the link, so a link can only be used to send.
 */
export async function linkIdFor(receiverSecret: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(receiverSecret))
  return toHex(new Uint8Array(digest, 0, ID_BYTES))
}

/** Puts a new delivery ID in front of an encrypted photo. The computer sends the ID back once it has the photo. */
export function frameDelivery(sealed: ReadonlyArray<Uint8Array>) {
  const id = crypto.getRandomValues(new Uint8Array(ID_BYTES))
  const frame = new Uint8Array(sealed.reduce((size, part) => size + part.length, ID_BYTES))
  frame.set(id)
  let offset = ID_BYTES
  for (const part of sealed) {
    frame.set(part, offset)
    offset += part.length
  }
  return { id: toHex(id), frame }
}

export function readDelivery(frame: ArrayBuffer) {
  return {
    id: toHex(new Uint8Array(frame, 0, ID_BYTES)),
    sealed: frame.slice(ID_BYTES),
  }
}
