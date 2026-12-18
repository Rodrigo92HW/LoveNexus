import { defineConfig } from 'vitest/config'

// Runs every app's tests, each with its own vite.config.ts, plus the shared engines'.
export default defineConfig({ test: { projects: ['apps/*', { test: { name: 'shared', include: ['shared/**/*.test.ts'] } }] } })
