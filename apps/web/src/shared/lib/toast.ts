import { useSyncExternalStore } from 'react'

export interface ToastState {
  message: string
  id: number
}

let toast: ToastState | null = null
let counter = 0
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

/** Show a short, friendly message at the bottom of the notebook. */
export function showToast(message: string, ms = 2600): void {
  counter += 1
  toast = { message, id: counter }
  clearTimeout(timer)
  timer = setTimeout(() => {
    toast = null
    emit()
  }, ms)
  emit()
}

export function useToast(): ToastState | null {
  return useSyncExternalStore(subscribe, () => toast)
}
