import { useState } from "react"
import { Check, FileText, PencilLine } from "lucide-react"
import { getSetting, saveNote, setSetting } from "@repo/store"

import { Button, Card } from "../components/ui"
import { useDebounced, useQuery } from "../lib/hooks"

const KEY = "scratchpad"

export function ScratchpadView() {
  const stored = useQuery(() => getSetting(KEY))
  const [text, setText] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const value = text ?? stored.data ?? ""

  useDebounced(
    () => {
      void setSetting(KEY, value).then(() => {
        setSaved(true)
        window.setTimeout(() => setSaved(false), 1500)
      })
    },
    700,
    [value],
  )

  const words = value.trim().split(/\s+/).filter(Boolean).length

  return (
    <Card
      eyebrow="Scratchpad"
      title="A place to think"
      action={
        <div className="flex items-center gap-2">
          <span className="muted flex items-center gap-1 text-xs">
            {saved && <Check size={13} />} {words} words
          </span>
          <Button
            onClick={() => {
              void saveNote({ title: "Scratchpad", body: value, kind: "note" })
            }}
          >
            <FileText size={15} /> Save as note
          </Button>
        </div>
      }
    >
      <textarea
        value={value}
        onChange={(event) => setText(event.target.value)}
        placeholder="Anything here autosaves. It is separate from your dictations, and nothing is typed anywhere until you copy it."
        className="surface-2 scroll h-[calc(100vh-290px)] min-h-64 w-full resize-none rounded-xl border border-[var(--line)] p-4 text-sm leading-relaxed outline-none placeholder:text-[color:var(--muted)] focus:border-[color:var(--accent)]"
      />
      {stored.error && (
        <p className="muted mt-3 flex items-center gap-2 text-xs">
          <PencilLine size={14} /> {stored.error}
        </p>
      )}
    </Card>
  )
}
