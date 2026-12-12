import { type ReactNode, useEffect, useRef, useState } from 'react'

interface TipProps {
  text: string
  children: ReactNode
  /** Where the bubble sits relative to the control. */
  side?: 'top' | 'bottom' | 'left'
  className?: string
}

/**
 * Tooltip for icon controls: hover (mouse), keyboard focus, or a long-press on touch.
 * Explanations live here instead of on the main screen.
 */
export function Tip({ text, children, side = 'top', className = '' }: TipProps) {
  const [show, setShow] = useState(false)
  const press = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const hide = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(
    () => () => {
      clearTimeout(press.current)
      clearTimeout(hide.current)
    },
    [],
  )
  return (
    <span
      className={`tip-wrap ${className}`}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setShow(true)}
      onPointerLeave={() => {
        clearTimeout(press.current)
        setShow(false)
      }}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') {
          setShow(false)
          return
        }
        clearTimeout(press.current)
        press.current = setTimeout(() => {
          setShow(true)
          clearTimeout(hide.current)
          hide.current = setTimeout(() => setShow(false), 1800)
        }, 450)
      }}
      onPointerUp={() => clearTimeout(press.current)}
      onPointerCancel={() => clearTimeout(press.current)}
    >
      {children}
      {show && (
        <span role="tooltip" className="tip" data-side={side}>
          {text}
        </span>
      )}
    </span>
  )
}
