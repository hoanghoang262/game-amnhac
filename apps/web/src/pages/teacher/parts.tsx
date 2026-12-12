import { useEffect, useState } from 'react'
import { Icon } from '@/shared/ui'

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

const GRADE_COLOR: Record<number, string> = {
  1: 'var(--note-re)',
  2: 'var(--note-son)',
  3: 'var(--note-si)',
}
export const gradeColor = (grade: number): string => GRADE_COLOR[grade] ?? 'var(--note-do)'

/** Where students land when they scan the QR card of a class. */
export const joinUrl = (code: string): string =>
  `${window.location.origin}/?ma=${encodeURIComponent(code)}`
