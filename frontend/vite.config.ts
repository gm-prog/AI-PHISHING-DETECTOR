import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { sameOriginOnly } from './scripts/validate-api-base-url.mjs'

/**
 * Default loopback backend for `npm run dev`.
 *
 * This is a *development-server* default only. It is read by Vite's Node
 * process, never inlined into the browser bundle, and never used by a deployment
 * build — production traffic reaches the backend through the Vercel `/api/*`
 * rewrite instead.
 */
const DEFAULT_DEV_API_ORIGIN = 'http://127.0.0.1:8000'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  // `mode === 'development'` is the dev server; anything else (`production`,
  // and the implicit mode a `vite build` uses) is a build.
  const isDevServer = mode === 'development'

  // Deliberately prefixed `SENTINEL_DEV_`, not `VITE_`: the `''` prefix here
  // means `loadEnv` will not expose it under `import.meta.env`, so it cannot
  // leak into the bundle. It is server-side configuration for the dev proxy.
  const devEnv = loadEnv(mode, process.cwd(), 'SENTINEL_DEV_')
  const devApiOrigin = devEnv.SENTINEL_DEV_API_ORIGIN || DEFAULT_DEV_API_ORIGIN

  return {
    plugins: [
      react(),
      tailwindcss(),
      // The browser now talks only to its own origin, so the old
      // `VITE_API_BASE_URL` placeholder guard no longer applies. This guard
      // enforces the invariant that replaced it: a deployment build must not
      // contain any absolute backend origin at all.
      sameOriginOnly({ env: process.env, isBuild: !isDevServer }),
    ],
    server: {
      host: true,
      port: 5173,
      proxy: {
        // Same-origin in development too: the app always calls `/api/...`, and
        // Vite forwards it to the developer's chosen backend.
        '/api': {
          target: devApiOrigin,
          changeOrigin: false,
          secure: false,
        },
      },
    },
  }
})
