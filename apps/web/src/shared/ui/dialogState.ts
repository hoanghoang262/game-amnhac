import { useSyncExternalStore } from 'react'

let openCount = 0
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

/** Called by Dialog while it is open. Returns the cleanup. */
export function registerOpenDialog(): () => void {
  openCount += 1
  emit()
  return () => {
    openCount -= 1
    emit()
  }
}

/** True while any in-app dialog is open (the piano ignores the computer keyboard then). */
export function useDialogOpen(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => openCount > 0,
  )
}
