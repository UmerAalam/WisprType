import { useState } from "react"
import { Plus, Repeat, Trash2 } from "lucide-react"
import {
  deleteTransform,
  listTransforms,
  saveTransform,
  type Transform,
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

export function TransformsView() {
  const transforms = useQuery<Transform[]>(() => listTransforms())
  const [name, setName] = useState("")
  const [instruction, setInstruction] = useState("")
  const rows = transforms.data ?? []

  async function add() {
    if (!name.trim() || !instruction.trim()) return
    await saveTransform({ name: name.trim(), instruction: instruction.trim() })
    setName("")
    setInstruction("")
    transforms.reload()
  }

  return (
    <div className="flex flex-col gap-6">
      <Card eyebrow="Transforms" title="Instructions you say instead of typing">
        <p className="muted mb-4 text-xs leading-relaxed">
          A transform is a named rewrite - turn this into an email, make it a
          checklist. They are stored here until the pill can act on them.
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
            placeholder="Name, e.g. Make it an email"
          />
          <TextArea
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
            placeholder="Rewrite the dictation as a short email with a subject line."
            rows={2}
          />
          <div>
            <Button type="submit">
              <Plus size={15} /> Add transform
            </Button>
          </div>
        </form>
      </Card>

      <Card
        title={`${rows.length} ${rows.length === 1 ? "transform" : "transforms"}`}
      >
        {rows.length === 0 ? (
          <Empty
            icon={Repeat}
            title="No transforms yet"
            note="Describe a rewrite once, then ask for it by name."
          />
        ) : (
          <ul className="flex flex-col">
            {rows.map((transform) => (
              <li
                key={transform.id}
                className="flex items-start gap-3 border-b border-[var(--line)] py-3 last:border-0"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{transform.name}</div>
                  <p className="muted mt-1 text-xs leading-relaxed">
                    {transform.instruction}
                  </p>
                </div>
                <IconButton
                  icon={Trash2}
                  label="Delete"
                  onClick={() =>
                    void deleteTransform(transform.id).then(() =>
                      transforms.reload(),
                    )
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
