import { DatabaseSync } from "node:sqlite"
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  unlinkSync,
  writeFileSync,
} from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import type { Connect, Plugin } from "vite"
import type { ServerResponse } from "node:http"

/**
 * The development twin of `tauri-plugin-sql`: a plain browser tab talks real SQL
 * to a real SQLite file, so every query in ./queries.ts runs identically outside
 * the desktop window. Only the transport differs, and it is not a production
 * path - a released app has no Node process and goes through the Rust plugin.
 */

const here = dirname(fileURLToPath(import.meta.url))
const dataDir = process.env.WISPR_DEV_DATA_DIR ?? join(here, "..", ".dev-db")
const migrationsDir = join(here, "..", "migrations")
const dbFile = join(dataDir, "wispr.db")
const recordingsDir = join(dataDir, "recordings")

let db: DatabaseSync | null = null

function database(): DatabaseSync {
  if (!db) {
    mkdirSync(recordingsDir, { recursive: true })
    db = new DatabaseSync(dbFile)
    // The pill and the hub each run their own connection, exactly as they do
    // against the plugin in the desktop build.
    db.exec("pragma journal_mode = WAL")
    db.exec("pragma busy_timeout = 4000")
    applyMigrations(db)
  }
  return db
}

/**
 * Drizzle-kit separates statements with `--> statement-breakpoint`, which SQLite
 * reads as a comment, so a migration file runs as one batch. Applied names are
 * recorded, mirroring the table `tauri-plugin-sql` keeps in the release build.
 */
function applyMigrations(handle: DatabaseSync) {
  handle.exec(
    "create table if not exists __wispr_migrations__ (name text primary key, applied_at integer)",
  )
  const done = new Set(
    handle
      .prepare("select name from __wispr_migrations__")
      .all()
      .map((row) => String(row.name)),
  )
  if (!existsSync(migrationsDir)) return

  for (const name of readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort()) {
    if (done.has(name)) continue
    const sql = readFileSync(join(migrationsDir, name), "utf8")
    handle.exec("begin")
    try {
      handle.exec(sql)
      handle
        .prepare(
          "insert into __wispr_migrations__ (name, applied_at) values (?, ?)",
        )
        .run(name, Date.now())
      handle.exec("commit")
    } catch (error) {
      handle.exec("rollback")
      throw new Error(
        `dev migration ${name} failed: ${(error as Error).message}`,
      )
    }
  }
}

async function readBody(request: Connect.IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = []
  return new Promise((resolve, reject) => {
    request.on("data", (chunk: Buffer) => chunks.push(chunk))
    request.on("end", () => resolve(Buffer.concat(chunks)))
    request.on("error", reject)
  })
}

function sendJson(response: ServerResponse, status: number, payload: unknown) {
  response.statusCode = status
  response.setHeader("content-type", "application/json")
  response.end(JSON.stringify(payload))
}

/** The hub is a single-user local app, but a traversal in a name is still a bug. */
function safeName(name: string): string {
  return name.replace(/[^\w.-]/g, "_")
}

async function handleDb(
  request: Connect.IncomingMessage,
  response: ServerResponse,
) {
  const body = JSON.parse(
    (await readBody(request)).toString("utf8") || "{}",
  ) as {
    sql?: string
    params?: unknown[]
    method?: string
  }
  const statement = database().prepare(String(body.sql))
  const params = (body.params ?? []).map((value) =>
    typeof value === "boolean"
      ? Number(value)
      : (value as string | number | null),
  )

  if (body.method === "run") {
    statement.run(...params)
    return sendJson(response, 200, { rows: [] })
  }

  const rows = statement.all(...params) as Record<string, unknown>[]
  if (body.method === "values") {
    return sendJson(response, 200, { rows: rows.map(Object.values) })
  }
  if (body.method === "get") {
    return sendJson(response, 200, { rows: [[rows[0]]] })
  }
  return sendJson(response, 200, { rows })
}

async function handleAudio(
  name: string,
  request: Connect.IncomingMessage,
  response: ServerResponse,
) {
  const file = join(recordingsDir, safeName(name))

  if (request.method === "PUT") {
    writeFileSync(file, await readBody(request))
    return sendJson(response, 200, { ok: true })
  }
  if (request.method === "DELETE") {
    if (existsSync(file)) unlinkSync(file)
    return sendJson(response, 200, { ok: true })
  }
  if (!existsSync(file)) return sendJson(response, 404, { error: "not found" })

  response.statusCode = 200
  response.setHeader("content-type", "audio/wav")
  response.end(readFileSync(file))
}

export function devDatabase(): Plugin {
  return {
    name: "wispr:dev-database",
    configureServer(server) {
      server.middlewares.use(async (request, response, next) => {
        const path = (request.url ?? "").split("?")[0] ?? ""
        if (!path.startsWith("/__wispr/")) return next()

        try {
          if (path === "/__wispr/db") return await handleDb(request, response)
          if (path.startsWith("/__wispr/audio/")) {
            return await handleAudio(
              decodeURIComponent(path.slice("/__wispr/audio/".length)),
              request,
              response,
            )
          }
          return sendJson(response, 404, { error: "unknown route" })
        } catch (error) {
          return sendJson(response, 500, { error: (error as Error).message })
        }
      })
    },
  }
}
