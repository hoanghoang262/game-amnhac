import type { Score } from '@vonhac/contracts'
import { barCount, noteColor } from '@vonhac/core'
import { useMemo, useRef, useState } from 'react'
import { byNewest, peekScore, useEditor, useLibrary } from '@/entities/score'
import {
  createScore,
  deleteScore,
  duplicateScore,
  EXAMPLES,
  exportStored,
  importFile,
  openExample,
  openScore,
} from '@/features/library'
import { percMeta } from '@/shared/lib/bandMeta'
import { Icon, InstrumentArt } from '@/shared/ui'
import './library-view.css'

export interface LibraryViewProps {
  onOpened?: () => void
}

/** Mini rainbow pitch-dot contour (or colorful rhythm beat-dot strip) preview SVG for a score card. */
function MelodyContour({ score }: { score: Score | null }) {
  const dots = useMemo(() => {
    if (!score) return []
    const pitched: { p: number; color: string }[] = []
    for (const bar of score.melody.bars) {
      for (const n of bar) {
        if (n.p !== null) {
          pitched.push({ p: n.p, color: noteColor(n.p) ?? '#e6a817' })
          if (pitched.length >= 16) break
        }
      }
      if (pitched.length >= 16) break
    }
    if (pitched.length === 0) return []
    const minP = Math.min(...pitched.map((d) => d.p))
    const maxP = Math.max(...pitched.map((d) => d.p))
    const span = Math.max(4, maxP - minP)
    return pitched.map((d, i) => ({
      x: pitched.length === 1 ? 100 : 14 + (i / (pitched.length - 1)) * 172,
      y: 34 - ((d.p - minP) / span) * 22,
      color: d.color,
    }))
  }, [score])

  const rhythmRows = useMemo(() => {
    if (!score || dots.length > 0 || score.rhythm.length === 0) return []
    return score.rhythm.slice(0, 2).map((row) => {
      const color = percMeta(row.instrument).accent
      const hits: { rest: boolean; d: number }[] = []
      for (const bar of row.bars.slice(0, 4)) {
        for (const h of bar) {
          hits.push({ rest: h.rest === true, d: h.d })
          if (hits.length >= 12) break
        }
        if (hits.length >= 12) break
      }
      return { id: row.id, color, hits }
    })
  }, [score, dots.length])

  if (dots.length === 0 && rhythmRows.length > 0) {
    const laneYs = rhythmRows.length === 1 ? [22] : [14, 30]
    return (
      <svg className="lv-contour lv-rhythm-preview" viewBox="0 0 200 44" aria-hidden="true">
        {rhythmRows.map((row, ri) => {
          const y = laneYs[ri] ?? 22
          const count = Math.max(1, row.hits.length)
          return (
            <g key={row.id}>
              <line x1="12" x2="188" y1={y} y2={y} stroke="#dfd1b8" strokeWidth="1.4" />
              {row.hits.map((h, hi) => {
                const x = count === 1 ? 100 : 18 + (hi / (count - 1)) * 164
                return h.rest ? (
                  <circle
                    // biome-ignore lint/suspicious/noArrayIndexKey: static preview beats
                    key={hi}
                    cx={x}
                    cy={y}
                    r={2.2}
                    fill="#cbb692"
                    opacity={0.75}
                  />
                ) : (
                  <circle
                    // biome-ignore lint/suspicious/noArrayIndexKey: static preview beats
                    key={hi}
                    cx={x}
                    cy={y}
                    r={h.d >= 8 ? 5.2 : h.d <= 2 ? 3.5 : 4.4}
                    fill={h.d >= 8 ? '#fffdf6' : row.color}
                    stroke={h.d >= 8 ? row.color : '#ffffff'}
                    strokeWidth={h.d >= 8 ? 2 : 1.2}
                  />
                )
              })}
            </g>
          )
        })}
      </svg>
    )
  }

  if (dots.length === 0) {
    return (
      <svg className="lv-contour" viewBox="0 0 200 44" aria-hidden="true">
        {[14, 22, 30].map((y) => (
          <line key={y} x1="12" x2="188" y1={y} y2={y} stroke="#dfd1b8" strokeWidth="1.2" />
        ))}
      </svg>
    )
  }

  const pts = dots.map((d) => `${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(' ')
  return (
    <svg className="lv-contour" viewBox="0 0 200 44" aria-hidden="true">
      {[14, 22, 30].map((y) => (
        <line key={y} x1="12" x2="188" y1={y} y2={y} stroke="#ebe0cb" strokeWidth="1" />
      ))}
      {dots.length > 1 && (
        <polyline
          points={pts}
          fill="none"
          stroke="#cbb692"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {dots.map((d, i) => (
        <circle
          // biome-ignore lint/suspicious/noArrayIndexKey: static preview dots
          key={i}
          cx={d.x}
          cy={d.y}
          r={4.2}
          fill={d.color}
          stroke="#ffffff"
          strokeWidth="1.2"
        />
      ))}
    </svg>
  )
}

/**
 * Mode 3 (`Thư viện`): Full-stage storybook gallery of the user's scores (`Bài của em`)
 * and curated multi-instrument example pieces (`Bài mẫu sáng tạo`).
 */
export function LibraryView({ onOpened }: LibraryViewProps) {
  const lib = useLibrary()
  const openId = useEditor((s) => s.id)
  const [query, setQuery] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  const needle = query.trim().toLowerCase()
  const items = useMemo(() => {
    const sorted = byNewest(lib.items)
    if (!needle) return sorted
    return sorted.filter((it) => (it.title || 'Bài hát mới').toLowerCase().includes(needle))
  }, [lib.items, needle])

  const filteredExamples = useMemo(() => {
    if (!needle) return EXAMPLES
    return EXAMPLES.filter(
      (ex) => ex.title.toLowerCase().includes(needle) || ex.credit.toLowerCase().includes(needle),
    )
  }, [needle])

  return (
    <div className="lv-stage">
      <div className="lv-inner">
        <header className="lv-head">
          <div className="lv-head-brand">
            <h1 className="lv-title">Thư viện Vở Nhạc</h1>
            <p className="lv-school-pill">Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy</p>
          </div>
          <div className="lv-head-acts">
            <label className="lv-search">
              <Icon name="tim-kiem" size={18} />
              <input
                type="search"
                placeholder="Tìm bài hát…"
                aria-label="Tìm bài hát"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="lv-btn lv-btn-primary"
              onClick={() => {
                createScore('lop1')
                onOpened?.()
              }}
            >
              <Icon name="them" size={18} />
              <span>Bài mới</span>
            </button>
            <button type="button" className="lv-btn" onClick={() => fileRef.current?.click()}>
              <Icon name="tai-len" size={18} />
              <span>Mở tệp</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) {
                  void importFile(f).then((ok) => {
                    if (ok) onOpened?.()
                  })
                }
              }}
            />
          </div>
        </header>

        <section className="lv-sec" aria-label="Bài của bạn">
          <h2 className="lv-sec-title">Bài của bạn ({items.length})</h2>
          <div className="lv-grid">
            {items.map((item) => {
              const score = peekScore(item.id)
              const broken = score === null
              const isOpen = item.id === openId
              const title = item.title || 'Bài hát mới'
              return (
                <article
                  key={item.id}
                  className="lv-card lib-item"
                  data-open={isOpen ? 'true' : undefined}
                  data-broken={broken ? 'true' : undefined}
                >
                  <button
                    type="button"
                    className="lv-card-main lib-open"
                    disabled={broken}
                    onClick={() => {
                      openScore(item.id)
                      onOpened?.()
                    }}
                  >
                    <div className="lv-preview">
                      <MelodyContour score={score} />
                      {isOpen && <span className="lv-open-badge">Đang mở</span>}
                    </div>
                    <div className="lv-card-body">
                      <span className="lv-card-title lib-title">{title}</span>
                      <div className="lv-meta-row">
                        {score ? (
                          <>
                            <span className="lv-meta-pill">
                              {score.timeSig} · {barCount(score)} ô
                            </span>
                            <span className="lv-inst-icons" aria-hidden="true">
                              <InstrumentArt id={score.melody.instrument} size={18} />
                              {score.extraMelodies.map((em) => (
                                <InstrumentArt key={em.id} id={em.instrument} size={18} />
                              ))}
                              {score.rhythm.map((r) => (
                                <InstrumentArt key={r.id} id={r.instrument} size={18} />
                              ))}
                            </span>
                          </>
                        ) : (
                          <span className="lv-meta-pill">Tệp cũ / không đọc được</span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="lv-card-foot">
                    {broken ? (
                      <button
                        type="button"
                        className="lv-foot-btn"
                        aria-label="Tải tệp gốc"
                        onClick={() => exportStored(item.id, title)}
                      >
                        <Icon name="tai-xuong" size={16} />
                        <span>Tải tệp gốc</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="lv-foot-btn"
                          onClick={() => {
                            openScore(item.id)
                            onOpened?.()
                          }}
                        >
                          Mở
                        </button>
                        <button
                          type="button"
                          className="lv-foot-btn"
                          aria-label="Sao chép"
                          onClick={() => {
                            duplicateScore(item.id)
                            onOpened?.()
                          }}
                        >
                          <Icon name="sao-chep" size={16} />
                          <span>Nhân bản</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="lv-foot-btn lv-foot-danger"
                      aria-label="Xoá"
                      onClick={() => void deleteScore(item.id)}
                    >
                      <Icon name="xoa" size={16} />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        </section>

        <section className="lv-sec" aria-label="Bài mẫu sáng tạo">
          <h2 className="lv-sec-title">Bài mẫu sáng tạo ({filteredExamples.length})</h2>
          <div className="lv-grid">
            {filteredExamples.map((ex) => {
              const s = ex.score
              const isBand = s.extraMelodies.length > 0
              return (
                <button
                  key={ex.id}
                  type="button"
                  className="lv-card lv-ex-card ex-card"
                  data-example={ex.id}
                  onClick={() => {
                    openExample(ex.id)
                    onOpened?.()
                  }}
                >
                  <div className="lv-preview">
                    <MelodyContour score={s} />
                    {isBand && <span className="lv-band-badge">Ban nhạc</span>}
                  </div>
                  <div className="lv-card-body">
                    <span className="lv-card-title ex-title">{ex.title}</span>
                    <div className="lv-meta-row">
                      <span className="lv-meta-pill">
                        {s.timeSig} · {barCount(s)} ô
                      </span>
                      <span className="lv-inst-icons" aria-hidden="true">
                        {s.melody.bars.some((b) => b.length > 0) && (
                          <InstrumentArt id={s.melody.instrument} size={18} />
                        )}
                        {s.extraMelodies.map((em) => (
                          <InstrumentArt key={em.id} id={em.instrument} size={18} />
                        ))}
                        {s.rhythm.map((r) => (
                          <InstrumentArt key={r.id} id={r.instrument} size={18} />
                        ))}
                      </span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </section>
      </div>
    </div>
  )
}
