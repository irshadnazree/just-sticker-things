import type { PhoneLink } from './link.ts'

const IV_BYTES = 12
const NAME_LENGTH_BYTES = 2
const MAX_NAME_LENGTH = 200

const fromHex = (hex: string) =>
  Uint8Array.from(hex.match(/../g) ?? [], (byte) => Number.parseInt(byte, 16))

const importKey = ({ key }: PhoneLink, use: 'encrypt' | 'decrypt') =>
  crypto.subtle.importKey('raw', fromHex(key), 'AES-GCM', false, [use])

/** Encrypts a photo and its name, so only a holder of the link can read them. */
export async function sealPhoto(link: PhoneLink, photo: File): Promise<Blob> {
  const name = new TextEncoder().encode(photo.name.slice(0, MAX_NAME_LENGTH))
  const nameLength = new Uint8Array(NAME_LENGTH_BYTES)
  new DataView(nameLength.buffer).setUint16(0, name.length)
  const plain = await new Blob([nameLength, name, photo]).arrayBuffer()
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES))
  const key = await importKey(link, 'encrypt')
  return new Blob([iv, await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain)])
}

/** Rejects when the photo was encrypted for another link or changed on the way. */
export async function openPhoto(link: PhoneLink, sealed: ArrayBuffer): Promise<File> {
  const iv = new Uint8Array(sealed, 0, IV_BYTES)
  const key = await importKey(link, 'decrypt')
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    new Uint8Array(sealed, IV_BYTES),
  )
  const photoStart = NAME_LENGTH_BYTES + new DataView(plain).getUint16(0)
  const name = new TextDecoder().decode(plain.slice(NAME_LENGTH_BYTES, photoStart))
  return new File([plain.slice(photoStart)], name)
}
