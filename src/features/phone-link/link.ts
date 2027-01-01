import { linkIdFor, randomHex, relayPath } from '../../shared/lib/phone-relay.ts'

/** Ties one phone page to one browser tab. Anyone holding it can send photos to that tab. */
export interface PhoneLink {
  /** Tells the relay which computer to reach. */
  readonly id: string
  /** Encrypts the photos. Travels only after the `#` of the link, so the relay never gets it. */
  readonly key: string
}

/** The computer's side of a link. */
export interface ReceiverLink extends PhoneLink {
  /** Proves to the relay that this tab made the link. Never part of the link itself. */
  readonly receiverSecret: string
}

const FRAGMENT = /^#?([0-9a-f]{32})\.([0-9a-f]{32})$/
const STORED = /^([0-9a-f]{32})\.([0-9a-f]{32})\.([0-9a-f]{32})$/

export async function createLink(): Promise<ReceiverLink> {
  const receiverSecret = randomHex()
  return { id: await linkIdFor(receiverSecret), key: randomHex(), receiverSecret }
}

export const toFragment = ({ id, key }: PhoneLink) => `#${id}.${key}`

/** Returns `null` when the text isn't a whole link. */
export function parseFragment(text: string): PhoneLink | null {
  const [, id, key] = FRAGMENT.exec(text) ?? []
  return id && key ? { id, key } : null
}

export const toStored = ({ id, key, receiverSecret }: ReceiverLink) =>
  `${id}.${key}.${receiverSecret}`

/** Returns `null` when the text isn't a stored link. */
export function parseStored(text: string): ReceiverLink | null {
  const [, id, key, receiverSecret] = STORED.exec(text) ?? []
  return id && key && receiverSecret ? { id, key, receiverSecret } : null
}

/** The page to open on the phone. */
export const sendPageUrl = (link: PhoneLink) =>
  new URL(`/send${toFragment(link)}`, window.location.origin).href

export const relayUrl = ({ id }: PhoneLink) => new URL(relayPath(id), window.location.origin).href
