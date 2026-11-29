import { and, desc, eq, like } from "drizzle-orm"

import { store } from "./client"
import {
  dictionary,
  dictations,
  meetings,
  notes,
  settings,
  snippets,
  styles,
  transforms,
} from "./schema"
import type {
  DictionaryEntry,
  Dictation,
  Meeting,
  Note,
  Snippet,
  Style,
  Transform,
} from "./schema"

export function newId(): string {
  return typeof crypto === "undefined"
    ? `${Date.now()}-${Math.random().toString(36).slice(2)}`
    : crypto.randomUUID()
}

/** Local calendar day, which is what "Today's dictations" means to a user. */
export function dayOf(ms: number): string {
  const date = new Date(ms)
  const pad = (value: number) => String(value).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length
}

export type DictationInput = {
  createdAt: number
  durationSeconds: number
  text: string
  words?: unknown
  audioFile?: string | null
  mode: string
  trigger?: string | null
  backend?: string | null
  realtimeFactor?: number | null
  decodeMs?: number | null
  fillers?: number | null
  speakerCount?: number | null
  noteId?: string | null
}

export async function saveDictation(input: DictationInput): Promise<string> {
  const id = newId()
  await store()
    .insert(dictations)
    .values({
      id,
      createdAt: input.createdAt,
      day: dayOf(input.createdAt),
      durationSeconds: input.durationSeconds,
      text: input.text,
      wordCount: countWords(input.text),
      words: input.words === undefined ? null : JSON.stringify(input.words),
      audioFile: input.audioFile ?? null,
      mode: input.mode,
      trigger: input.trigger ?? null,
      backend: input.backend ?? null,
      realtimeFactor: input.realtimeFactor ?? null,
      decodeMs: input.decodeMs ?? null,
      fillers: input.fillers ?? null,
      speakerCount: input.speakerCount ?? null,
      noteId: input.noteId ?? null,
    })
  return id
}

export async function listDictations(
  options: {
    day?: string
    search?: string
    limit?: number
  } = {},
): Promise<Dictation[]> {
  const conditions = []
  if (options.day) conditions.push(eq(dictations.day, options.day))
  if (options.search)
    conditions.push(like(dictations.text, `%${options.search}%`))

  return store()
    .select()
    .from(dictations)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(dictations.createdAt))
    .limit(options.limit ?? 200)
    .all()
}

export async function deleteDictation(id: string): Promise<void> {
  await store().delete(dictations).where(eq(dictations.id, id))
}

export type DayBucket = { day: string; count: number; words: number }

export type Insights = {
  totalDictations: number
  totalWords: number
  totalSeconds: number
  todayCount: number
  todayWords: number
  wordsPerMinute: number
  streakDays: number
  days: DayBucket[]
}

/**
 * Derived from the dictation rows on every read. A stored counter would drift
 * the first time a recording is deleted.
 */
export async function readInsights(): Promise<Insights> {
  const totals = await store()
    .select({
      count: dictations.id,
      words: dictations.wordCount,
      seconds: dictations.durationSeconds,
    })
    .from(dictations)
    .all()

  const buckets = await store()
    .select({
      day: dictations.day,
      count: dictations.id,
      words: dictations.wordCount,
    })
    .from(dictations)
    .orderBy(desc(dictations.day))
    .all()

  const perDay = new Map<string, DayBucket>()
  for (const row of buckets) {
    const entry = perDay.get(row.day) ?? { day: row.day, count: 0, words: 0 }
    entry.count += 1
    entry.words += Number(row.words ?? 0)
    perDay.set(row.day, entry)
  }
  const days = [...perDay.values()].sort((a, b) => (a.day < b.day ? 1 : -1))

  const seconds = totals.reduce((sum, row) => sum + Number(row.seconds ?? 0), 0)
  const words = totals.reduce((sum, row) => sum + Number(row.words ?? 0), 0)
  const today = dayOf(Date.now())
  const todayBucket = perDay.get(today)

  return {
    totalDictations: totals.length,
    totalWords: words,
    totalSeconds: seconds,
    todayCount: todayBucket?.count ?? 0,
    todayWords: todayBucket?.words ?? 0,
    wordsPerMinute: seconds > 0 ? Math.round((words / seconds) * 60) : 0,
    streakDays: streakOf(days.map((bucket) => bucket.day)),
    days: days.slice(0, 14).reverse(),
  }
}

/** Consecutive days ending today (or yesterday, if today has no dictation yet). */
function streakOf(sortedDays: string[]): number {
  const seen = new Set(sortedDays)
  const cursor = new Date()
  if (!seen.has(dayOf(cursor.getTime()))) cursor.setDate(cursor.getDate() - 1)

  let streak = 0
  while (seen.has(dayOf(cursor.getTime()))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export async function listNotes(kind?: string): Promise<Note[]> {
  return store()
    .select()
    .from(notes)
    .where(kind ? eq(notes.kind, kind) : undefined)
    .orderBy(desc(notes.updatedAt))
    .limit(200)
    .all()
}

export async function saveNote(input: {
  id?: string
  title?: string
  body: string
  kind?: string
  meetingId?: string | null
}): Promise<string> {
  const id = input.id ?? newId()
  const now = Date.now()
  const existing = input.id
    ? (await store().select().from(notes).where(eq(notes.id, id)).all())[0]
    : undefined

  const values = {
    title: input.title ?? existing?.title ?? "",
    body: input.body,
    kind: input.kind ?? existing?.kind ?? "note",
    meetingId: input.meetingId ?? existing?.meetingId ?? null,
    updatedAt: now,
  }

  if (existing) {
    await store().update(notes).set(values).where(eq(notes.id, id))
  } else {
    await store()
      .insert(notes)
      .values({ id, createdAt: now, ...values })
  }
  return id
}

export async function deleteNote(id: string): Promise<void> {
  await store().delete(notes).where(eq(notes.id, id))
}

export async function listMeetings(): Promise<Meeting[]> {
  return store()
    .select()
    .from(meetings)
    .orderBy(desc(meetings.createdAt))
    .limit(200)
    .all()
}

export async function saveMeeting(input: {
  id?: string
  title?: string
  transcript?: string
  summary?: string
  status?: string
  audioFile?: string | null
  durationSeconds?: number
}): Promise<string> {
  const id = input.id ?? newId()
  const existing = input.id
    ? (
        await store().select().from(meetings).where(eq(meetings.id, id)).all()
      )[0]
    : undefined

  const values = {
    title: input.title ?? existing?.title ?? "Untitled meeting",
    transcript: input.transcript ?? existing?.transcript ?? "",
    summary: input.summary ?? existing?.summary ?? "",
    status: input.status ?? existing?.status ?? "idle",
    audioFile: input.audioFile ?? existing?.audioFile ?? null,
    durationSeconds: input.durationSeconds ?? existing?.durationSeconds ?? 0,
  }

  if (existing) {
    await store().update(meetings).set(values).where(eq(meetings.id, id))
  } else {
    await store()
      .insert(meetings)
      .values({ id, createdAt: Date.now(), ...values })
  }
  return id
}

export async function deleteMeeting(id: string): Promise<void> {
  await store().delete(meetings).where(eq(meetings.id, id))
}

export async function listDictionary(): Promise<DictionaryEntry[]> {
  return store()
    .select()
    .from(dictionary)
    .orderBy(desc(dictionary.createdAt))
    .all()
}

export async function addDictionary(
  term: string,
  replacement: string,
): Promise<string> {
  const id = newId()
  await store()
    .insert(dictionary)
    .values({ id, createdAt: Date.now(), term, replacement })
  return id
}

export async function deleteDictionary(id: string): Promise<void> {
  await store().delete(dictionary).where(eq(dictionary.id, id))
}

/** Rewrites known terms in a finished transcript before it reaches the field. */
export function applyDictionary(
  text: string,
  entries: Pick<DictionaryEntry, "term" | "replacement">[],
): string {
  let output = text
  for (const entry of entries) {
    if (!entry.term || !entry.replacement) continue
    output = output.replace(wholeWord(entry.term), entry.replacement)
  }
  return output
}

function wholeWord(term: string): RegExp {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, "giu")
}

export async function listSnippets(): Promise<Snippet[]> {
  return store().select().from(snippets).orderBy(desc(snippets.createdAt)).all()
}

export async function saveSnippet(input: {
  id?: string
  name: string
  shortcut?: string
  body: string
}): Promise<string> {
  const id = input.id ?? newId()
  if (input.id) {
    await store()
      .update(snippets)
      .set({
        name: input.name,
        shortcut: input.shortcut ?? "",
        body: input.body,
      })
      .where(eq(snippets.id, id))
  } else {
    await store()
      .insert(snippets)
      .values({
        id,
        createdAt: Date.now(),
        name: input.name,
        shortcut: input.shortcut ?? "",
        body: input.body,
      })
  }
  return id
}

export async function deleteSnippet(id: string): Promise<void> {
  await store().delete(snippets).where(eq(snippets.id, id))
}

export async function listStyles(): Promise<Style[]> {
  return store().select().from(styles).orderBy(styles.name).all()
}

export async function saveStyle(input: {
  id?: string
  name: string
  instruction?: string
  isDefault?: boolean
}): Promise<string> {
  const id = input.id ?? newId()
  if (input.isDefault) {
    await store().update(styles).set({ isDefault: 0 })
  }
  if (input.id) {
    await store()
      .update(styles)
      .set({
        name: input.name,
        instruction: input.instruction ?? "",
        isDefault: input.isDefault ? 1 : 0,
      })
      .where(eq(styles.id, id))
  } else {
    await store()
      .insert(styles)
      .values({
        id,
        createdAt: Date.now(),
        name: input.name,
        instruction: input.instruction ?? "",
        isDefault: input.isDefault ? 1 : 0,
      })
  }
  return id
}

export async function deleteStyle(id: string): Promise<void> {
  await store().delete(styles).where(eq(styles.id, id))
}

export async function listTransforms(): Promise<Transform[]> {
  return store().select().from(transforms).orderBy(transforms.name).all()
}

export async function saveTransform(input: {
  id?: string
  name: string
  instruction: string
}): Promise<string> {
  const id = input.id ?? newId()
  if (input.id) {
    await store()
      .update(transforms)
      .set({ name: input.name, instruction: input.instruction })
      .where(eq(transforms.id, id))
  } else {
    await store()
      .insert(transforms)
      .values({ id, createdAt: Date.now(), ...input })
  }
  return id
}

export async function deleteTransform(id: string): Promise<void> {
  await store().delete(transforms).where(eq(transforms.id, id))
}

export async function getSetting(key: string): Promise<string | null> {
  const rows = await store()
    .select()
    .from(settings)
    .where(eq(settings.key, key))
    .all()
  return rows[0]?.value ?? null
}

export async function setSetting(key: string, value: string): Promise<void> {
  const existing = await getSetting(key)
  if (existing === null) {
    await store().insert(settings).values({ key, value })
  } else {
    await store().update(settings).set({ value }).where(eq(settings.key, key))
  }
}
