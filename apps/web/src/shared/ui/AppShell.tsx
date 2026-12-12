import type { ReactNode } from 'react'

export type Density = 'student' | 'teacher' | 'tv'

interface AppShellProps {
  /** Density preset: sets the `--sh-*` size tokens for everything inside (see shells.css). */
  density: Density
  /** Left navigation (teacher). */
  nav?: ReactNode
  /** Thin bar across the top of the content (student/TV chrome). */
  topbar?: ReactNode
  /** Right-hand panel, always visible (e.g. live control side panel). */
  aside?: ReactNode
  /** Bottom tray (e.g. toolbar). */
  tray?: ReactNode
  /** Decorative layer behind everything (watercolour scenery in the student shell). */
  scenery?: ReactNode
  /** Page backdrop class: `paper` (cream) or `scene` (watercolour, student only). */
  backdrop?: 'paper' | 'scene' | 'dark'
  children: ReactNode
  className?: string
}

/**
 * Fixed regions of a shell: nav | (topbar / content + aside / tray). The content region scrolls,
 * the other regions never do. Every shell screen sits inside one AppShell.
 */
export function AppShell({
  density,
  nav,
  topbar,
  aside,
  tray,
  backdrop = 'paper',
  scenery,
  children,
  className = '',
}: AppShellProps) {
  return (
    <div className={`sh-app ${className}`} data-density={density} data-backdrop={backdrop}>
      {scenery}
      {nav}
      <div className="sh-col">
        {topbar && <header className="sh-topbar">{topbar}</header>}
        <div className="sh-body">
          <main className="sh-content" id="sh-main">
            {children}
          </main>
          {aside && <aside className="sh-aside">{aside}</aside>}
        </div>
        {tray && <footer className="sh-tray">{tray}</footer>}
      </div>
    </div>
  )
}
