import { useCallback, useEffect, useRef, useState } from "react"

/**
 * Reads are cheap and this data only changes through the hub or the pill, so a
 * view refreshes on mount, on demand, and when the window regains focus, rather
 * than through a cache that can go stale between the two windows.
 */
export function useQuery<T>(load: () => Promise<T>): {
  data: T | null
  error: string
  loading: boolean
  reload: () => void
} {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(true)
  const alive = useRef(true)
  const latest = useRef(load)
  latest.current = load

  const refresh = useCallback(() => {
    void latest
      .current()
      .then((next) => {
        if (!alive.current) return
        setData(next)
        setError("")
      })
      .catch((cause: unknown) => {
        if (alive.current) {
          setError(cause instanceof Error ? cause.message : String(cause))
        }
      })
      .finally(() => {
        if (alive.current) setLoading(false)
      })
  }, [])

  useEffect(() => {
    alive.current = true
    refresh()
    const onFocus = () => refresh()
    window.addEventListener("focus", onFocus)
    return () => {
      alive.current = false
      window.removeEventListener("focus", onFocus)
    }
  }, [refresh])

  return { data, error, loading, reload: refresh }
}

/** Writes debounce so typing in an editor does not hit SQLite per keystroke. */
export function useDebounced(
  effect: () => void,
  delay: number,
  keys: unknown[],
) {
  const handler = useRef(effect)
  handler.current = effect
  const skipped = useRef(true)

  useEffect(() => {
    if (skipped.current) {
      skipped.current = false
      return
    }
    const timer = window.setTimeout(() => handler.current(), delay)
    return () => window.clearTimeout(timer)
  }, [...keys, delay])
}
