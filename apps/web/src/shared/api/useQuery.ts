import { type DependencyList, useCallback, useEffect, useRef, useState } from 'react'
import type { ViewState } from '@/shared/ui'
import { isNetworkError } from './errors'

export interface Query<T> {
  /** For `StateGate`: loading, error, offline (kept data + banner) or ready. `empty` is the caller's call. */
  state: ViewState
  data: T | null
  error: unknown
  reload: () => void
  /** Replace the data after a local change without a round trip. */
  setData: (d: T) => void
}

/**
 * Load something once per `deps` change. A failed reload keeps the old data and reports `offline`
 * when the network is gone, `error` otherwise (no data to show).
 */
export function useQuery<T>(load: () => Promise<T>, deps: DependencyList): Query<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [state, setState] = useState<ViewState>('loading')
  const [tick, setTick] = useState(0)
  const seen = useRef(false)
  const loadRef = useRef(load)
  loadRef.current = load
  // biome-ignore lint/correctness/useExhaustiveDependencies: `deps` is the caller's list, `tick` re-runs
  useEffect(() => {
    let live = true
    if (!seen.current) setState('loading')
    loadRef
      .current()
      .then((d) => {
        if (!live) return
        seen.current = true
        setData(d)
        setError(null)
        setState('ready')
      })
      .catch((e: unknown) => {
        if (!live) return
        setError(e)
        setState(seen.current && isNetworkError(e) ? 'offline' : 'error')
      })
    return () => {
      live = false
    }
  }, [...deps, tick])
  const reload = useCallback(() => setTick((t) => t + 1), [])
  const set = useCallback((d: T) => {
    seen.current = true
    setData(d)
    setState('ready')
  }, [])
  return { state, data, error, reload, setData: set }
}
