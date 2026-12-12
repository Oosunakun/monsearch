import { fileURLToPath } from 'node:url'
import { defineNuxtConfig } from 'nuxt/config'

const repository = fileURLToPath(new URL('../../../', import.meta.url))

export default defineNuxtConfig({
  devtools: { enabled: false },
  telemetry: false,
  plugins: [fileURLToPath(new URL('../../../app/plugins/consent.client.ts', import.meta.url))],
  vite: { server: { hmr: false, fs: { allow: [repository] } } },
})
