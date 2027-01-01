import { MAX_SEALED_BYTES, RELAY_STATUS } from '../../shared/lib/phone-relay.ts'
import { relayUrl } from './link.ts'
import type { PhoneLink } from './link.ts'
import { preparePhoto } from './prepare-photo.ts'
import { sealPhoto } from './sealed-photo.ts'

const SEND_TIMEOUT_MS = 180_000
const LIMIT_WAIT_MS = 10_000
const MAX_LIMIT_WAITS = 7

export type SendResult =
  | 'sent'
  | 'unreadable'
  | 'too-large'
  | 'too-many'
  | 'no-computer'
  | 'no-answer'
  | 'no-connection'

const RESULTS = new Map<number, SendResult>([
  [RELAY_STATUS.delivered, 'sent'],
  [RELAY_STATUS.noComputer, 'no-computer'],
  [RELAY_STATUS.tooLarge, 'too-large'],
  [RELAY_STATUS.tooMany, 'too-many'],
  [RELAY_STATUS.noAnswer, 'no-answer'],
])

async function post(link: PhoneLink, body: Blob): Promise<SendResult> {
  const signal = AbortSignal.timeout(SEND_TIMEOUT_MS)
  const { status } = await fetch(relayUrl(link), { method: 'POST', body, signal })
  return RESULTS.get(status) ?? 'no-connection'
}

/**
 * Encrypts a photo and waits until the computer has it. Over the relay's rate limit, it waits and
 * sends again for about a minute. Never rejects.
 */
export async function sendPhoto(link: PhoneLink, photo: File): Promise<SendResult> {
  const prepared = await preparePhoto(photo).catch(() => null)
  if (!prepared) {
    return 'unreadable'
  }
  try {
    const body = await sealPhoto(link, prepared)
    if (body.size > MAX_SEALED_BYTES) {
      return 'too-large'
    }
    let result = await post(link, body)
    for (let waits = 0; result === 'too-many' && waits < MAX_LIMIT_WAITS; waits++) {
      await new Promise((resolve) => {
        setTimeout(resolve, LIMIT_WAIT_MS)
      })
      result = await post(link, body)
    }
    return result
  } catch {
    return 'no-connection'
  }
}
