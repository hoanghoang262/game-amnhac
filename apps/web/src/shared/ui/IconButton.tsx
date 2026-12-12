import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Tip } from './Tip'

interface IconButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  /** Accessible name and tooltip text. */
  label: string
  icon: ReactNode
  /** Toggle state (aria-pressed). */
  pressed?: boolean
  size?: 'md' | 'lg'
  tip?: boolean
  tipSide?: 'top' | 'bottom' | 'left'
  /** Tiny caption under the icon (at most 2 words). */
  caption?: string
}

/** Round icon chip with a tooltip. All secondary controls use this. */
export function IconButton({
  label,
  icon,
  pressed,
  size = 'md',
  tip = true,
  tipSide = 'top',
  caption,
  className = '',
  type = 'button',
  ...rest
}: IconButtonProps) {
  const btn = (
    <button
      type={type}
      aria-label={label}
      aria-pressed={pressed}
      data-size={size}
      className={`icon-btn ${caption ? 'has-caption' : ''} ${className}`}
      {...rest}
    >
      {icon}
      {caption && <span className="icon-caption">{caption}</span>}
    </button>
  )
  return tip ? (
    <Tip text={label} side={tipSide}>
      {btn}
    </Tip>
  ) : (
    btn
  )
}
