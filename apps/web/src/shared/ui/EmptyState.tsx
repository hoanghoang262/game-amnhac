import type { ReactNode } from 'react'
import { Icon, type IconName } from './icon'

/** Friendly empty list: one picture, one sentence, one action. */
export function EmptyState({
  icon,
  title,
  hint,
  action,
}: {
  icon: IconName
  title: string
  hint?: string
  action?: ReactNode
}) {
  return (
    <div className="sh-empty">
      <span className="sh-empty-icon">
        <Icon name={icon} size={32} />
      </span>
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  )
}
