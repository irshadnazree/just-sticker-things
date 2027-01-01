import {
  MAX_SEALED_BYTES,
  RELAY_STATUS,
  frameDelivery,
  linkIdFor,
} from '../src/shared/lib/phone-relay.ts'
import { networkOf } from './network-of.ts'
import type { PhoneLink } from './phone-link.ts'

export interface RelayLimits {
  readonly CONNECT_LIMIT: RateLimit
  readonly PHOTO_LIMIT: RateLimit
}

const STALLED_MS = 15_000

const answer = (outcome: keyof typeof RELAY_STATUS) =>
  new Response(null, { status: RELAY_STATUS[outcome] })

function readOrStall(reader: ReadableStreamDefaultReader<Uint8Array>) {
  return new Promise<ReadableStreamReadResult<Uint8Array>>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('The upload stalled')), STALLED_MS)
    reader
      .read()
      .then(resolve, reject)
      .finally(() => clearTimeout(timeout))
  })
}

async function readPhoto(request: Request): Promise<Array<Uint8Array> | 'tooLarge' | 'stalled'> {
  if (Number(request.headers.get('content-length')) > MAX_SEALED_BYTES) {
    return 'tooLarge'
  }
  const body: ReadableStream<Uint8Array> | null = request.body
  const reader = body?.getReader()
  const parts: Array<Uint8Array> = []
  let size = 0
  try {
    for (;;) {
      const next = reader ? await readOrStall(reader) : null
      if (!next || next.done) {
        return parts
      }
      size += next.value.length
      if (size > MAX_SEALED_BYTES) {
        return 'tooLarge'
      }
      parts.push(next.value)
    }
  } catch {
    return 'stalled'
  }
}

/**
 * Lets a computer listen on a link, or passes it a photo from a phone. Uploads are read here and
 * not in the Durable Object, which is charged for the time it waits.
 */
export async function relay(
  request: Request,
  linkId: string,
  link: DurableObjectStub<PhoneLink>,
  limits: RelayLimits,
): Promise<Response> {
  const isPhoto = request.method === 'POST'
  if (!isPhoto && request.headers.get('upgrade') !== 'websocket') {
    return new Response(null, { status: 426, headers: { upgrade: 'websocket' } })
  }
  const visitor = networkOf(request.headers.get('cf-connecting-ip') ?? 'unknown')
  const limit = isPhoto ? limits.PHOTO_LIMIT : limits.CONNECT_LIMIT
  const { success: isAllowed } = await limit.limit({ key: visitor })
  if (!isAllowed) {
    return answer('tooMany')
  }
  if (!isPhoto) {
    const receiverSecret = request.headers.get('sec-websocket-protocol') ?? ''
    return (await linkIdFor(receiverSecret)) === linkId
      ? link.fetch(request)
      : new Response(null, { status: 403 })
  }
  if (!(await link.hasComputer())) {
    return answer('noComputer')
  }
  const photo = await readPhoto(request)
  if (photo === 'stalled') {
    return new Response(null, { status: 408 })
  }
  if (photo === 'tooLarge') {
    return answer('tooLarge')
  }
  const { id, frame } = frameDelivery(photo)
  return answer(await link.deliver(id, frame))
}
