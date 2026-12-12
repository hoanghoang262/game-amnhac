import { useSyncExternalStore } from 'react'
import type { ViewState } from '@/shared/ui'

/** Prototype-only switch that forces list screens into loading / empty / error / offline (shown in the prototype chip). */
let current: ViewState = 'ready'
const subs = new Set<() => void>()
export function setProtoState(s: ViewState): void {
  current = s
  for (const f of subs) f()
}
export function useProtoState(): ViewState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => current,
  )
}
