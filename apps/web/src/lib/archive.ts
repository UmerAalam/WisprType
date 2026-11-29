import {
  applyDictionary,
  audioFileName,
  encodeWav,
  getSetting,
  listDictionary,
  saveAudio,
  saveDictation,
  type DictionaryEntry,
} from "@repo/store"
import type { Recording } from "./audio"
import { logNote } from "./desktop"

/**
 * The hub is only worth having if the bar feeds it: a finished dictation is
 * corrected, stored, and kept beside its audio.
 */

/**
 * Cached so the typing path stays synchronous. Reading the dictionary between
 * "transcribed" and "typed" would put a database round trip in front of the
 * keystrokes the user is already waiting for.
 */
let corrections: DictionaryEntry[] = []

export async function refreshCorrections(): Promise<void> {
  try {
    corrections = await listDictionary()
  } catch (error) {
    // A missing database means no corrections, not a failed dictation.
    void logNote(`dictionary unread: ${message(error)}`)
  }
}

export function applyCorrections(text: string): string {
  return corrections.length > 0 ? applyDictionary(text, corrections) : text
}

export async function archiveDictation(input: {
  recording: Recording
  text: string
  mode: string
  trigger: string
  backend: string
  words?: unknown
  realtimeFactor?: number | null
  decodeMs?: number | null
  fillers?: number | null
  speakerCount?: number | null
}): Promise<void> {
  const createdAt = Date.now()
  try {
    let audioFile: string | null = null
    if ((await getSetting("save_recordings")) !== "0") {
      audioFile = audioFileName(createdAt)
      await saveAudio(
        audioFile,
        encodeWav(input.recording.samples, input.recording.sampleRate),
      )
    }

    await saveDictation({
      createdAt,
      durationSeconds: input.recording.durationSeconds,
      text: input.text,
      words: input.words,
      audioFile,
      mode: input.mode,
      trigger: input.trigger,
      backend: input.backend,
      realtimeFactor: input.realtimeFactor,
      decodeMs: input.decodeMs,
      fillers: input.fillers,
      speakerCount: input.speakerCount,
    })
    void logNote(`stored dictation: ${input.text.slice(0, 48)}`)
  } catch (error) {
    void logNote(`dictation not stored: ${message(error)}`)
  }
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
