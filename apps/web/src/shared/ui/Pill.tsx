import type { ButtonHTMLAttributes } from 'react'

interface PillProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Makes it a toggle: `aria-pressed` and the selected look. */
  pressed?: boolean
}

/** Single tonal pill; use as a toggle with `pressed`. */
export function Pill({ pressed, className = '', type = 'button', ...rest }: PillProps) {
  return (
    <button type={type} aria-pressed={pressed} className={`tonal-pill ${className}`} {...rest} />
  )
}
