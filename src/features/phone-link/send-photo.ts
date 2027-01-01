import { MAX_SEALED_BYTES, RELAY_STATUS } from '../../shared/lib/phone-relay.ts'
import { relayUrl } from './link.ts'
import type { PhoneLink } from './link.ts'
import { preparePhoto } from './prepare-photo.ts'
import { sealPhoto } from './sealed-photo.ts'

const SEND_TIMEOUT_MS = 180_000

export type SendResult =
  | 'sent'
  | 'unreadable'
  | 'too-large'
  | 'no-computer'
  | 'no-answer'
  | 'no-connection'

const RESULTS = new Map<number, SendResult>([
  [RELAY_STATUS.delivered, 'sent'],
  [RELAY_STATUS.noComputer, 'no-computer'],
  [RELAY_STATUS.tooLarge, 'too-large'],
  [RELAY_STATUS.noAnswer, 'no-answer'],
])

/** Encrypts a photo and waits until the computer has it. Never rejects. */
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
    const signal = AbortSignal.timeout(SEND_TIMEOUT_MS)
    const { status } = await fetch(relayUrl(link), { method: 'POST', body, signal })
    return RESULTS.get(status) ?? 'no-connection'
  } catch {
    return 'no-connection'
  }
}
