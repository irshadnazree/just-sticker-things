import { expect, test } from 'vitest'

import { frameDelivery, linkIdFor, readDelivery } from '../../../shared/lib/phone-relay.ts'
import { createLink, parseFragment, parseStored, toFragment, toStored } from '../link.ts'
import { openPhoto, sealPhoto } from '../sealed-photo.ts'

const BYTES = Uint8Array.from({ length: 5000 }, (_, index) => index % 251)
const photo = new File([BYTES], 'Ünï 猫.jpg')

test('a photo and its name survive the trip through the relay', async () => {
  const link = await createLink()
  const sent = frameDelivery([new Uint8Array(await (await sealPhoto(link, photo)).arrayBuffer())])
  const received = readDelivery(sent.frame.buffer)
  const opened = await openPhoto(link, received.sealed)
  expect(received.id).toBe(sent.id)
  expect(opened.name).toBe(photo.name)
  expect(new Uint8Array(await opened.arrayBuffer())).toEqual(BYTES)
})

test('a photo cannot be opened with another link, or after it was changed', async () => {
  const link = await createLink()
  const sealed = await (await sealPhoto(link, photo)).arrayBuffer()
  await expect(openPhoto(await createLink(), sealed)).rejects.toThrow()
  new Uint8Array(sealed)[100] ^= 1
  await expect(openPhoto(link, sealed)).rejects.toThrow()
})

test('only a whole link is accepted, and it does not hold the receiver secret', async () => {
  const link = await createLink()
  expect(parseFragment(toFragment(link))).toEqual({ id: link.id, key: link.key })
  expect(toFragment(link)).not.toContain(link.receiverSecret)
  expect(parseFragment(toFragment(link).slice(0, -1))).toBeNull()
  expect(parseFragment('')).toBeNull()
})

test('the tab gets its own link back, and can prove it made it', async () => {
  const link = await createLink()
  expect(parseStored(toStored(link))).toEqual(link)
  expect(await linkIdFor(link.receiverSecret)).toBe(link.id)
  expect(await linkIdFor(link.id)).not.toBe(link.id)
})
