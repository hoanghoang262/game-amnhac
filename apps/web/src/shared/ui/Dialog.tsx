import { type ReactNode, useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Button } from './Button'
import { registerOpenDialog } from './dialogState'

interface DialogProps {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  /** Footer buttons; defaults to a single "Đóng" button. */
  actions?: ReactNode
  /** Wider panel for long content. */
  wide?: boolean
}

const FOCUSABLE =
  'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * In-app modal dialog (never the browser's alert/confirm). Closes on Escape or backdrop click,
 * keeps focus inside while open and restores it afterwards.
 */
export function Dialog({ open, title, onClose, children, actions, wide }: DialogProps) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const unregister = registerOpenDialog()
    const before = document.activeElement as HTMLElement | null
    // Focus the field marked data-autofocus, else the panel itself (so long content starts at the top).
    const first = panel.current?.querySelector<HTMLElement>('[data-autofocus]')
    ;(first ?? panel.current)?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onCloseRef.current()
      } else if (e.key === 'Tab' && panel.current) {
        const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)]
        const first = items[0]
        const last = items[items.length - 1]
        if (!first || !last) return
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('keydown', onKey, true)
      unregister()
      before?.focus?.()
    }
  }, [open])

  if (!open) return null
  const content = (
    <div
      className="dialog-backdrop"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="dialog-panel"
        tabIndex={-1}
        style={wide ? { width: 'min(820px, 100%)' } : undefined}
      >
        <h2
          id={titleId}
          className="dialog-title m-0 mb-3 text-[1.5rem] font-bold text-(--topic-ink)"
        >
          {title}
        </h2>
        <div className="dialog-body text-[1rem] leading-relaxed text-(--ink-secondary)">
          {children}
        </div>
        <div className="dialog-foot mt-4 flex flex-wrap justify-end gap-3">
          {actions ?? <Button onClick={onClose}>Đóng</Button>}
        </div>
      </div>
    </div>
  )
  if (typeof document === 'undefined') return content
  const portalHost = document.querySelector('.classroom-app') ?? document.body
  return createPortal(content, portalHost)
}

interface ConfirmDialogProps {
  open: boolean
  title: string
  /** Big picture shown above the title (an emoji). */
  icon?: string
  message?: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

/** Confirmation with a picture, in the app's own look (replaces window.confirm). */
export function ConfirmDialog({
  open,
  title,
  icon,
  message,
  confirmLabel = 'Đồng ý',
  cancelLabel = 'Thôi',
  danger = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onCancel}
      actions={
        <>
          <Button variant="neutral" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {icon && (
        <div className="confirm-icon" aria-hidden="true">
          {icon}
        </div>
      )}
      {message}
    </Dialog>
  )
}
