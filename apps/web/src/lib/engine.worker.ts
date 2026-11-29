/// <reference lib="webworker" />
import type {
  EngineReply,
  EngineRequest,
  EngineResult,
  Stage,
  Word,
} from "./engine-protocol"

/** A post-processing model that never settles must not hold the transcript. */
const STAGE_TIMEOUT_MS = 20_000

const ctx = self as unknown as Worker & {
  onmessage: ((event: MessageEvent<EngineRequest>) => void) | null
}

function post(reply: EngineReply) {
  ctx.postMessage(reply)
}

function withTimeout<T>(stage: Stage, work: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${stage} timed out after ${STAGE_TIMEOUT_MS / 1000}s`))
    }, STAGE_TIMEOUT_MS)
    work.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      },
    )
  })
}

type VozInstance = {
  transcribe: (
    audio: { samples: Float32Array; sampleRate: number },
    options?: { onProgress?: (fraction: number) => void },
  ) => Promise<{
    text: string
    words?: Word[]
    duration?: number
    processingTime?: number
    realtimeFactor?: number
  }>
}

type UhmInstance = {
  detect: (
    samples: Float32Array,
    sampleRate: number,
    options: { bias: "precision"; words: Word[] },
  ) => Promise<{ words?: Word[]; fillers?: unknown[] }>
  dispose?: () => void
}

type WhoTurn = { speaker: number; start: number; end: number }

type WhoInstance = {
  diarize: (input: {
    samples: Float32Array
    sampleRate: number
  }) => Promise<{ speakerCount: number; turns: WhoTurn[] }>
  dispose?: () => void
}

let vozPromise: Promise<VozInstance> | null = null
let uhmPromise: Promise<UhmInstance> | null = null
let whoPromise: Promise<WhoInstance> | null = null
let wasmThreads = 0

/**
 * The SDK pins the wasm pool to one thread, which is the right call when the
 * graphs run on a GPU and ruinous when they do not - a machine whose WebGPU
 * adapter has no `shader-f16` runs the whole encoder on the CPU, and one core of
 * it took 29.3 seconds over 11 seconds of speech. Eight took 7.1.
 * `configureOrt` applies the pin inside `Voz.load`, so the property is claimed
 * before the call, not after.
 *
 * The page has to be cross-origin isolated for the threads to exist, which is
 * what the COOP/COEP headers in `vite.config.ts` and `tauri.conf.json` are for.
 */
function claimWasmThreads(ort: { env: { wasm: { numThreads?: number } } }) {
  const cores =
    (self as unknown as { navigator?: { hardwareConcurrency?: number } })
      .navigator?.hardwareConcurrency ?? 4
  const threads = Math.max(1, Math.min(cores, 8))
  Object.defineProperty(ort.env.wasm, "numThreads", {
    configurable: true,
    get: () => threads,
    set: () => {},
  })
  wasmThreads = threads
  return threads
}

/** Models are large; load each once and reuse the instance for every dictation. */
function getVoz(
  onProgress: (fraction: number) => void,
  onStage?: (stage: Stage) => void,
): Promise<VozInstance> {
  if (!vozPromise) {
    onStage?.("model")
    vozPromise = Promise.all([
      import("onnxruntime-web/webgpu"),
      import("@desert-ant-labs/voz"),
    ])
      .then(([ort, module]) => {
        claimWasmThreads(ort)
        return module.Voz.load({ ort, onProgress }) as Promise<VozInstance>
      })
      .catch((error) => {
        vozPromise = null
        throw error
      })
  }
  return vozPromise
}

function getUhm(): Promise<UhmInstance> {
  if (!uhmPromise) {
    uhmPromise = import("@desert-ant-labs/uhm")
      .then((module) => module.Uhm.load() as unknown as Promise<UhmInstance>)
      .catch((error) => {
        uhmPromise = null
        throw error
      })
  }
  return uhmPromise
}

function getWho(onProgress: (fraction: number) => void): Promise<WhoInstance> {
  if (!whoPromise) {
    whoPromise = import("@desert-ant-labs/who")
      .then(
        (module) =>
          module.Who.load({
            accelerator: "auto",
            onProgress,
          }) as unknown as Promise<WhoInstance>,
      )
      .catch((error) => {
        whoPromise = null
        throw error
      })
  }
  return whoPromise
}

function labelSpeakers(words: Word[], turns: WhoTurn[]): Word[] {
  return words.map((word) => {
    const midpoint = (word.start + word.end) / 2
    const turn = turns.find(
      (candidate) => midpoint >= candidate.start && midpoint <= candidate.end,
    )
    return turn ? { ...word, speaker: turn.speaker } : word
  })
}

function formatBySpeaker(words: Word[]): string {
  const lines: string[] = []
  let currentSpeaker: number | undefined
  let currentWords: string[] = []

  const flush = () => {
    if (currentWords.length === 0) return
    lines.push(
      `Speaker ${(currentSpeaker ?? 0) + 1}: ${currentWords.join(" ")}`,
    )
  }

  for (const word of words) {
    const speaker = word.speaker ?? 0
    if (speaker !== currentSpeaker) {
      flush()
      currentSpeaker = speaker
      currentWords = []
    }
    currentWords.push(word.text)
  }
  flush()

  return lines.join("\n")
}

type Adapter = {
  info?: { vendor?: string; architecture?: string }
  isFallbackAdapter?: boolean
  features?: { has: (name: string) => boolean }
  requestAdapterInfo?: () => Promise<{ vendor?: string; architecture?: string }>
}

/**
 * SharedArrayBuffer, and so the threads the wasm runtime needs, only exist on a
 * cross-origin isolated page. Whether that happened is worth knowing whenever the
 * answer is the CPU, alongside WebNN, which is the other way out of it.
 */
function isolationNote() {
  const isolated = (self as unknown as { crossOriginIsolated?: boolean })
    .crossOriginIsolated
  const ml = (self as unknown as { navigator?: { ml?: unknown } }).navigator?.ml
  return `${isolated ? ", isolated" : ", not isolated"}, webnn ${ml ? "available" : "absent"}`
}

/**
 * What Voz is really running on. `bestProvider()` in the SDK picks the execution
 * provider with one test — an adapter that reports `shader-f16` — so the same
 * test is what decides between a GPU pass and a single-threaded wasm one, which
 * is the difference between a second and a minute.
 */
async function describeBackend(): Promise<string> {
  const gpu = (
    self as unknown as {
      navigator?: {
        gpu?: { requestAdapter: (o?: unknown) => Promise<Adapter | null> }
      }
    }
  ).navigator?.gpu
  if (!gpu) return `no WebGPU, running on CPU${isolationNote()}`
  try {
    const adapter = await gpu.requestAdapter({
      powerPreference: "high-performance",
    })
    if (!adapter) return `WebGPU refused, running on CPU${isolationNote()}`
    const info = adapter.info ?? (await adapter.requestAdapterInfo?.())
    const label = info?.architecture || info?.vendor || "adapter"
    if (adapter.isFallbackAdapter) {
      return `WebGPU software (${label}), running on CPU${isolationNote()}`
    }
    return adapter.features?.has("shader-f16")
      ? `WebGPU (${label})`
      : `WebGPU (${label}) without f16, running on CPU${isolationNote()}`
  } catch {
    return "WebGPU query failed"
  }
}

async function runPreload(id: number) {
  post({ kind: "stage", id, stage: "model" })
  const backend = await describeBackend()
  post({ kind: "backend", id, backend })
  const voz = await getVoz(
    (fraction) => post({ kind: "progress", id, fraction }),
    (stage) => post({ kind: "stage", id, stage }),
  )
  void voz
  if (backend.includes("CPU") && wasmThreads > 1) {
    post({ kind: "backend", id, backend: `${backend}, ${wasmThreads} threads` })
  }
  post({ kind: "progress", id, fraction: 1 })
  post({ kind: "stage", id, stage: "extras" })
  // Uhm and Who only post-process, so a slow download must not delay readiness.
  void Promise.allSettled([getUhm(), getWho(() => {})])
  post({ kind: "ready", id })
}

/** Fast Voz-only pass for live mode, where latency matters more than cleanup. */
async function runChunk(id: number, samples: Float32Array, sampleRate: number) {
  post({ kind: "stage", id, stage: "model" })
  const voz = await getVoz(
    () => {},
    (stage) => post({ kind: "stage", id, stage }),
  )
  post({ kind: "stage", id, stage: "decode" })
  const result = await voz.transcribe(
    { samples, sampleRate },
    { onProgress: (fraction) => post({ kind: "progress", id, fraction }) },
  )
  post({ kind: "words", id, words: result.words ?? [] })
}

async function runFull(id: number, samples: Float32Array, sampleRate: number) {
  const timings: Partial<Record<Stage, number>> = {}
  const stage = (next: Stage) => post({ kind: "stage", id, stage: next })

  const modelStart = Date.now()
  stage("model")
  const voz = await getVoz(
    (fraction) => post({ kind: "progress", id, fraction }),
    stage,
  )
  timings.model = Date.now() - modelStart

  const decodeStart = Date.now()
  stage("decode")
  const result = await voz.transcribe(
    { samples, sampleRate },
    { onProgress: (fraction) => post({ kind: "progress", id, fraction }) },
  )
  const decodeMs = Date.now() - decodeStart
  timings.decode = decodeMs
  const words: Word[] = result.words ?? []
  const audioSeconds = result.duration ?? samples.length / sampleRate
  // Seconds of audio per second of wall clock, which is how Voz reports it, so
  // under 1 means the pass is slower than the speech took to say.
  const realtimeFactor =
    result.realtimeFactor ??
    (decodeMs > 0 ? audioSeconds / (decodeMs / 1000) : 0)

  const payload = await tidy(
    id,
    samples,
    sampleRate,
    words,
    result.text,
    timings,
    realtimeFactor,
  )
  post({ kind: "result", id, result: payload })
}

/**
 * Filler removal and speaker labels, which are two more models over audio the
 * encoder has already read. `realtimeFactor` decides whether the machine can
 * afford them: once the encoder cannot beat realtime, each of them spends its
 * whole timeout to buy back a second or two of tidying.
 */
async function tidy(
  id: number,
  samples: Float32Array,
  sampleRate: number,
  words: Word[],
  rawText: string,
  timings: Partial<Record<Stage, number>>,
  realtimeFactor: number,
): Promise<EngineResult> {
  const stage = (next: Stage) => post({ kind: "stage", id, stage: next })
  const affordExtras = realtimeFactor >= 1

  let cleanedWords = words
  let fillers = 0
  let fillerCleanupSkipped = !affordExtras
  let speakerCount = 1
  let speakerDiarizationSkipped = !affordExtras
  let labeledWords = words

  if (affordExtras) {
    const fillerStart = Date.now()
    stage("fillers")
    try {
      const uhm = await withTimeout("fillers", getUhm())
      const detected = await withTimeout(
        "fillers",
        uhm.detect(samples, sampleRate, { bias: "precision", words }),
      )
      if (Array.isArray(detected.words) && detected.words.length > 0) {
        cleanedWords = detected.words
      }
      fillers = detected.fillers?.length ?? 0
    } catch (error) {
      // A failed filler pass must never lose the transcript.
      fillerCleanupSkipped = true
      console.warn("Uhm filler cleanup was skipped:", error)
    } finally {
      timings.fillers = Date.now() - fillerStart
    }

    const speakerStart = Date.now()
    stage("speakers")
    labeledWords = cleanedWords
    try {
      const who = await withTimeout(
        "speakers",
        getWho(() => {}),
      )
      const diarization = await withTimeout(
        "speakers",
        who.diarize({ samples, sampleRate }),
      )
      speakerCount = diarization.speakerCount || 1
      if (speakerCount > 1) {
        labeledWords = labelSpeakers(cleanedWords, diarization.turns)
      }
    } catch (error) {
      speakerDiarizationSkipped = true
      console.warn("Who speaker labeling was skipped:", error)
    } finally {
      timings.speakers = Date.now() - speakerStart
    }
  } else {
    console.warn(
      `Uhm and Who were skipped: the encoder ran at ${realtimeFactor.toFixed(2)}x realtime`,
    )
  }

  const plainText = (
    labeledWords.length > 0
      ? labeledWords.map((word) => word.text).join(" ")
      : rawText
  ).trim()

  const text =
    speakerCount > 1 && !speakerDiarizationSkipped && labeledWords.length > 0
      ? formatBySpeaker(labeledWords)
      : plainText

  return {
    text,
    words: labeledWords,
    fillers,
    fillerCleanupSkipped,
    speakerCount,
    speakerDiarizationSkipped,
    timings,
    realtimeFactor,
  }
}

/**
 * Finishes a recording whose words arrived while the key was still held. The
 * encoder has seen this audio already, so running it again would spend the whole
 * clip's decode time after the release - the exact wait the streamed passes exist
 * to remove.
 */
async function runPolish(
  id: number,
  samples: Float32Array,
  sampleRate: number,
  words: Word[],
  realtimeFactor: number,
) {
  const timings: Partial<Record<Stage, number>> = {}
  const payload = await tidy(
    id,
    samples,
    sampleRate,
    words,
    words.map((word) => word.text).join(" "),
    timings,
    realtimeFactor,
  )
  post({ kind: "result", id, result: payload })
}

/**
 * ONNX holds one device and a lot of memory per instance, so decodes run one at
 * a time even though the client only ever awaits a single request.
 */
let queue: Promise<void> = Promise.resolve()

ctx.onmessage = (event) => {
  const request = event.data
  const run =
    request.kind === "preload"
      ? () => runPreload(request.id)
      : request.kind === "chunk"
        ? () => runChunk(request.id, request.samples, request.sampleRate)
        : request.kind === "polish"
          ? () =>
              runPolish(
                request.id,
                request.samples,
                request.sampleRate,
                request.words,
                request.realtimeFactor,
              )
          : () => runFull(request.id, request.samples, request.sampleRate)

  queue = queue.then(run, run).catch((error: unknown) => {
    const detail = error instanceof Error ? error.message : String(error)
    post({ kind: "fail", id: request.id, message: detail || "Engine failed" })
  })
}
