import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import path from 'node:path'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    exclude: ['**/node_modules/**', '**/e2e/**'],
  },
  // `import.meta.dirname` (not `__dirname`) so Vite's native ESM config loader
  // doesn't fall back to its deprecated CJS loader and warn on every run.
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
})
