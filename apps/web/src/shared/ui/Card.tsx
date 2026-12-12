import type { HTMLAttributes } from 'react'

/** Cream card on a page. */
export function Card({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`paper-card ${className}`} {...rest} />
}

/** Larger sheet of paper (sections, panels). */
export function Sheet({ className = '', ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`paper-sheet ${className}`} {...rest} />
}
