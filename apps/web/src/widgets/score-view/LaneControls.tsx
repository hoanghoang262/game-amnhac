import {
  type KeySig,
  MAX_SCORE_BARS,
  MAX_TRANSPOSE,
  type MelodyInstrument,
  MIN_TRANSPOSE,
  type PercId,
  type ScoreTimeSig,
} from '@vonhac/contracts'
import {
  addBar,
  barCount,
  hasPickup,
  removeBar,
  setKey,
  setPickup,
  setShowNoteNames,
  setTempoWord,
  setTimeSig,
  setTranspose,
} from '@vonhac/core'
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react'
import {
  apply,
  commit,
  getEditor,
  setActiveMelody,
  setEraseMode,
  setFocusMode,
  setMuted,
  setTool,
  useEditor,
} from '@/entities/score'
import { setDecorTool } from '@/features/canvas-decor'
import { beginDockPress } from '@/features/place-note'
import { setLiveTrack } from '@/features/playback'
import { KEY_LABELS, melodyMeta, percMeta } from '@/shared/lib/bandMeta'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { Icon, InstrumentArt, NoteGlyph, valueName } from '@/shared/ui'
import type { ZoomPreset } from './fit'

const TIME_SIGS: ScoreTimeSig[] = ['2/4', '3/4', '4/4']
const KEYS: { id: KeySig; short: string; label: string; acc: string }[] = [
  { id: 'C', short: 'Đô', label: 'Đô trưởng', acc: '' },
  { id: 'G', short: 'Son', label: 'Son trưởng', acc: '1♯' },
  { id: 'F', short: 'Pha', label: 'Pha trưởng', acc: '1♭' },
  { id: 'D', short: 'Rê', label: 'Rê trưởng', acc: '2♯' },
]
const ZOOMS: { id: ZoomPreset; label: string }[] = [
  { id: 'fit', label: 'Toàn bài' },
  { id: 'medium', label: 'Vừa' },
  { id: 'large', label: 'To' },
]
const TEMPO_WORDS = ['Vui tươi', 'Vừa phải', 'Chậm rãi', 'Nhanh vừa', 'Tha thiết']

const CORE_NOTES = [
  { base: 2, label: 'Móc đơn' },
  { base: 4, label: 'Nốt đen' },
  { base: 8, label: 'Nốt trắng' },
] as const

const EXTRA_NOTES = [
  { base: 1, label: 'Móc kép' },
  { base: 16, label: 'Nốt tròn' },
] as const

/**
 * V6 Unified 58px Opaque Sticky Sheet Header (ZERO Scroll Bleed, 1 Feature = 1 Home!):
 * - Left: `[2/4 · Đô trưởng · 12 ô ▾]` chip (ONLY home for Song Settings + collapsed Teacher `Nâng cao`)
 * - Center: Always-In-Hand Note Ribbon (`Móc đơn`, `Nốt đen`, `Nốt trắng`, `Dấu lặng`, `Tẩy nốt`, `Khác ▾`)
 * - Right: `Chỉ 1 dòng` / `Xem cả ban` chip shown ONLY when `extraMelodies.length > 0`
 */
export function PaperHeader({
  zoom,
  onZoom,
}: {
  zoom: ZoomPreset
  onZoom: (z: ZoomPreset) => void
}) {
  const score = useEditor((s) => s.score)
  const tool = useEditor((s) => s.tool)
  const eraseMode = useEditor((s) => s.eraseMode)
  const focusMode = useEditor((s) => s.focusMode)
  const prefs = usePrefs()

  const [metaOpen, setMetaOpen] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)
  const wrapRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!metaOpen && !moreOpen) return
    const close = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) {
        setMetaOpen(false)
        setMoreOpen(false)
      }
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMetaOpen(false)
        setMoreOpen(false)
      }
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', esc)
    }
  }, [metaOpen, moreOpen])

  const pickup = hasPickup(score)
  const normalBars = barCount(score) - (pickup ? 1 : 0)
  const canDot = tool.base !== 1 && tool.base !== 16
  const hasExtendedActive =
    !eraseMode && (tool.base === 1 || tool.base === 16 || (tool.dot && canDot))

  const handleAddBar = () => {
    const r = addBar(getEditor().score)
    apply(r)
  }

  const handleRemoveBar = () => {
    const s = getEditor().score
    apply(removeBar(s, barCount(s) - 1))
  }

  const startValuePress = (
    e: ReactPointerEvent<HTMLButtonElement>,
    base: number,
    closeMore = false,
  ) => {
    const label = valueName(base, tool.rest)
    const btn = e.currentTarget
    const ghost = () => {
      const el = document.createElement('div')
      const svg = btn.querySelector('svg')
      if (svg) el.appendChild(svg.cloneNode(true))
      else el.textContent = label
      return el
    }
    beginDockPress(
      e.nativeEvent,
      { kind: 'value' },
      ghost,
      () => {
        setDecorTool({ mode: 'off' })
        const keepDot = tool.dot && base !== 1 && base !== 16
        setTool({ base, dot: keepDot })
        if (closeMore) setMoreOpen(false)
      },
      () => {
        setDecorTool({ mode: 'off' })
        const keepDot = tool.dot && base !== 1 && base !== 16
        setTool({ base, dot: keepDot })
        if (closeMore) setMoreOpen(false)
      },
    )
  }

  return (
    <div ref={wrapRef} className="sv-util-bar">
      {/* Left: Song Settings Chip (ONLY home for meter, key, bars, solfège toggle, zoom & teacher advanced) */}
      <div className="sv-util-left">
        <button
          type="button"
          className="sv-meta-chip"
          aria-expanded={metaOpen}
          aria-label={`Cài đặt bản nhạc: ${score.timeSig}, ${KEY_LABELS[score.key]}, ${normalBars} ô`}
          onClick={() => {
            setMoreOpen(false)
            setMetaOpen((o) => !o)
          }}
        >
          <span className="sv-meta-full">
            {score.timeSig} · {KEY_LABELS[score.key]} · {normalBars} ô
          </span>
          <span className="sv-meta-short">
            {score.timeSig} · {KEYS.find((k) => k.id === score.key)?.short ?? 'Đô'} · {normalBars} ô
          </span>
          <span className="sv-meta-caret" aria-hidden="true">
            ▾
          </span>
        </button>

        {metaOpen && (
          <div className="sv-popover sv-meta-pop" role="dialog" aria-label="Cài đặt bản nhạc">
            <div className="sv-pop-sec">
              <span className="sv-pop-label">Nhịp</span>
              <div className="sv-pop-seg" role="radiogroup" aria-label="Nhịp">
                {TIME_SIGS.map((sig) => (
                  <button
                    key={sig}
                    type="button"
                    role="radio"
                    aria-checked={score.timeSig === sig}
                    className="sv-pop-btn"
                    onClick={() => apply(setTimeSig(getEditor().score, sig))}
                  >
                    {sig}
                  </button>
                ))}
              </div>
            </div>

            <div className="sv-pop-sec">
              <span className="sv-pop-label">Giọng</span>
              <div className="sv-pop-seg sv-pop-seg-4" role="radiogroup" aria-label="Giọng">
                {KEYS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    role="radio"
                    aria-checked={score.key === k.id}
                    aria-label={k.label}
                    className="sv-pop-btn sv-key-btn"
                    onClick={() => commit(setKey(getEditor().score, k.id))}
                  >
                    <span className="sv-key-name">{k.short}</span>
                    {k.acc && <span className="sv-key-badge">{k.acc}</span>}
                  </button>
                ))}
              </div>
            </div>

            <div className="sv-pop-sec">
              <span className="sv-pop-label">Số ô nhịp</span>
              <div className="sv-pop-stepper">
                <button
                  type="button"
                  className="sv-pop-step-btn"
                  aria-label="Bớt 1 ô nhịp"
                  disabled={normalBars <= 4}
                  onClick={handleRemoveBar}
                >
                  −
                </button>
                <span className="sv-pop-step-val" aria-live="polite">
                  {normalBars} ô
                </span>
                <button
                  type="button"
                  className="sv-pop-step-btn"
                  aria-label="Thêm 1 ô nhịp"
                  disabled={normalBars >= MAX_SCORE_BARS}
                  onClick={handleAddBar}
                >
                  +
                </button>
              </div>
            </div>

            <button
              type="button"
              className="sv-pop-toggle"
              role="switch"
              aria-checked={score.showNoteNames}
              onClick={() => commit(setShowNoteNames(getEditor().score, !score.showNoteNames))}
            >
              <span>Tên Đô Rê Mi</span>
              <span className="sv-pop-switch" data-on={score.showNoteNames ? 'true' : 'false'} />
            </button>

            <div className="sv-pop-sec">
              <span className="sv-pop-label">Cỡ khuông nhạc</span>
              <div className="sv-pop-seg" role="radiogroup" aria-label="Cỡ khuông nhạc">
                {ZOOMS.map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    role="radio"
                    aria-checked={zoom === z.id}
                    className="sv-pop-btn"
                    onClick={() => onZoom(z.id)}
                  >
                    {z.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="sv-pop-adv">
              <button
                type="button"
                className="sv-pop-adv-toggle"
                aria-expanded={advancedOpen}
                onClick={() => setAdvancedOpen((o) => !o)}
              >
                <span>Nâng cao (Giáo viên)</span>
                <span className="sv-meta-caret" aria-hidden="true">
                  {advancedOpen ? '▴' : '▾'}
                </span>
              </button>

              {advancedOpen && (
                <div className="sv-pop-adv-body">
                  <button
                    type="button"
                    className="sv-pop-toggle"
                    role="switch"
                    aria-checked={pickup}
                    onClick={() => apply(setPickup(getEditor().score, pickup ? 0 : 4))}
                  >
                    <span>Ô lấy đà</span>
                    <span className="sv-pop-switch" data-on={pickup ? 'true' : 'false'} />
                  </button>

                  <div className="sv-pop-sec">
                    <span className="sv-pop-label">Tính chất</span>
                    <div className="sv-pop-words">
                      {TEMPO_WORDS.map((w) => {
                        const on = score.tempoWord === w
                        return (
                          <button
                            key={w}
                            type="button"
                            className="sv-pop-word"
                            aria-pressed={on}
                            onClick={() =>
                              commit(setTempoWord(getEditor().score, on ? undefined : w))
                            }
                          >
                            {w}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="sv-pop-sec">
                    <span className="sv-pop-label">Dịch giọng</span>
                    <div className="sv-pop-stepper">
                      <button
                        type="button"
                        className="sv-pop-step-btn"
                        aria-label="Hạ giọng"
                        disabled={score.transpose <= MIN_TRANSPOSE}
                        onClick={() => commit(setTranspose(getEditor().score, score.transpose - 1))}
                      >
                        −
                      </button>
                      <span className="sv-pop-step-val">
                        {score.transpose > 0 ? `+${score.transpose}` : score.transpose}
                      </span>
                      <button
                        type="button"
                        className="sv-pop-step-btn"
                        aria-label="Nâng giọng"
                        disabled={score.transpose >= MAX_TRANSPOSE}
                        onClick={() => commit(setTranspose(getEditor().score, score.transpose + 1))}
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    className="sv-pop-toggle"
                    role="switch"
                    aria-checked={prefs.countIn}
                    onClick={() => setPrefs({ countIn: !prefs.countIn })}
                  >
                    <span>Đếm 1·2 trước khi phát</span>
                    <span className="sv-pop-switch" data-on={prefs.countIn ? 'true' : 'false'} />
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Center: Always-In-Hand Note Ribbon (80% user action, ALWAYS visible even with sidebar closed!) */}
      <div className="sv-note-ribbon" role="toolbar" aria-label="Công cụ viết nốt nhạc">
        <div className="sv-nr-group" role="radiogroup" aria-label="Trường độ nốt chính">
          {CORE_NOTES.map((item) => {
            const checked = !eraseMode && tool.base === item.base
            return (
              <button
                key={item.base}
                type="button"
                role="radio"
                aria-checked={checked}
                aria-label={item.label}
                title={item.label}
                className="sv-nr-btn value-chip"
                onPointerDown={(e) => startValuePress(e, item.base)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault()
                    setDecorTool({ mode: 'off' })
                    setTool({ base: item.base })
                  }
                }}
              >
                <NoteGlyph d={item.base} rest={tool.rest} size={22} />
                <span className="sv-nr-label">{item.label}</span>
              </button>
            )
          })}
        </div>

        <button
          type="button"
          className="sv-nr-btn"
          aria-pressed={!eraseMode && tool.rest}
          aria-label="Dấu lặng"
          title="Chuyển sang dấu lặng (0)"
          onClick={() => {
            setDecorTool({ mode: 'off' })
            setTool({ rest: !tool.rest })
          }}
        >
          <NoteGlyph d={tool.base} rest={true} size={22} />
          <span className="sv-nr-label">Dấu lặng</span>
        </button>

        <button
          type="button"
          className="sv-nr-btn sv-nr-erase"
          aria-pressed={eraseMode}
          aria-label="Tẩy nốt"
          title="Chạm lên nốt để xoá"
          onClick={() => {
            setDecorTool({ mode: 'off' })
            setEraseMode(!eraseMode)
          }}
        >
          <Icon name="tay" size={19} />
          <span className="sv-nr-label">Tẩy nốt</span>
        </button>

        <div className="sv-nr-more-wrap">
          <button
            type="button"
            className="sv-nr-btn sv-nr-more-btn"
            aria-label="Khác"
            aria-expanded={moreOpen}
            data-active={hasExtendedActive ? 'true' : undefined}
            title="Móc kép, Nốt tròn, Chấm dôi"
            onClick={() => {
              setMetaOpen(false)
              setMoreOpen((o) => !o)
            }}
          >
            <span>Khác</span>
            <span className="sv-meta-caret" aria-hidden="true">
              ▾
            </span>
          </button>

          {moreOpen && (
            <div className="sv-popover sv-more-pop" role="dialog" aria-label="Nốt mở rộng">
              <div className="sv-more-grid" role="radiogroup" aria-label="Trường độ mở rộng">
                {EXTRA_NOTES.map((item) => {
                  const checked = !eraseMode && tool.base === item.base
                  return (
                    <button
                      key={item.base}
                      type="button"
                      role="radio"
                      aria-checked={checked}
                      aria-label={item.label}
                      className="sv-more-tile value-chip"
                      onPointerDown={(e) => startValuePress(e, item.base, true)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          setDecorTool({ mode: 'off' })
                          setTool({ base: item.base, dot: false })
                          setMoreOpen(false)
                        }
                      }}
                    >
                      <NoteGlyph d={item.base} rest={tool.rest} size={24} />
                      <span>{item.label}</span>
                    </button>
                  )
                })}
                <button
                  type="button"
                  className="sv-more-tile dot-chip"
                  aria-pressed={!eraseMode && tool.dot}
                  disabled={!canDot}
                  aria-label={
                    canDot ? `Chấm dôi: ${valueName((tool.base * 3) / 2, tool.rest)}` : 'Chấm dôi'
                  }
                  onClick={() => {
                    setDecorTool({ mode: 'off' })
                    setTool({ dot: !tool.dot })
                    setMoreOpen(false)
                  }}
                >
                  <span className="sv-dot-sym" aria-hidden="true">
                    •
                  </span>
                  <span>Chấm dôi</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Focus Mode toggle ONLY when >= 2 melodic tracks (ZERO duplicate + Thêm nhạc cụ!) */}
      <div className="sv-util-right">
        {score.extraMelodies.length > 0 && (
          <button
            type="button"
            className="sv-focus-chip"
            aria-pressed={focusMode}
            onClick={() => setFocusMode(!focusMode)}
          >
            {focusMode ? 'Xem cả ban' : 'Chỉ 1 dòng'}
          </button>
        )}
      </div>
    </div>
  )
}

export interface LaneBadgeItem {
  key: string
  sysIndex: number
  id: string
  kind: 'melody' | 'rhythm'
  instrument: MelodyInstrument | PercId
  topPx: number
  isPrimary: boolean
}

/**
 * V6 Every-System Left Instrument Identity Chips (rendered for EVERY system in pg.systems!):
 * Strictly identity + 1-tap active writing lane switch + 1-tap quick mute.
 * ZERO duplicate mixer popover (all volume/swap/solo/ta-ti/remove live in Sidebar Tab 1 `Ban nhạc`).
 */
export function LaneBadgesOverlay({ items }: { items: readonly LaneBadgeItem[] }) {
  const score = useEditor((s) => s.score)
  const activeMelodyId = useEditor((s) => s.activeMelodyId)
  const muted = useEditor((s) => s.muted)

  const toggleMute = (id: string) => {
    const next = !muted[id]
    setMuted(id, next)
    setLiveTrack(id, { muted: next })
  }

  return (
    <div className="sv-lane-badges">
      {items.map((item) => {
        const isMel = item.kind === 'melody'
        const melInfo = isMel ? melodyMeta(item.instrument as MelodyInstrument) : null
        const percInfo = !isMel ? percMeta(item.instrument as PercId) : null
        const label = melInfo?.shortName ?? percInfo?.shortName ?? ''
        const accent = melInfo?.accent ?? percInfo?.accent ?? '#c49a52'
        const isActive = isMel && activeMelodyId === item.id && score.extraMelodies.length > 0
        const isMuted = !!muted[item.id]

        return (
          <div
            key={item.key}
            className="sv-lane-badge-wrap"
            data-sys-index={item.sysIndex}
            style={{ top: item.topPx }}
          >
            <div
              className="sv-lane-badge"
              data-track-badge={item.id}
              data-sys-badge={item.sysIndex}
              data-active={isActive ? 'true' : undefined}
              data-muted={isMuted ? 'true' : undefined}
            >
              <span
                className="sv-lane-accent"
                style={{ backgroundColor: accent }}
                aria-hidden="true"
              />
              {isMel ? (
                <button
                  type="button"
                  className="sv-lane-main"
                  aria-label={`Viết cho ${melInfo?.name ?? label}`}
                  aria-pressed={isActive}
                  title={`Chạm để viết trên làn ${melInfo?.name ?? label}`}
                  onClick={() => setActiveMelody(item.id)}
                >
                  <InstrumentArt id={item.instrument} size={22} />
                  <span className="sv-lane-name">{label}</span>
                </button>
              ) : (
                <div className="sv-lane-main sv-lane-static" title={percInfo?.name ?? label}>
                  <InstrumentArt id={item.instrument} size={22} />
                  <span className="sv-lane-name">{label}</span>
                </div>
              )}
              <button
                type="button"
                className="sv-lane-mute"
                aria-label={isMuted ? `Bật tiếng ${label}` : `Tắt tiếng ${label}`}
                aria-pressed={isMuted}
                onClick={() => toggleMute(item.id)}
              >
                <Icon name="am-luong" size={16} />
                {isMuted && <span className="sv-mute-slash" aria-hidden="true" />}
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
