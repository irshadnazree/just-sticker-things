import { DurableObject } from 'cloudflare:workers'

import { PING, PONG, REPLACED_CODE } from '../src/shared/lib/phone-relay.ts'
import type { RELAY_STATUS } from '../src/shared/lib/phone-relay.ts'

const ANSWER_TIMEOUT_MS = 20_000
const MISBEHAVED_CODE = 1008

interface Delivery {
  readonly id: string
  readonly settle: (isDelivered: boolean) => void
}

/** Passes encrypted photos, one at a time, to the one computer listening on this link. Stores nothing. */
export class PhoneLink extends DurableObject {
  #waiting: Delivery | null = null

  constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
    super(ctx, env)
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(PING, PONG))
  }

  /** Makes the caller the listening computer, in place of any other. The Worker checks it may. */
  override async fetch(request: Request): Promise<Response> {
    this.#waiting?.settle(false)
    for (const previous of this.ctx.getWebSockets()) {
      previous.close(REPLACED_CODE)
    }
    const { 0: computer, 1: relay } = new WebSocketPair()
    this.ctx.acceptWebSocket(relay)
    const protocol = request.headers.get('sec-websocket-protocol') ?? ''
    return new Response(null, {
      status: 101,
      webSocket: computer,
      headers: { 'sec-websocket-protocol': protocol },
    })
  }

  hasComputer(): boolean {
    return this.#computer() !== undefined
  }

  async deliver(id: string, frame: Uint8Array): Promise<keyof typeof RELAY_STATUS> {
    const computer = this.#computer()
    if (!computer) {
      return 'noComputer'
    }
    if (this.#waiting) {
      return 'tooMany'
    }
    const isDelivered = await new Promise<boolean>((resolve) => {
      const timeout = setTimeout(() => {
        this.#waiting?.settle(false)
        computer.close(MISBEHAVED_CODE)
      }, ANSWER_TIMEOUT_MS)
      this.#waiting = {
        id,
        settle: (delivered) => {
          clearTimeout(timeout)
          this.#waiting = null
          resolve(delivered)
        },
      }
      computer.send(frame)
    })
    return isDelivered ? 'delivered' : 'noAnswer'
  }

  override webSocketMessage(computer: WebSocket, deliveryId: string | ArrayBuffer) {
    if (this.#waiting && this.#waiting.id === deliveryId) {
      this.#waiting.settle(true)
    } else {
      computer.close(MISBEHAVED_CODE)
    }
  }

  override webSocketClose() {
    if (!this.hasComputer()) {
      this.#waiting?.settle(false)
    }
  }

  #computer() {
    return this.ctx.getWebSockets().find(({ readyState }) => readyState === WebSocket.OPEN)
  }
}
