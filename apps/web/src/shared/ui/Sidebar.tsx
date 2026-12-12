import type { ReactNode } from 'react'
import { Icon, type IconName } from './icon'

export interface NavItem {
  id: string
  label: string
  icon: IconName
  href: string
  /** Note colour accent (CSS colour) shown on the active item. */
  accent: string
  badge?: number
}

interface SidebarProps {
  brand: ReactNode
  items: NavItem[]
  activeId: string
  /** Bottom block: account, sign out. */
  footer?: ReactNode
  label?: string
}

/** Teacher navigation: brand, one link per area (note-colour accent), account block at the bottom. */
export function Sidebar({
  brand,
  items,
  activeId,
  footer,
  label = 'Điều hướng chính',
}: SidebarProps) {
  return (
    <nav className="sh-sidebar" aria-label={label}>
      <div className="sh-sidebar-brand">{brand}</div>
      <ul className="sh-nav">
        {items.map((it) => (
          <li key={it.id}>
            <a
              href={it.href}
              className="sh-nav-item"
              style={{ '--accent': it.accent } as React.CSSProperties}
              aria-current={it.id === activeId ? 'page' : undefined}
            >
              <Icon name={it.icon} size={22} />
              <span>{it.label}</span>
              {it.badge ? (
                <span className="sh-nav-badge" title={`${it.badge} bài chờ chấm`}>
                  {it.badge}
                  <span className="sr-only"> bài chờ chấm</span>
                </span>
              ) : null}
            </a>
          </li>
        ))}
      </ul>
      {footer && <div className="sh-sidebar-foot">{footer}</div>}
    </nav>
  )
}
