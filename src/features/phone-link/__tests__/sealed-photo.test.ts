import { expect, test } from 'vitest'

import { frameDelivery, readDelivery } from '../../../shared/lib/phone-relay.ts'
import { createLink, parseFragment, toFragment } from '../link.ts'
import { openPhoto, sealPhoto } from '../sealed-photo.ts'

const BYTES = Uint8Array.from({ length: 5000 }, (_, index) => index % 251)
const photo = new File([BYTES], 'Ünï 猫.jpg')

test('a photo and its name survive the trip through the relay', async () => {
  const link = createLink()
  const sent = frameDelivery(await (await sealPhoto(link, photo)).arrayBuffer())
  const received = readDelivery(sent.frame.buffer)
  const opened = await openPhoto(link, received.sealed)
  expect(received.id).toBe(sent.id)
  expect(opened.name).toBe(photo.name)
  expect(new Uint8Array(await opened.arrayBuffer())).toEqual(BYTES)
})

test('a photo cannot be opened with another link, or after it was changed', async () => {
  const link = createLink()
  const sealed = await (await sealPhoto(link, photo)).arrayBuffer()
  await expect(openPhoto(createLink(), sealed)).rejects.toThrow()
  new Uint8Array(sealed)[100] ^= 1
  await expect(openPhoto(link, sealed)).rejects.toThrow()
})

test('only a whole link is accepted', () => {
  const link = createLink()
  expect(parseFragment(toFragment(link))).toEqual(link)
  expect(parseFragment(toFragment(link).slice(0, -1))).toBeNull()
  expect(parseFragment('')).toBeNull()
})
