import { useState } from "react"
import { BookOpen, Plus, Trash2 } from "lucide-react"
import {
  addDictionary,
  deleteDictionary,
  listDictionary,
  type DictionaryEntry,
} from "@repo/store"

import { Button, Card, Empty, IconButton, TextInput } from "../components/ui"
import { useQuery } from "../lib/hooks"

export function DictionaryView() {
  const entries = useQuery<DictionaryEntry[]>(() => listDictionary())
  const [term, setTerm] = useState("")
  const [replacement, setReplacement] = useState("")
  const rows = entries.data ?? []

  async function add() {
    if (!term.trim()) return
    await addDictionary(term.trim(), replacement.trim() || term.trim())
    setTerm("")
    setReplacement("")
    entries.reload()
  }

  return (
    <div className="flex flex-col gap-6">
      <Card eyebrow="Dictionary" title="Words the transcript should use">
        <p className="muted mb-4 text-xs leading-relaxed">
          The pill rewrites these before typing, so an acronym the model
          mishears can be fixed here instead of re-trained.
        </p>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void add()
          }}
        >
          <TextInput
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder="What you hear, e.g. vier type"
            className="min-w-52 flex-1"
          />
          <TextInput
            value={replacement}
            onChange={(event) => setReplacement(event.target.value)}
            placeholder="Write as, e.g. WisprType"
            className="min-w-52 flex-1"
          />
          <Button type="submit">
            <Plus size={15} /> Add
          </Button>
        </form>
      </Card>

      <Card title={`${rows.length} ${rows.length === 1 ? "entry" : "entries"}`}>
        {rows.length === 0 ? (
          <Empty
            icon={BookOpen}
            title="No corrections yet"
            note="Add a phrase above. Each one is a whole-word, case-insensitive match."
          />
        ) : (
          <ul className="flex flex-col">
            {rows.map((entry) => (
              <li
                key={entry.id}
                className="flex items-center gap-3 border-b border-[var(--line)] py-3 last:border-0"
              >
                <span className="muted flex-1 truncate text-sm line-through decoration-1">
                  {entry.term}
                </span>
                <span className="flex-1 truncate text-sm font-medium">
                  {entry.replacement}
                </span>
                <IconButton
                  icon={Trash2}
                  label="Delete"
                  onClick={() => {
                    void deleteDictionary(entry.id).then(() => entries.reload())
                  }}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
