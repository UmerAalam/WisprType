import { useMemo, useRef, useState } from "react"
import {
  BarChart3,
  Check,
  Copy,
  FileText,
  Mic,
  NotebookPen,
  Pause,
  Play,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react"
import {
  audioUrl,
  dayOf,
  deleteAudio,
  deleteDictation,
  listDictations,
  readInsights,
  saveNote,
  type Dictation,
} from "@repo/store"

import { Button, Card, Chip, Empty, IconButton } from "../components/ui"
import { showPill } from "../lib/desktop"
import { clockTime, compact, dayLabel, duration } from "../lib/format"
import { useQuery } from "../lib/hooks"

export function HomeView({
  go,
}: {
  go: (section: "notetaker" | "insights") => void
}) {
  const [query, setQuery] = useState("")
  const [expanded, setExpanded] = useState<string | null>(null)
  const [playing, setPlaying] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)
  const audio = useRef<HTMLAudioElement | null>(null)
  const urls = useRef(new Map<string, string>())

  const dictations = useQuery<Dictation[]>(() => listDictations())
  const insights = useQuery(() => readInsights())

  const visible = useMemo(() => {
    const rows = dictations.data ?? []
    const needle = query.trim().toLowerCase()
    return needle
      ? rows.filter((row) => row.text.toLowerCase().includes(needle))
      : rows
  }, [dictations.data, query])

  const today = dayOf(Date.now())
  const groups = [
    {
      label: "Today's dictations",
      items: visible.filter((row) => row.day === today),
    },
    { label: "Earlier", items: visible.filter((row) => row.day !== today) },
  ].filter((group) => group.items.length > 0)

  async function togglePlayback(row: Dictation) {
    if (!row.audioFile) return
    if (playing === row.id) {
      audio.current?.pause()
      setPlaying(null)
      return
    }

    let url = urls.current.get(row.audioFile)
    if (!url) {
      url = (await audioUrl(row.audioFile)) ?? undefined
      if (!url) return
      urls.current.set(row.audioFile, url)
    }

    const player = audio.current ?? new Audio()
    audio.current = player
    player.src = url
    player.onended = () => setPlaying(null)
    await player.play()
    setPlaying(row.id)
  }

  async function copy(row: Dictation) {
    await navigator.clipboard.writeText(row.text).catch(() => {})
    setCopied(row.id)
    window.setTimeout(() => setCopied(null), 1400)
  }

  async function toNote(row: Dictation) {
    await saveNote({
      title: `${dayLabel(row.createdAt)} · ${clockTime(row.createdAt)}`,
      body: row.text,
      kind: "note",
    })
    go("notetaker")
  }

  async function remove(row: Dictation) {
    if (confirming !== row.id) {
      setConfirming(row.id)
      return
    }
    await deleteDictation(row.id)
    if (row.audioFile) await deleteAudio(row.audioFile)
    urls.current.clear()
    setConfirming(null)
    dictations.reload()
    insights.reload()
  }

  const stats = insights.data
  const empty = stats?.totalDictations === 0

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_310px]">
      <div className="min-w-0">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold">Welcome!</h2>
            <p className="muted mt-1 text-xs">
              Today&apos;s dictations · powered by Voz, on device
            </p>
          </div>
          <label className="surface flex items-center gap-2 rounded-full px-3 py-1.5">
            <Search size={15} className="muted" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search dictations"
              className="w-52 bg-transparent text-sm outline-none placeholder:text-[color:var(--muted)]"
            />
          </label>
        </div>

        {dictations.error && (
          <p className="mb-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-400">
            {dictations.error}
          </p>
        )}

        {groups.length === 0 && (
          <Empty
            icon={Mic}
            title={query ? "Nothing matches that search" : "No dictations yet"}
            note={
              query
                ? "Try a shorter phrase."
                : "Dictate with Alt + W and every transcript lands here with its recording."
            }
          />
        )}

        {groups.map((group) => (
          <section key={group.label} className="mb-7">
            <div className="eyebrow mb-3">{group.label}</div>
            <div className="flex flex-col gap-3">
              {group.items.map((row) => (
                <article key={row.id} className="surface rounded-2xl p-4">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="muted mb-1.5 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-medium">
                          {clockTime(row.createdAt)}
                        </span>
                        <span>·</span>
                        <span>{duration(row.durationSeconds)}</span>
                        <span>·</span>
                        <span>{row.wordCount} words</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpanded(expanded === row.id ? null : row.id)
                        }
                        className={`block w-full text-left text-sm leading-relaxed ${
                          expanded === row.id ? "" : "line-clamp-2"
                        }`}
                      >
                        {row.text}
                      </button>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Chip>{row.mode}</Chip>
                        {row.audioFile && <Chip>audio kept</Chip>}
                        {(row.speakerCount ?? 1) > 1 && (
                          <Chip>{row.speakerCount} speakers</Chip>
                        )}
                        {(row.fillers ?? 0) > 0 && (
                          <Chip>{row.fillers} fillers removed</Chip>
                        )}
                        {row.realtimeFactor != null && (
                          <Chip>{row.realtimeFactor.toFixed(2)}× realtime</Chip>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {row.audioFile && (
                        <IconButton
                          icon={playing === row.id ? Pause : Play}
                          label={
                            playing === row.id ? "Pause" : "Play recording"
                          }
                          active={playing === row.id}
                          onClick={() => void togglePlayback(row)}
                        />
                      )}
                      <IconButton
                        icon={copied === row.id ? Check : Copy}
                        label="Copy text"
                        onClick={() => void copy(row)}
                      />
                      <IconButton
                        icon={FileText}
                        label="Save as note"
                        onClick={() => void toNote(row)}
                      />
                      <IconButton
                        icon={Trash2}
                        label={
                          confirming === row.id
                            ? "Tap again to delete"
                            : "Delete"
                        }
                        tone={confirming === row.id ? "danger" : "ghost"}
                        onClick={() => void remove(row)}
                      />
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>

      <div className="flex flex-col gap-5">
        <Card
          eyebrow="Your insights"
          title={empty ? "Try dictation to unlock" : "This month"}
        >
          <div className="flex flex-col gap-3">
            <Stat label="Total words" value={compact(stats?.totalWords ?? 0)} />
            <Stat
              label="Words per minute"
              value={String(stats?.wordsPerMinute ?? 0)}
            />
            <Stat label="Day streak" value={`${stats?.streakDays ?? 0} days`} />
          </div>
          <button
            type="button"
            onClick={() => go("insights")}
            className="muted mt-4 flex items-center gap-1 text-xs hover:text-[color:var(--ink)]"
          >
            <BarChart3 size={14} /> Open insights
          </button>
        </Card>

        <Card eyebrow="Notetaker" title="Never miss a detail">
          <p className="muted text-xs leading-relaxed">
            Every dictation can become a note, and notes stay on this machine.
          </p>
          <div className="mt-4 flex gap-2">
            <Button onClick={() => go("notetaker")}>
              <NotebookPen size={15} /> Open Notetaker
            </Button>
            <Button variant="ghost" onClick={() => go("insights")}>
              <Sparkles size={15} /> Insights
            </Button>
          </div>
        </Card>
      </div>

      <div className="pointer-events-none fixed inset-x-0 bottom-6 flex justify-center">
        <div className="surface pointer-events-auto flex items-center gap-3 rounded-full py-2 pl-4 pr-2 shadow-lg">
          <span className="text-xs">
            <span className="muted">Next step · </span>
            hold Right Ctrl, or press Alt + W, then speak
          </span>
          <IconButton
            icon={Mic}
            label="Show the dictation bar"
            onClick={() => void showPill()}
            tone="solid"
          />
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="surface-2 flex items-center justify-between rounded-xl px-3 py-2.5">
      <span className="muted text-xs">{label}</span>
      <span className="text-sm font-semibold">{value}</span>
    </div>
  )
}
