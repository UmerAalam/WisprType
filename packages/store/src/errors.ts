/**
 * drizzle reports a failed statement as "Failed query: <sql> params: <n>", which
 * repeats what the caller already knows and hides why the driver refused it. The
 * reason is nested in `cause`, and `tauri-plugin-sql` rejects with a bare string
 * rather than an Error, so the chain has to be walked by type.
 */
export function describeError(error: unknown): string {
  let node: unknown = error
  let deepest = ""

  while (node !== null && node !== undefined) {
    const text =
      typeof node === "string"
        ? node
        : node instanceof Error
          ? node.message
          : ""
    if (text) deepest = text
    node = node instanceof Error ? node.cause : undefined
  }

  return deepest || (error instanceof Error ? error.message : String(error))
}
