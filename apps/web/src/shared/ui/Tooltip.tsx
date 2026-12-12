import { cloneElement, type ReactElement, useEffect, useId, useRef, useState } from 'react'

interface TooltipProps {
  text: string
  /** The focusable control the tip describes; it receives `aria-describedby`. */
  children: ReactElement<Record<string, unknown>>
  side?: 'top' | 'bottom' | 'right'
}

/** Tooltip: hover, keyboard focus, or a long press on touch; Escape hides it. */
export function Tooltip({ text, children, side = 'bottom' }: TooltipProps) {
  const id = useId()
  const [show, setShow] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const child = cloneElement(children, { 'aria-describedby': id })
  return (
    <span
      className="sh-tooltip"
      data-side={side}
      data-show={show}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setShow(true)}
      onPointerLeave={() => {
        clearTimeout(timer.current)
        setShow(false)
      }}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
      onKeyDown={(e) => e.key === 'Escape' && setShow(false)}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse') return
        clearTimeout(timer.current)
        timer.current = setTimeout(() => {
          setShow(true)
          timer.current = setTimeout(() => setShow(false), 2200)
        }, 450)
      }}
      onPointerUp={() => clearTimeout(timer.current)}
      onPointerCancel={() => clearTimeout(timer.current)}
    >
      {child}
      <span role="tooltip" id={id} className="sh-tooltip-bubble">
        {text}
      </span>
    </span>
  )
}
