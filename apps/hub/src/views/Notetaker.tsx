import { useState } from "react"
import { Check, FileText, NotebookPen, Plus, Trash2 } from "lucide-react"
import { deleteNote, listNotes, saveNote, type Note } from "@repo/store"

import {
  Button,
  Empty,
  IconButton,
  TextArea,
  TextInput,
} from "../components/ui"
import { clockTime, dayLabel } from "../lib/format"
import { useDebounced, useQuery } from "../lib/hooks"

export function NotetakerView() {
  const notes = useQuery<Note[]>(() => listNotes("note"))
  const [activeId, setActiveId] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [dirty, setDirty] = useState(false)
  const [saved, setSaved] = useState(false)

  const rows = notes.data ?? []
  const active = rows.find((row) => row.id === activeId) ?? null

  useDebounced(
    () => {
      if (!dirty) return
      void saveNote({
        id: activeId ?? undefined,
        title,
        body,
        kind: "note",
      }).then((id) => {
        setActiveId(id)
        setDirty(false)
        setSaved(true)
        notes.reload()
        window.setTimeout(() => setSaved(false), 1600)
      })
    },
    800,
    [title, body, dirty],
  )

  function open(note: Note) {
    setActiveId(note.id)
    setTitle(note.title)
    setBody(note.body)
    setDirty(false)
  }

  function create() {
    setActiveId(null)
    setTitle("")
    setBody("")
    setDirty(false)
  }

  async function remove() {
    if (!activeId) return
    await deleteNote(activeId)
    create()
    notes.reload()
  }

  return (
    <div className="flex h-[calc(100vh-180px)] gap-6">
      <aside className="surface flex w-72 shrink-0 flex-col rounded-2xl p-3">
        <div className="mb-3 flex items-center justify-between px-1">
          <span className="eyebrow">Notes</span>
          <IconButton
            icon={Plus}
            label="New note"
            onClick={create}
            tone="solid"
          />
        </div>
        <div className="scroll flex-1 overflow-y-auto">
          {rows.length === 0 && (
            <p className="muted px-2 py-6 text-center text-xs">
              No notes yet. Save a dictation as a note, or start one here.
            </p>
          )}
          {rows.map((note) => (
            <button
              key={note.id}
              type="button"
              onClick={() => open(note)}
              className={`mb-1 block w-full rounded-xl px-3 py-2 text-left transition-colors ${
                note.id === activeId
                  ? "bg-[var(--accent)]/12"
                  : "hover:bg-[var(--line)]"
              }`}
            >
              <div className="truncate text-sm font-medium">
                {note.title || "Untitled"}
              </div>
              <div className="muted mt-0.5 text-[11px]">
                {dayLabel(note.updatedAt)} · {clockTime(note.updatedAt)}
              </div>
            </button>
          ))}
        </div>
      </aside>

      <section className="surface flex min-w-0 flex-1 flex-col rounded-2xl p-5">
        {rows.length === 0 && !activeId ? (
          <Empty
            icon={NotebookPen}
            title="Nothing to show yet"
            note="Notes are stored in the same local database as your dictations."
          />
        ) : (
          <>
            <TextInput
              value={title}
              placeholder="Untitled note"
              onChange={(event) => {
                setTitle(event.target.value)
                setDirty(true)
              }}
              className="mb-3 border-0 bg-transparent px-0 text-xl font-semibold focus:border-0"
            />
            <TextArea
              value={body}
              placeholder="Write, or paste a transcript..."
              onChange={(event) => {
                setBody(event.target.value)
                setDirty(true)
              }}
              className="min-h-0 flex-1 resize-none font-normal leading-relaxed"
            />
            <footer className="mt-4 flex items-center justify-between">
              <span className="muted flex items-center gap-2 text-xs">
                {saved && <Check size={14} />}
                {body.trim().split(/\s+/).filter(Boolean).length} words
                {active && ` · edited ${clockTime(active.updatedAt)}`}
              </span>
              <div className="flex items-center gap-2">
                <Button variant="ghost" onClick={() => void remove()}>
                  <Trash2 size={15} /> Delete
                </Button>
                <Button onClick={create}>
                  <FileText size={15} /> New note
                </Button>
              </div>
            </footer>
          </>
        )}
      </section>
    </div>
  )
}
