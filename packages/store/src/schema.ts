import {
  index,
  integer,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core"

/**
 * Everything the hub shows. Ids are generated in JS so an insert does not have
 * to round-trip through a driver that cannot return one; timestamps are epoch
 * milliseconds and days are local "YYYY-MM-DD" strings, so grouping happens on
 * text instead of date functions the SQLite build may not include.
 */

export const dictations = sqliteTable(
  "dictations",
  {
    id: text("id").primaryKey(),
    createdAt: integer("created_at").notNull(),
    day: text("day").notNull(),
    durationSeconds: real("duration_seconds").notNull(),
    text: text("text").notNull(),
    wordCount: integer("word_count").notNull(),
    /** Word timings as JSON, so a recording can be re-transcribed later. */
    words: text("words"),
    /** File name under the recordings directory, not a path. */
    audioFile: text("audio_file"),
    mode: text("mode").notNull(),
    trigger: text("trigger"),
    backend: text("backend"),
    realtimeFactor: real("realtime_factor"),
    decodeMs: integer("decode_ms"),
    fillers: integer("fillers"),
    speakerCount: integer("speaker_count"),
    noteId: text("note_id"),
  },
  (table) => [
    index("dictations_day_idx").on(table.day),
    index("dictations_created_idx").on(table.createdAt),
  ],
)

export const notes = sqliteTable("notes", {
  id: text("id").primaryKey(),
  createdAt: integer("created_at").notNull(),
  updatedAt: integer("updated_at").notNull(),
  title: text("title").notNull().default(""),
  body: text("body").notNull().default(""),
  kind: text("kind").notNull().default("note"),
  meetingId: text("meeting_id"),
})

export const meetings = sqliteTable("meetings", {
  id: text("id").primaryKey(),
  createdAt: integer("created_at").notNull(),
  title: text("title").notNull().default("Untitled meeting"),
  audioFile: text("audio_file"),
  durationSeconds: real("duration_seconds").notNull().default(0),
  transcript: text("transcript").notNull().default(""),
  summary: text("summary").notNull().default(""),
  status: text("status").notNull().default("idle"),
})

/** Post-transcription replacements: what was heard, and what to write instead. */
export const dictionary = sqliteTable("dictionary", {
  id: text("id").primaryKey(),
  createdAt: integer("created_at").notNull(),
  term: text("term").notNull(),
  replacement: text("replacement").notNull(),
})

export const snippets = sqliteTable("snippets", {
  id: text("id").primaryKey(),
  createdAt: integer("created_at").notNull(),
  name: text("name").notNull(),
  shortcut: text("shortcut").notNull().default(""),
  body: text("body").notNull(),
})

export const styles = sqliteTable("styles", {
  id: text("id").primaryKey(),
  createdAt: integer("created_at").notNull(),
  name: text("name").notNull(),
  instruction: text("instruction").notNull().default(""),
  isDefault: integer("is_default").notNull().default(0),
})

export const transforms = sqliteTable("transforms", {
  id: text("id").primaryKey(),
  createdAt: integer("created_at").notNull(),
  name: text("name").notNull(),
  instruction: text("instruction").notNull(),
})

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
})

export type Dictation = typeof dictations.$inferSelect
export type Note = typeof notes.$inferSelect
export type Meeting = typeof meetings.$inferSelect
export type DictionaryEntry = typeof dictionary.$inferSelect
export type Snippet = typeof snippets.$inferSelect
export type Style = typeof styles.$inferSelect
export type Transform = typeof transforms.$inferSelect
