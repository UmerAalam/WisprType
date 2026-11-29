import { transcribe } from "./engine"
import { logNote } from "./desktop"

/**
 * Runs a real clip through the same worker path a dictation uses and reports the
 * numbers the hidden overlay window cannot be read from. Reached only from a
 * `?selftest=1` devUrl, so a shipped build never asks for the clip.
 */
export async function runSelfTest(): Promise<void> {
  const clip = await (await fetch("/_jfk.flac")).arrayBuffer()

  // Two passes, as the SDK's own decoder does them: one to learn the length,
  // then a 16 kHz mono render, because the model's frontend wants that rate.
  const probe = new OfflineAudioContext(1, 1, 44100)
  const decoded = await probe.decodeAudioData(clip)
  const frames = Math.max(1, Math.round(decoded.duration * 16000))
  const render = new OfflineAudioContext(1, frames, 16000)
  const source = render.createBufferSource()
  source.buffer = decoded
  source.connect(render.destination)
  source.start()
  const samples = (await render.startRendering()).getChannelData(0)

  const seconds = samples.length / 16000
  const started = performance.now()
  try {
    const result = await transcribe({
      samples,
      sampleRate: 16000,
      durationSeconds: seconds,
    })
    const wall = (performance.now() - started) / 1000
    const stages = Object.entries(result.timings)
      .map(([name, ms]) => `${name} ${((ms ?? 0) / 1000).toFixed(1)}s`)
      .join(", ")
    await logNote(
      `selftest: ${seconds.toFixed(1)}s of audio took ${wall.toFixed(1)}s ` +
        `(${stages}, ${result.realtimeFactor.toFixed(2)}x realtime): ` +
        JSON.stringify(result.text.slice(0, 80)),
    )
  } catch (error) {
    await logNote(
      `selftest failed: ${error instanceof Error ? error.message : String(error)}`,
    )
  }
}
