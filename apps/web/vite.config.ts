import { defineConfig, type Plugin } from "vite"
import { devtools } from "@tanstack/devtools-vite"

import { tanstackStart } from "@tanstack/react-start/plugin/vite"

import viteReact from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { devDatabase } from "@repo/store/node"

/**
 * SharedArrayBuffer, and so the threaded wasm runtime the models fall back to on
 * a machine whose GPU has no f16, needs a cross-origin isolated page. Set through
 * a middleware rather than `server.headers` because the Start plugin answers the
 * request itself and those headers never reach it.
 *
 * The release build sets the same pair in src-tauri/tauri.conf.json.
 */
function crossOriginIsolated(): Plugin {
  return {
    name: "wispr:cross-origin-isolated",
    configureServer(server) {
      server.middlewares.use((_request, response, next) => {
        response.setHeader("Cross-Origin-Opener-Policy", "same-origin")
        response.setHeader("Cross-Origin-Embedder-Policy", "require-corp")
        next()
      })
    },
  }
}

const config = defineConfig({
  resolve: { tsconfigPaths: true },
  worker: { format: "es" },
  plugins: [
    crossOriginIsolated(),
    // The pill writes recordings here when it is previewed in a plain tab.
    devDatabase(),
    devtools(),
    tailwindcss(),
    tanstackStart({
      spa: {
        enabled: true,
        prerender: {
          outputPath: "/index.html",
        },
      },
    }),
    viteReact(),
  ],
})

export default config
