import { relayPath } from '../../shared/lib/phone-relay.ts'

/** Ties one phone page to one browser tab. Anyone holding it can send photos to that tab. */
export interface PhoneLink {
  /** Tells the relay which computer to reach. */
  readonly id: string
  /** Encrypts the photos. Travels only after the `#` of the link, so the relay never gets it. */
  readonly key: string
}

const SECRET_BYTES = 16
const FRAGMENT = /^#?([0-9a-f]{32})\.([0-9a-f]{32})$/

const randomHex = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(SECRET_BYTES)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('')

export const createLink = (): PhoneLink => ({ id: randomHex(), key: randomHex() })

export const toFragment = ({ id, key }: PhoneLink) => `#${id}.${key}`

/** Returns `null` when the text isn't a whole link. */
export function parseFragment(text: string): PhoneLink | null {
  const [, id, key] = FRAGMENT.exec(text) ?? []
  return id && key ? { id, key } : null
}

/** The page to open on the phone. */
export const sendPageUrl = (link: PhoneLink) =>
  new URL(`/send${toFragment(link)}`, window.location.origin).href

export const relayUrl = ({ id }: PhoneLink) => new URL(relayPath(id), window.location.origin).href
