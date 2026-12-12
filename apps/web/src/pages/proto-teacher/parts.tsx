import { useEffect, useState } from 'react'
import { Icon } from '@/shared/ui'

const GRADE_COLOR: Record<string, string> = {
  '1': 'var(--note-re)',
  '2': 'var(--note-son)',
  '3': 'var(--note-si)',
}

export function ClassTag({ id }: { id: string }) {
  return (
    <span
      className="t-classtag"
      style={{ '--tag': GRADE_COLOR[id.charAt(0)] } as React.CSSProperties}
    >
      {id}
    </span>
  )
}

export function Progress({ done, total }: { done: number; total: number }) {
  const pct = total ? Math.round((done / total) * 100) : 0
  return (
    <div className="t-row" style={{ gap: 8 }}>
      <div
        className="t-progress"
        data-low={pct < 50}
        style={{ flex: 1 }}
        role="img"
        aria-label={`${done} trên ${total}`}
      >
        <i style={{ width: `${pct}%` }} />
      </div>
      <span className="t-small t-muted" style={{ minWidth: 40 }}>
        {done}/{total}
      </span>
    </div>
  )
}

/** Short confirmation at the bottom of the screen. */
export function useToast(): [React.ReactNode, (msg: string) => void] {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    if (!msg) return
    const t = setTimeout(() => setMsg(null), 2600)
    return () => clearTimeout(t)
  }, [msg])
  const node = msg ? (
    <div className="t-toast" role="status">
      <Icon name="xong" size={18} tone="on-dark" />
      {msg}
    </div>
  ) : null
  return [node, setMsg]
}
