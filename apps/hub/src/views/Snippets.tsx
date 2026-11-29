import { useState } from "react"
import { Copy, Plus, Scissors, Trash2 } from "lucide-react"
import {
  deleteSnippet,
  listSnippets,
  saveSnippet,
  type Snippet,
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

export function SnippetsView() {
  const snippets = useQuery<Snippet[]>(() => listSnippets())
  const [name, setName] = useState("")
  const [shortcut, setShortcut] = useState("")
  const [body, setBody] = useState("")
  const rows = snippets.data ?? []

  async function add() {
    if (!name.trim() || !body.trim()) return
    await saveSnippet({
      name: name.trim(),
      shortcut: shortcut.trim(),
      body: body.trim(),
    })
    setName("")
    setShortcut("")
    setBody("")
    snippets.reload()
  }

  return (
    <div className="flex flex-col gap-6">
      <Card eyebrow="Snippets" title="Blocks you paste over and over">
        <p className="muted mb-4 text-xs leading-relaxed">
          Stored locally. The pill types a snippet when its shortcut is spoken,
          so an email signature is one phrase away.
        </p>
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault()
            void add()
          }}
        >
          <div className="flex flex-wrap gap-2">
            <TextInput
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Name, e.g. Work signature"
              className="min-w-48 flex-1"
            />
            <TextInput
              value={shortcut}
              onChange={(event) => setShortcut(event.target.value)}
              placeholder="Spoken as, e.g. my signature"
              className="min-w-48 flex-1"
            />
          </div>
          <TextArea
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="The text to insert"
            rows={3}
          />
          <div>
            <Button type="submit">
              <Plus size={15} /> Add snippet
            </Button>
          </div>
        </form>
      </Card>

      <Card
        title={`${rows.length} ${rows.length === 1 ? "snippet" : "snippets"}`}
      >
        {rows.length === 0 ? (
          <Empty
            icon={Scissors}
            title="No snippets yet"
            note="Signature, address, boilerplate reply - anything you type repeatedly."
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {rows.map((snippet) => (
              <li key={snippet.id} className="surface-2 rounded-xl p-4">
                <div className="mb-2 flex items-center gap-3">
                  <span className="flex-1 text-sm font-medium">
                    {snippet.name}
                  </span>
                  {snippet.shortcut && (
                    <kbd className="kbd kbd-xs">{snippet.shortcut}</kbd>
                  )}
                  <IconButton
                    icon={Copy}
                    label="Copy"
                    onClick={() =>
                      void navigator.clipboard.writeText(snippet.body)
                    }
                  />
                  <IconButton
                    icon={Trash2}
                    label="Delete"
                    onClick={() =>
                      void deleteSnippet(snippet.id).then(() =>
                        snippets.reload(),
                      )
                    }
                  />
                </div>
                <p className="muted whitespace-pre-wrap text-xs leading-relaxed">
                  {snippet.body}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
