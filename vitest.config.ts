import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { include: ['{src,worker}/**/__tests__/*.test.ts'] } })
