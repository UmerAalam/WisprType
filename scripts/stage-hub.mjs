import { cpSync, existsSync, mkdirSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

/**
 * Tauri ships one frontend distribution, so the release hub is staged inside the
 * release pill as `hub/` and its window opens `hub/index.html`. Both apps are
 * built with `base: "/hub/"` (hub) and `base: "/"` (pill), and the hub's asset
 * URLs are absolute from there, so no rewriting is needed.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const from = join(root, "apps/hub/dist/client")
const to = join(root, "apps/web/dist/client/hub")

if (!existsSync(join(from, "index.html"))) {
  console.error(`stage-hub: ${from} has no index.html`)
  process.exit(1)
}

mkdirSync(to, { recursive: true })
cpSync(from, to, { recursive: true })
console.log(`stage-hub: staged hub into ${to}`)
