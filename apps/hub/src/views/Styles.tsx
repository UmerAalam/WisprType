import { useState } from "react"
import { Check, Plus, Sparkles, Trash2 } from "lucide-react"
import {
  deleteStyle,
  listStyles,
  saveStyle,
  setSetting,
  type Style,
} from "@repo/store"

import {
  Button,
  Card,
  Empty,
  IconButton,
  TextArea,
  TextInput,
} from "../components/ui"
import { useQuery } from "../lib/hooks"

export function StylesView() {
  const styles = useQuery<Style[]>(() => listStyles())
  const [name, setName] = useState("")
  const [instruction, setInstruction] = useState("")
  const rows = styles.data ?? []

  async function add() {
    if (!name.trim()) return
    await saveStyle({ name: name.trim(), instruction: instruction.trim() })
    setName("")
    setInstruction("")
    styles.reload()
  }

  async function choose(style: Style) {
    await saveStyle({
      id: style.id,
      name: style.name,
      instruction: style.instruction,
      isDefault: true,
    })
    await setSetting("default_style", style.id)
    styles.reload()
  }

  return (
    <div className="flex flex-col gap-6">
      <Card eyebrow="Style" title="How transcripts should read">
        <p className="muted mb-4 text-xs leading-relaxed">
          A style is the instruction the pill would follow: concise, formal,
          bullet points. Selecting one makes it the default for new dictations.
        </p>
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void add()
          }}
        >
          <TextInput
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Name, e.g. Concise"
          />
          <TextArea
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="Keep it under two sentences. No filler, no preamble."
            rows={2}
          />
          <div>
            <Button type="submit">
              <Plus size={15} /> Add style
            </Button>
          </div>
        </form>
      </Card>

      {rows.length === 0 ? (
        <Empty
          icon={Sparkles}
          title="No styles yet"
          note="Start with the way you usually want text to sound."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((style) => (
            <div
              key={style.id}
              className={`surface rounded-2xl p-4 ${
                style.isDefault ? "border-[color:var(--accent)]/50" : ""
              }`}
            >
              <div className="mb-2 flex items-center gap-2">
                <span className="flex-1 text-sm font-semibold">
                  {style.name}
                </span>
                {style.isDefault === 1 && (
                  <span className="rounded-full bg-[var(--accent)]/15 px-2 py-0.5 text-[11px] text-[color:var(--accent)]">
                    default
                  </span>
                )}
                {style.isDefault !== 1 && (
                  <IconButton
                    icon={Check}
                    label="Make default"
                    onClick={() => void choose(style)}
                  />
                )}
                <IconButton
                  icon={Trash2}
                  label="Delete"
                  onClick={() =>
                    void deleteStyle(style.id).then(() => styles.reload())
                  }
                />
              </div>
              <p className="muted whitespace-pre-wrap text-xs leading-relaxed">
                {style.instruction || "No instruction yet."}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
