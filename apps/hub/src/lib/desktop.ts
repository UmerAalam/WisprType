import { isDesktop } from "@repo/store"

/** The hub raises the pill rather than recording itself: only one window may own
 * the microphone and the keystroke injection at a time. */
export async function showPill(): Promise<void> {
  if (!isDesktop()) return
  const { invoke } = await import("@tauri-apps/api/core")
  await invoke("show_bar", { focus: true })
}
