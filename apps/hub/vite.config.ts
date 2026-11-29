import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"
import { devDatabase } from "@repo/store/node"

/**
 * `base` is load-bearing twice: the release build is copied under the pill's
 * dist as `hub/`, and Tauri serves one frontend distribution for both windows.
 */
export default defineConfig({
  base: "/hub/",
  resolve: { tsconfigPaths: true },
  plugins: [tailwindcss(), react(), devDatabase()],
  build: { outDir: "dist/client", emptyOutDir: true },
  server: { port: 3001, strictPort: true },
})
