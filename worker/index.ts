import { MAX_SEALED_BYTES, RELAY_STATUS, linkIdIn } from '../src/shared/lib/phone-relay.ts'

export { PhoneLink } from './phone-link.ts'

interface Env {
  readonly ASSETS: Fetcher
  readonly MODELS: R2Bucket
}

const MODEL_PATH = /^\/models\/([\w.-]+\.glb)$/

function relay(request: Request, link: Fetcher): Promise<Response> | Response {
  if (request.method === 'POST') {
    return Number(request.headers.get('content-length')) > MAX_SEALED_BYTES
      ? new Response(null, { status: RELAY_STATUS.tooLarge })
      : link.fetch(request)
  }
  return request.headers.get('upgrade') === 'websocket'
    ? link.fetch(request)
    : new Response(null, { status: 426, headers: { upgrade: 'websocket' } })
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    const linkId = linkIdIn(pathname)
    if (linkId) {
      return relay(request, ctx.exports.PhoneLink.getByName(linkId))
    }
    const [, key] = MODEL_PATH.exec(pathname) ?? []
    if (!key) {
      return env.ASSETS.fetch(request)
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } })
    }
    const model = await env.MODELS.get(`${key}.gz`, { onlyIf: request.headers })
    if (!model) {
      return new Response('Model not found', { status: 404 })
    }
    const headers = {
      'content-type': 'model/gltf-binary',
      'content-encoding': 'gzip',
      'cache-control': 'public, max-age=31536000, immutable',
      etag: model.httpEtag,
    }
    return 'body' in model
      ? new Response(model.body, { headers, encodeBody: 'manual' })
      : new Response(null, { status: 304, headers })
  },
} satisfies ExportedHandler<Env>
