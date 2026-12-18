// Vite config — https://vitejs.dev/config/
//
// The test block lives here rather than in a separate vitest.config.ts. That
// file existed only because Figma Make regenerated this one and would have
// overwritten anything added to it; nothing regenerates it now.

import { defineConfig } from 'vitest/config'
import { loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'

/**
 * The version, out of `package.json` — the one place it is written, and bumped
 * with every merge to main (see AGENTS.md). Built into the bundle rather than
 * fetched, so the menu can say which release is running on a device that is
 * offline, which is when somebody is most likely to be asked.
 */
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string
}

/**
 * **`/api/google-token` on the development server**, which runs no functions:
 * Google sign-in hands back a code that only the function can exchange, so
 * without this nobody could sign in with Google on `pnpm dev`. It runs the
 * function itself, with `GOOGLE_CLIENT_SECRET` read from `.env.local` — never a
 * `VITE_` name, which would put the secret in the bundle.
 */
function googleTokenOnDevServer(mode: string): Plugin {
  return {
    name: 'peri-google-token',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(mode, process.cwd(), '')
      for (const name of ['GOOGLE_CLIENT_SECRET', 'GOOGLE_CLIENT_ID', 'VITE_GOOGLE_CLIENT_ID'])
        if (env[name] && !process.env[name]) process.env[name] = env[name]
      server.middlewares.use('/api/google-token', async (req, res) => {
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk as Buffer)
        const { default: handler } = (await server.ssrLoadModule('/netlify/functions/google-token.ts')) as {
          default: (r: Request) => Promise<Response>
        }
        const answer = await handler(
          new Request('http://localhost/api/google-token', {
            method: req.method,
            ...(req.method === 'POST' ? { body: Buffer.concat(chunks) } : {}),
          }),
        )
        res.statusCode = answer.status
        answer.headers.forEach((value, name) => res.setHeader(name, value))
        res.end(await answer.text())
      })
    },
  }
}

/**
 * **`/api/helper` on the development server** — remote help's invitations,
 * `netlify/functions/helper.ts` — over a map instead of Netlify Blobs, so two
 * tabs on `pnpm dev` can help each other. A relay too where the Cloudflare TURN
 * key is in `.env.local`; without one, STUN only, which is all two tabs on one
 * machine need.
 */
function helperOnDevServer(mode: string): Plugin {
  return {
    name: 'peri-helper',
    apply: 'serve',
    configureServer(server) {
      const env = loadEnv(mode, process.cwd(), '')
      for (const name of ['CLOUDFLARE_TURN_KEY_ID', 'CLOUDFLARE_TURN_KEY_API_TOKEN'])
        if (env[name] && !process.env[name]) process.env[name] = env[name]
      const kept = new Map<string, { value: unknown; etag: string }>()
      let version = 0
      const store = {
        get: async (key: string) => kept.get(key) ?? null,
        set: async (key: string, value: unknown, condition: { onlyIfNew?: boolean; onlyIfMatch?: string } = {}) => {
          const was = kept.get(key)
          if (condition.onlyIfNew && was) return false
          if (condition.onlyIfMatch && was?.etag !== condition.onlyIfMatch) return false
          kept.set(key, { value, etag: String(++version) })
          return true
        },
        delete: async (key: string) => void kept.delete(key),
        keys: async () => [...kept.keys()],
      }
      server.middlewares.use('/api/helper', async (req, res) => {
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk as Buffer)
        const { handlerWith, cloudflareRelay } = (await server.ssrLoadModule('/netlify/functions/helper.ts')) as {
          handlerWith: (s: typeof store, r: () => Promise<unknown>) => (r: Request) => Promise<Response>
          cloudflareRelay: () => Promise<unknown>
        }
        const answer = await handlerWith(store, cloudflareRelay)(
          new Request('http://localhost/api/helper', {
            method: req.method,
            ...(req.method === 'POST' ? { body: Buffer.concat(chunks) } : {}),
          }),
        )
        res.statusCode = answer.status
        answer.headers.forEach((value, name) => res.setHeader(name, value))
        res.end(await answer.text())
      })
    },
  }
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), googleTokenOnDevServer(mode), helperOnDevServer(mode)],
  define: { __APP_VERSION__: JSON.stringify(version) },
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.ts'],
    // Every test lives under `tests/`, mirroring the tree it covers. Not a
    // matter of taste: `netlify/functions/` is a directory where **every file
    // becomes a deployed function**, so a test sitting beside the code it
    // covered was published as one and took the deploy down with it. Keeping
    // them all in one place is the rule that has no exception to forget.
    include: ['tests/**/*.test.{ts,tsx}'],
    /**
     * **A timeout here is for a test that has hung, not one that is slow.** The
     * whole-app tests render every cell on the board — jsdom lays nothing out,
     * so the window cannot be measured and all two and a half thousand are
     * built — and one that loads the board a few times takes a second or two on
     * a laptop with nothing else running. Under the whole suite in parallel, on
     * a CI runner with fewer and slower cores, several of them passed five
     * seconds and the run went red on work that was fine.
     */
    testTimeout: 30_000,
    hookTimeout: 30_000,
    restoreMocks: true,
    // Vite loads .env.local during tests too, so without this the suite would
    // depend on whether the developer happens to have configured OAuth — green
    // on CI, red on their machine. Tests that care stub these themselves.
    env: {
      VITE_GOOGLE_CLIENT_ID: '',
      VITE_APPLE_CLIENT_ID: '',
      VITE_FACEBOOK_APP_ID: '',
    },
  },
}))
