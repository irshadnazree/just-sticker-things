import { linkIdIn } from '../src/shared/lib/phone-relay.ts'
import { relay } from './relay.ts'
import type { RelayLimits } from './relay.ts'

export { PhoneLink } from './phone-link.ts'

interface Env extends RelayLimits {
  readonly ASSETS: Fetcher
  readonly MODELS: R2Bucket
}

const MODEL_PATH = /^\/models\/([\w.-]+\.glb)$/

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url)
    const linkId = linkIdIn(pathname)
    if (linkId) {
      return relay(request, linkId, ctx.exports.PhoneLink.getByName(linkId), env)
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
