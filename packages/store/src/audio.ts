import { isDesktop } from "./env"
import { newId } from "./queries"

/**
 * Recordings live as plain WAV files next to the database rather than as blobs
 * in it: a transcript is a few kilobytes but ten minutes of 16 kHz mono audio is
 * 18 MB, and keeping it out of the row keeps the hub's queries cheap.
 */

export function audioFileName(createdAt: number): string {
  const stamp = new Date(createdAt).toISOString().replace(/[:.]/g, "-")
  return `${stamp}-${newId().slice(0, 8)}.wav`
}

/** 16-bit PCM mono, the smallest format every webview can play back natively. */
export function encodeWav(
  samples: Float32Array,
  sampleRate: number,
): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2)
  const view = new DataView(bytes.buffer)

  const ascii = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i += 1) {
      view.setUint8(offset + i, value.charCodeAt(i))
    }
  }

  ascii(0, "RIFF")
  view.setUint32(4, 36 + samples.length * 2, true)
  ascii(8, "WAVE")
  ascii(12, "fmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  ascii(36, "data")
  view.setUint32(40, samples.length * 2, true)

  for (let i = 0; i < samples.length; i += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[i] ?? 0))
    view.setInt16(
      44 + i * 2,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true,
    )
  }
  return bytes
}

export async function saveAudio(
  name: string,
  bytes: Uint8Array,
): Promise<void> {
  if (isDesktop()) {
    await invokeDesktop("save_recording", { name, data: toBase64(bytes) })
    return
  }
  const response = await fetch(`/__wispr/audio/${name}`, {
    method: "PUT",
    body: bytes.slice().buffer as ArrayBuffer,
  })
  if (!response.ok) throw new Error(`audio save failed: ${response.status}`)
}

/** Returns something usable as an `<audio src>`. */
export async function audioUrl(name: string): Promise<string | null> {
  if (!isDesktop()) return `/__wispr/audio/${name}`

  const encoded = await invokeDesktop<string | null>("load_recording", { name })
  if (!encoded) return null
  return blobUrl(fromBase64(encoded))
}

export async function deleteAudio(name: string): Promise<void> {
  if (isDesktop()) {
    await invokeDesktop("delete_recording", { name })
    return
  }
  await fetch(`/__wispr/audio/${name}`, { method: "DELETE" })
}

async function invokeDesktop<T>(
  command: string,
  args: Record<string, unknown>,
) {
  const { invoke } = await import("@tauri-apps/api/core")
  return invoke<T>(command, args)
}

function blobUrl(bytes: Uint8Array): string {
  return URL.createObjectURL(
    new Blob([bytes.slice().buffer as ArrayBuffer], { type: "audio/wav" }),
  )
}

function toBase64(bytes: Uint8Array): string {
  let binary = ""
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  return btoa(binary)
}

function fromBase64(encoded: string): Uint8Array {
  const binary = atob(encoded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}
