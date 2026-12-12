import { useToast } from '@/shared/lib/toast'

/** Gentle message bubble (replaces alert). Announced to screen readers. */
export function Toaster() {
  const t = useToast()
  return (
    <div className="toaster" role="status" aria-live="polite">
      {t && (
        <div key={t.id} className="toast">
          {t.message}
        </div>
      )}
    </div>
  )
}
