import { useSyncExternalStore } from 'react'

/** A picture confirm (replaces window.confirm). `askConfirm` resolves true when the child agrees. */
export interface ConfirmRequest {
  icon?: string
  title: string
  confirmLabel: string
  danger?: boolean
}

let current: (ConfirmRequest & { resolve: (ok: boolean) => void }) | null = null
const listeners = new Set<() => void>()

function emit() {
  for (const l of listeners) l()
}

export function askConfirm(req: ConfirmRequest): Promise<boolean> {
  return new Promise((resolve) => {
    current?.resolve(false)
    current = {
      ...req,
      resolve: (ok) => {
        current = null
        emit()
        resolve(ok)
      },
    }
    emit()
  })
}

export const useConfirm = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
