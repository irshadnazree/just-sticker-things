import { bindings, defineConfig, exports } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'just-sticker-things',
    compatibilityDate: '2026-12-01',
    entrypoint: 'worker/index.ts',
    assets: { notFoundHandling: '404-page', runWorkerFirst: ['/models/*', '/link/*'] },
    domains: ['sticker.ruxera.com'],
    env: {
      ASSETS: bindings.assets(),
      MODELS: bindings.r2({ name: 'just-sticker-things-models', dev: { remote: true } }),
      CONNECT_LIMIT: bindings.rateLimit({ namespace: '5505', simple: { limit: 20, period: 60 } }),
      PHOTO_LIMIT: bindings.rateLimit({ namespace: '5506', simple: { limit: 30, period: 60 } }),
    },
    exports: { PhoneLink: exports.durableObject({ storage: 'sqlite' }) },
  },
})
