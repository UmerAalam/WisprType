import { useState } from "react"
import { getSetting, isDesktop, setSetting } from "@repo/store"

import { Button, Card } from "../components/ui"
import { useQuery } from "../lib/hooks"

export function SettingsView() {
  const stored = useQuery(
    async () => (await getSetting("save_recordings")) !== "0",
  )
  const [saving, setSaving] = useState<boolean | null>(null)
  const enabled = saving ?? stored.data ?? true

  async function toggle(next: boolean) {
    setSaving(next)
    await setSetting("save_recordings", next ? "1" : "0")
  }

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <Card eyebrow="Dictations" title="Keep the audio">
        <p className="muted mb-4 text-xs leading-relaxed">
          Every transcript is stored with its recording, which is what makes
          playback and a later re-transcription possible. Audio is the bulk of
          the storage, so this is the switch that decides how much of it to
          keep.
        </p>
        <div className="flex items-center gap-3">
          <Button
            variant={enabled ? "solid" : "soft"}
            onClick={() => void toggle(true)}
          >
            Keep recordings
          </Button>
          <Button
            variant={enabled ? "soft" : "solid"}
            onClick={() => void toggle(false)}
          >
            Text only
          </Button>
        </div>
      </Card>

      <Card eyebrow="Storage" title="Where this lives">
        <dl className="flex flex-col gap-3 text-sm">
          <div className="flex items-center justify-between">
            <dt className="muted">Database</dt>
            <dd className="font-medium">SQLite · wispr.db</dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="muted">Location</dt>
            <dd className="font-medium">
              {isDesktop()
                ? "This app's data directory"
                : "packages/store/.dev-db (development server)"}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="muted">Sync</dt>
            <dd className="font-medium">None - nothing leaves this machine</dd>
          </div>
        </dl>
      </Card>

      <Card eyebrow="Shortcuts" title="Everywhere, even when the hub is closed">
        <ul className="flex flex-col gap-3 text-sm">
          <Shortcut
            keys="Alt + W"
            note="Dictate. Works while any app has focus."
          />
          <Shortcut
            keys="Right Ctrl"
            note="Hold to talk, release to type and finish."
          />
          <Shortcut keys="Alt + H" note="Open this window." />
        </ul>
      </Card>
    </div>
  )
}

function Shortcut({ keys, note }: { keys: string; note: string }) {
  return (
    <li className="flex items-center gap-3">
      <kbd className="kbd kbd-xs shrink-0">{keys}</kbd>
      <span className="muted text-xs">{note}</span>
    </li>
  )
}
