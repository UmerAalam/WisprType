export { store, type Store } from "./client"
export { describeError } from "./errors"
export { isDesktop } from "./env"
export * from "./queries"
export {
  audioFileName,
  audioUrl,
  deleteAudio,
  encodeWav,
  saveAudio,
} from "./audio"
export type {
  DictionaryEntry,
  Dictation,
  Meeting,
  Note,
  Snippet,
  Style,
  Transform,
} from "./schema"
export {
  dictionary,
  dictations,
  meetings,
  notes,
  settings,
  snippets,
  styles,
  transforms,
} from "./schema"
