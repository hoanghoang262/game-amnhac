import { type ReactNode, useEffect, useRef } from 'react'

interface PopoverProps {
  open: boolean
  onClose: () => void
  /** The button that toggles it (kept clickable while open). */
  trigger: ReactNode
  children: ReactNode
  label: string
  align?: 'start' | 'end'
  side?: 'top' | 'bottom'
}

/** Small floating panel anchored to its trigger; closes on outside press or Escape. */
export function Popover({
  open,
  onClose,
  trigger,
  children,
  label,
  align = 'end',
  side = 'bottom',
}: PopoverProps) {
  const root = useRef<HTMLSpanElement>(null)
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    if (!open) return
    const down = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) close.current()
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current()
    }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('keydown', key)
    }
  }, [open])
  return (
    <span ref={root} className="popover-root">
      {trigger}
      {open && (
        <div
          role="dialog"
          aria-label={label}
          className="popover"
          data-align={align}
          data-side={side}
        >
          {children}
        </div>
      )}
    </span>
  )
}
