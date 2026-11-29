import { BarChart3, Clock, Flame, Mic, Type } from "lucide-react"
import { dayOf, readInsights } from "@repo/store"

import { Card, Empty } from "../components/ui"
import { compact, dayLabel, duration } from "../lib/format"
import { useQuery } from "../lib/hooks"

export function InsightsView() {
  const insights = useQuery(() => readInsights())
  const stats = insights.data

  if (!stats || stats.totalDictations === 0) {
    return (
      <Empty
        icon={BarChart3}
        title="Try dictation to unlock insights"
        note="Words, pace and streak are computed from your stored dictations, never sent anywhere."
      />
    )
  }

  const peak = Math.max(1, ...stats.days.map((bucket) => bucket.words))
  const today = stats.days.find((bucket) => bucket.day === dayOf(Date.now()))

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Metric
          icon={Type}
          label="Total words"
          value={compact(stats.totalWords)}
        />
        <Metric
          icon={Mic}
          label="Dictations"
          value={String(stats.totalDictations)}
        />
        <Metric
          icon={Clock}
          label="Speaking time"
          value={duration(stats.totalSeconds)}
        />
        <Metric icon={Flame} label="Day streak" value={`${stats.streakDays}`} />
      </div>

      <Card eyebrow="Last 14 days" title="Words dictated per day">
        <div className="flex h-44 items-end gap-2">
          {stats.days.map((bucket) => (
            <div
              key={bucket.day}
              className="flex flex-1 flex-col items-center gap-2"
            >
              <div
                title={`${bucket.words} words in ${bucket.count} dictations`}
                className="w-full rounded-t-lg bg-[var(--accent)]/70"
                style={{
                  height: `${Math.max(4, (bucket.words / peak) * 100)}%`,
                }}
              />
              <span className="muted text-[10px]">{bucket.day.slice(8)}</span>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card eyebrow="Today" title="So far">
          <dl className="flex flex-col gap-3 text-sm">
            <Line label="Dictations" value={String(stats.todayCount)} />
            <Line label="Words" value={String(stats.todayWords)} />
            <Line
              label="Average pace"
              value={`${stats.wordsPerMinute} words per minute`}
            />
          </dl>
        </Card>

        <Card eyebrow="History" title="Most recent days">
          <table className="w-full text-sm">
            <thead>
              <tr className="muted text-left text-xs">
                <th className="pb-2 font-medium">Day</th>
                <th className="pb-2 font-medium">Dictations</th>
                <th className="pb-2 text-right font-medium">Words</th>
              </tr>
            </thead>
            <tbody>
              {stats.days.map((bucket) => (
                <tr key={bucket.day} className="border-t border-[var(--line)]">
                  <td className="py-2">
                    {dayLabel(new Date(`${bucket.day}T12:00`).getTime())}
                  </td>
                  <td className="py-2 muted">{bucket.count}</td>
                  <td className="py-2 text-right font-medium">
                    {bucket.words}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {today && (
            <p className="muted mt-3 text-xs">
              Today is your busiest so far at {today.words} words.
            </p>
          )}
        </Card>
      </div>
    </div>
  )
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Type
  label: string
  value: string
}) {
  return (
    <div className="surface rounded-2xl p-5">
      <div className="muted mb-3 flex items-center gap-2 text-xs">
        <Icon size={14} />
        {label}
      </div>
      <div className="text-2xl font-semibold">{value}</div>
    </div>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between">
      <dt className="muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  )
}
