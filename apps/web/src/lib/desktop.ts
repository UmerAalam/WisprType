import { invoke } from "@tauri-apps/api/core"
import { listen } from "@tauri-apps/api/event"
import { writeText } from "@tauri-apps/plugin-clipboard-manager"

export function isDesktop(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window
}

/** The Rust side registers Alt+W globally and forwards it to the webview. */
export async function onToggle(handler: () => void): Promise<() => void> {
  if (!isDesktop()) return () => {}
  return listen("wispr-toggle", handler)
}

/**
 * Right Ctrl press and release, from the low-level keyboard hook. The plugin
 * based hotkey cannot carry this: RegisterHotKey never reports a release.
 */
export async function onHoldKey(
  handler: (down: boolean) => void,
): Promise<() => void> {
  if (!isDesktop()) return () => {}
  return listen<{ down: boolean }>("wispr-key", (event) =>
    handler(event.payload.down),
  )
}

export async function showBar(focus = true): Promise<void> {
  if (isDesktop()) await invoke("show_bar", { focus })
}

export async function hideBar(): Promise<void> {
  if (isDesktop()) await invoke("hide_bar")
}

/** Insert the transcript into the field that had focus before the bar opened. */
export async function insertText(text: string): Promise<void> {
  if (!isDesktop()) {
    await copyText(text)
    return
  }
  await invoke("insert_text", { text })
}

/**
 * Writes a line to the dev console through the Rust log plugin, which is the
 * only way to read timings from the hidden overlay window. The plugin is
 * registered in debug builds, so a release build ignores the call.
 */
export async function logNote(note: string): Promise<void> {
  console.log(`[wispr] ${note}`)
  if (isDesktop()) await invoke("log_note", { note }).catch(() => {})
}

export async function copyText(text: string): Promise<void> {
  if (isDesktop()) {
    await writeText(text)
    return
  }
  await navigator.clipboard.writeText(text)
}
