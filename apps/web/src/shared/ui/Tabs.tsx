import { useId, useRef } from 'react'

interface TabsProps {
  tabs: { id: string; label: string; count?: number }[]
  value: string
  onChange: (id: string) => void
  label: string
}

/** Underline tabs (WAI-ARIA tabs pattern): one tab stop, arrows/Home/End move focus and selection. Panels are the caller's. */
export function Tabs({ tabs, value, onChange, label }: TabsProps) {
  const base = useId()
  const refs = useRef<Record<string, HTMLButtonElement | null>>({})
  const move = (to: number) => {
    const next = tabs[(to + tabs.length) % tabs.length]
    if (!next) return
    onChange(next.id)
    refs.current[next.id]?.focus()
  }
  return (
    <div className="sh-tabs" role="tablist" aria-label={label}>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={(el) => {
            refs.current[t.id] = el
          }}
          type="button"
          role="tab"
          id={`${base}-${t.id}`}
          aria-selected={t.id === value}
          tabIndex={t.id === value ? 0 : -1}
          onClick={() => onChange(t.id)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') move(i + 1)
            else if (e.key === 'ArrowLeft') move(i - 1)
            else if (e.key === 'Home') move(0)
            else if (e.key === 'End') move(tabs.length - 1)
            else return
            e.preventDefault()
          }}
        >
          {t.label}
          {t.count !== undefined && <span className="sh-tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  )
}
