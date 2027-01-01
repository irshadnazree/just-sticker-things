import { DurableObject } from 'cloudflare:workers'

import {
  MAX_SEALED_BYTES,
  PING,
  PONG,
  RELAY_STATUS,
  REPLACED_CODE,
  frameDelivery,
} from '../src/shared/lib/phone-relay.ts'

const ANSWER_TIMEOUT_MS = 30_000

const answer = (outcome: keyof typeof RELAY_STATUS) =>
  new Response(null, { status: RELAY_STATUS[outcome] })

/** Passes encrypted photos from a phone to the one computer listening on this link. Stores nothing. */
export class PhoneLink extends DurableObject {
  readonly #unanswered = new Map<string, (isDelivered: boolean) => void>()

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG))
  }

  override async fetch(request: Request): Promise<Response> {
    return request.method === 'POST' ? this.#deliver(request) : this.#listen()
  }

  override webSocketMessage(_computer: WebSocket, deliveryId: string | ArrayBuffer) {
    if (typeof deliveryId === 'string') {
      this.#unanswered.get(deliveryId)?.(true)
    }
  }

  override webSocketClose() {
    if (this.#computer()) {
      return
    }
    for (const settle of this.#unanswered.values()) {
      settle(false)
    }
  }

  #listen(): Response {
    for (const previous of this.ctx.getWebSockets()) {
      previous.close(REPLACED_CODE)
    }
    const { 0: computer, 1: relay } = new WebSocketPair()
    this.ctx.acceptWebSocket(relay)
    return new Response(null, { status: 101, webSocket: computer })
  }

  #computer() {
    return this.ctx.getWebSockets().find(({ readyState }) => readyState === WebSocket.OPEN)
  }

  async #deliver(request: Request): Promise<Response> {
    if (!this.#computer()) {
      return answer('noComputer')
    }
    const sealed = await request.arrayBuffer()
    if (sealed.byteLength > MAX_SEALED_BYTES) {
      return answer('tooLarge')
    }
    const computer = this.#computer()
    if (!computer) {
      return answer('noComputer')
    }
    const { id, frame } = frameDelivery(sealed)
    const isDelivered = await new Promise<boolean>((resolve) => {
      const timeout = setTimeout(() => resolve(false), ANSWER_TIMEOUT_MS)
      this.#unanswered.set(id, (delivered) => {
        clearTimeout(timeout)
        resolve(delivered)
      })
      computer.send(frame)
    })
    this.#unanswered.delete(id)
    return answer(isDelivered ? 'delivered' : 'noAnswer')
  }
}
