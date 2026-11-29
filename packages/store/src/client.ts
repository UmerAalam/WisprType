import { drizzle } from "drizzle-orm/sqlite-proxy"
import type { SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy"

import * as schema from "./schema"
import { isDesktop } from "./env"

export type Store = SqliteRemoteDatabase<typeof schema>

type Method = "run" | "all" | "values" | "get"

let instance: Store | null = null

export function store(): Store {
  instance ??= drizzle(runSql, { schema })
  return instance
}

async function runSql(
  sql: string,
  params: unknown[],
  method: Method,
): Promise<{ rows: unknown[] }> {
  const statement = castLimit(sql)
  return isDesktop()
    ? runInTauri(statement, params, method)
    : runInDev(statement, params, method)
}

/**
 * tauri-plugin-sql binds every JSON number as a float, and SQLite rejects a
 * float in a LIMIT with "datatype mismatch" - so drizzle's `limit ?` needs to
 * say what it means. Both transports get the same statement, because a query
 * that only works in one of them is worse than a cast.
 */
function castLimit(sql: string): string {
  return sql.replace(/\blimit \?/gi, "limit cast(? as integer)")
}

/** `Database` is the module's default export, so only the type is static. */
type Connection = {
  execute: (sql: string, params?: unknown[]) => Promise<unknown>
  select: <T>(sql: string, params?: unknown[]) => Promise<T>
}

let connection: Connection | null = null

async function tauriDb(): Promise<Connection> {
  if (!connection) {
    const { default: Database } = await import("@tauri-apps/plugin-sql")
    connection = (await Database.load(
      "sqlite:wispr.db",
    )) as unknown as Connection
  }
  return connection
}

/**
 * Schema changes are applied by `tauri-plugin-sql` in Rust from the same files
 * drizzle-kit writes into ./migrations, so the webview never runs a migration.
 */
async function runInTauri(
  sql: string,
  params: unknown[],
  method: Method,
): Promise<{ rows: unknown[] }> {
  const db = await tauriDb()
  const bindings = params.map(toBinding)

  if (method === "run") {
    await db.execute(sql, bindings)
    return { rows: [] }
  }
  const rows = await db.select<Record<string, unknown>[]>(sql, bindings)
  if (method === "all") return { rows }
  if (method === "values") {
    return { rows: rows.map((row) => Object.values(row)) }
  }
  return { rows: [[rows[0]]] }
}

function toBinding(value: unknown): unknown {
  if (typeof value === "boolean") return value ? 1 : 0
  if (value instanceof Date) return value.getTime()
  return value
}

async function runInDev(
  sql: string,
  params: unknown[],
  method: Method,
): Promise<{ rows: unknown[] }> {
  const response = await fetch("/__wispr/db", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sql, params, method }),
  })
  if (!response.ok) {
    throw new Error(`dev database call failed: ${await response.text()}`)
  }
  return response.json() as Promise<{ rows: unknown[] }>
}
