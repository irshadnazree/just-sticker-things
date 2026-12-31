import { bindings, defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'just-sticker-things',
    compatibilityDate: '2026-12-01',
    entrypoint: 'worker/index.ts',
    assets: { notFoundHandling: '404-page', runWorkerFirst: ['/models/*'] },
    domains: ['sticker.ruxera.com'],
    env: {
      ASSETS: bindings.assets(),
      MODELS: bindings.r2({ name: 'just-sticker-things-models', dev: { remote: true } }),
    },
  },
})
