import { summarizeBars } from '@vonhac/core'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useEditor } from '@/entities/score'
import { setRange, subscribePlayhead, usePlayback } from '@/features/playback'
import './overview-strip.css'

/**
 * Every bar as a small block (how full it is, which rows have hits). The page on screen is framed;
 * a tap jumps there; dragging across blocks picks bars to play (and loop). The bar playing glows.
 */
export function OverviewStrip({
  page,
  pageOfBar,
  onPage,
}: {
  page: number
  pageOfBar: readonly number[]
  onPage: (p: number) => void
}) {
  const score = useEditor((s) => s.score)
  const range = usePlayback((p) => p.range)
  const bars = useMemo(() => summarizeBars(score), [score])
  const ref = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ a: number; b: number } | null>(null)

  useEffect(() => {
    return subscribePlayhead((ev) => {
      const root = ref.current
      if (!root) return
      if (ev.kind === 'bar' || ev.kind === 'start' || ev.kind === 'stop') {
        for (const el of root.querySelectorAll('[data-now]')) el.removeAttribute('data-now')
        if (ev.kind === 'bar')
          root.querySelector(`[data-bar="${ev.bar}"]`)?.setAttribute('data-now', 'true')
      }
    })
  }, [])

  const barAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-bar]')
    return el && ref.current?.contains(el) ? Number(el.dataset.bar) : null
  }

  const shownRange = drag ? { from: Math.min(drag.a, drag.b), to: Math.max(drag.a, drag.b) } : range
  // group blocks by page so the page on screen can be framed
  const groups: number[][] = []
  bars.forEach((b) => {
    const p = pageOfBar[b.bar] ?? 0
    if (!groups[p]) groups[p] = []
    groups[p].push(b.bar)
  })

  return (
    <div
      ref={ref}
      className="overview"
      role="group"
      aria-label="Các ô nhịp"
      onPointerDown={(e) => {
        const b = barAt(e.clientX, e.clientY)
        if (b === null) return
        ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
        setDrag({ a: b, b })
      }}
      onPointerMove={(e) => {
        if (!drag) return
        const b = barAt(e.clientX, e.clientY)
        if (b !== null && b !== drag.b) setDrag({ ...drag, b })
      }}
      onPointerUp={() => {
        if (!drag) return
        if (drag.a === drag.b) {
          onPage(pageOfBar[drag.a] ?? 0)
          if (range) setRange(null)
        } else {
          setRange({ from: Math.min(drag.a, drag.b), to: Math.max(drag.a, drag.b) })
        }
        setDrag(null)
      }}
      onPointerCancel={() => setDrag(null)}
    >
      {groups.map((g, p) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: pages are positions
          key={p}
          className="ov-page"
          data-current={p === page ? 'true' : 'false'}
          role="button"
          tabIndex={0}
          aria-label={`Trang ${p + 1}`}
          aria-current={p === page ? 'page' : undefined}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            onPage(p)
          }}
        >
          {g.map((bi) => {
            const b = bars[bi]
            if (!b) return null
            const inRange = shownRange && bi >= shownRange.from && bi <= shownRange.to
            return (
              <div
                key={bi}
                className="ov-bar"
                data-bar={bi}
                data-pickup={b.isPickup ? 'true' : undefined}
                data-range={inRange ? 'true' : undefined}
                title={`Ô nhịp ${b.isPickup ? 'lấy đà' : bi + (score.pickupTicks > 0 ? 0 : 1)}`}
              >
                <span className="ov-fill" style={{ transform: `scaleX(${b.fill})` }} />
                <span className="ov-rows">
                  {b.rows.map((r) => (
                    <span key={r.rowId} className="ov-row" data-has={r.has ? 'true' : 'false'} />
                  ))}
                </span>
              </div>
            )
          })}
        </div>
      ))}
      {range && !drag && (
        <button
          type="button"
          className="ov-clear"
          aria-label="Bỏ chọn ô nhịp"
          onClick={() => setRange(null)}
        >
          ×
        </button>
      )}
    </div>
  )
}
