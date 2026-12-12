import type { ReactNode } from 'react'

interface PageHeaderProps {
  title: string
  subtitle?: string
  /** Breadcrumb trail above the title: [{label, href}] (last item is the current page). */
  crumbs?: { label: string; href?: string }[]
  /** Primary action first (one per screen), secondary after it. */
  actions?: ReactNode
}

/** Title row of a teacher screen: breadcrumb, title, one primary action. */
export function PageHeader({ title, subtitle, crumbs, actions }: PageHeaderProps) {
  return (
    <div className="sh-pageheader">
      <div className="sh-pageheader-text">
        {crumbs && (
          <nav aria-label="Vị trí" className="sh-crumbs">
            {crumbs.map((c, i) => (
              <span key={c.label}>
                {i > 0 && <span aria-hidden="true"> / </span>}
                {c.href ? (
                  <a href={c.href}>{c.label}</a>
                ) : (
                  <span aria-current="page">{c.label}</span>
                )}
              </span>
            ))}
          </nav>
        )}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="sh-pageheader-actions">{actions}</div>}
    </div>
  )
}
