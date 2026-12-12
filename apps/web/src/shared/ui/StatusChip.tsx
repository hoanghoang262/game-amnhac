import type { ReactNode } from 'react'
import { Icon, type IconName } from './icon'

export type ChipTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'draft'

/** Small status label: icon + word, colour never carries the meaning alone. */
export function StatusChip({
  tone = 'neutral',
  icon,
  children,
}: {
  tone?: ChipTone
  icon?: IconName
  children: ReactNode
}) {
  return (
    <span className="sh-chip" data-tone={tone}>
      {icon && <Icon name={icon} size={16} />}
      {children}
    </span>
  )
}
