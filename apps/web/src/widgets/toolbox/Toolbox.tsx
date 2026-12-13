import { setShowLyrics, setShowNoteNames, setVerses } from '@vonhac/core'
import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react'
import { commit, getEditor, setEraseMode, setTool, useEditor } from '@/entities/score'
import { DecorPalette, setDecorTool } from '@/features/canvas-decor'
import { canTie, toggleTieSelected } from '@/features/edit-note'
import { VerseEditor } from '@/features/lyrics-edit'
import { beginDockPress } from '@/features/place-note'
import { Icon, type IconName, NoteGlyph, valueName } from '@/shared/ui'
import { BandTab } from './BandTab'
import { SettingsTab } from './SettingsTab'
import './toolbox.css'

export type ToolboxTabId = 'notes' | 'band' | 'decor' | 'settings'

export interface ToolboxProps {
  openTab: ToolboxTabId | null
  onOpenTab: (tab: ToolboxTabId | null) => void
  mobileOpen?: boolean
  onMobileClose?: () => void
}

const RAIL_ITEMS: { id: ToolboxTabId; icon: IconName; label: string; title: string }[] = [
  { id: 'notes', icon: 'not-nhac', label: 'Nốt', title: 'Chọn nốt nhạc' },
  { id: 'band', icon: 'ghep', label: 'Ban nhạc', title: 'Ban nhạc & mẫu ghép' },
  { id: 'decor', icon: 've', label: 'Trang trí', title: 'Vẽ màu nước & lời bài hát' },
  { id: 'settings', icon: 'cai-dat', label: 'Cài đặt', title: 'Nhịp, giọng & âm lượng' },
]

const BASIC_NOTES = [
  { base: 2, label: 'Móc đơn' },
  { base: 4, label: 'Nốt đen' },
  { base: 8, label: 'Nốt trắng' },
] as const

const EXT_NOTES = [
  { base: 1, label: 'Móc kép' },
  { base: 16, label: 'Nốt tròn' },
] as const

/**
 * Ultra-Clean 64px Wooden Icon Rail + Floating Flyout Popover Layer (Layer 2).
 * At rest, ONLY 4 tactile icon buttons sit in the 64px wooden rail so the spiral notebook
 * enjoys ~90% of viewport width. Clicking a rail icon glides open a crisp 276px cream flyout.
 */
export function Toolbox({ openTab, onOpenTab, mobileOpen = false, onMobileClose }: ToolboxProps) {
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [pinned, setPinned] = useState(false)
  const wrapRef = useRef<HTMLElement>(null)

  const score = useEditor((s) => s.score)
  const tool = useEditor((s) => s.tool)
  const eraseMode = useEditor((s) => s.eraseMode)
  const selection = useEditor((s) => s.selection)

  // Close floating flyout when clicking outside (unless pinned)
  useEffect(() => {
    if (!openTab || pinned) return
    const onDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null
      if (!target) return
      if (wrapRef.current?.contains(target)) return
      // Keep flyout open if user is dragging a note chip or inside a dialog
      if (document.body.dataset.dragging === 'true') return
      if (target.closest('.dialog-backdrop')) return
      onOpenTab(null)
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [openTab, pinned, onOpenTab])

  const handleRailClick = (id: ToolboxTabId) => {
    const next = openTab === id ? null : id
    onOpenTab(next)
    if (next !== 'decor') setDecorTool({ mode: 'off' })
  }

  const startValuePress = (e: ReactPointerEvent<HTMLButtonElement>, base: number) => {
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
      },
      () => {
        setDecorTool({ mode: 'off' })
        const keepDot = tool.dot && base !== 1 && base !== 16
        setTool({ base, dot: keepDot })
        if (!pinned) onOpenTab(null)
      },
    )
  }

  const canDot = tool.base !== 1 && tool.base !== 16
  const tieAvailable = selection?.kind === 'note' && canTie()
  const selectedTied =
    selection?.kind === 'note'
      ? Boolean(
          (selection.trackId && selection.trackId !== 'melody'
            ? score.extraMelodies.find((m) => m.id === selection.trackId)?.bars
            : score.melody.bars)?.[selection.bar]?.[selection.index]?.tie,
        )
      : false

  const activeMeta = RAIL_ITEMS.find((r) => r.id === openTab)

  return (
    <aside
      ref={wrapRef}
      className="tbx-wrap"
      data-open={openTab ? 'true' : 'false'}
      data-mobile-open={mobileOpen ? 'true' : 'false'}
      aria-label="Hộp công cụ sáng tác"
    >
      {/* Layer 1: Sleek 64px Carved Wooden Vertical Rail (ONLY 4 large tactile icon buttons!) */}
      <nav className="tbx-rail-wood" aria-label="Nhóm công cụ">
        <div className="tbx-rail-inner">
          {RAIL_ITEMS.map((item) => {
            const active = openTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                className="tbx-rail-btn"
                data-tbx-tab={item.id}
                aria-label={item.label}
                aria-expanded={active}
                data-active={active ? 'true' : undefined}
                title={item.title}
                onClick={() => handleRailClick(item.id)}
              >
                {item.id === 'notes' ? (
                  <NoteGlyph d={tool.base} rest={tool.rest} size={24} />
                ) : (
                  <Icon name={item.icon} size={24} />
                )}
                <span className="tbx-rail-tip" aria-hidden="true">
                  {item.label}
                </span>
              </button>
            )
          })}
        </div>
      </nav>

      {/* Layer 2: Crisp Floating Cream Flyout Card beside the rail (zero layout shift on paper!) */}
      {openTab && (
        <div
          className="tbx-flyout"
          data-flyout={openTab}
          role="region"
          aria-label={activeMeta?.title ?? 'Công cụ'}
        >
          <div className="tbx-flyout-head">
            <span className="tbx-flyout-title">{activeMeta?.label}</span>
            <div className="tbx-flyout-acts">
              <button
                type="button"
                className="tbx-flyout-pin"
                aria-pressed={pinned}
                aria-label={pinned ? 'Bỏ ghim bảng' : 'Ghim bảng mở'}
                title={pinned ? 'Bỏ ghim' : 'Ghim bảng luôn mở'}
                onClick={() => setPinned((p) => !p)}
              >
                {pinned ? 'Đã ghim' : 'Ghim'}
              </button>
              <button
                type="button"
                className="tbx-flyout-close"
                aria-label="Đóng bảng công cụ"
                onClick={() => {
                  onOpenTab(null)
                  onMobileClose?.()
                }}
              >
                <Icon name="dong" size={16} />
              </button>
            </div>
          </div>

          <div className="tbx-flyout-body">
            {openTab === 'notes' && (
              <div className="tbx-stack">
                <div className="tbx-basic-grid" role="radiogroup" aria-label="Trường độ nốt">
                  {BASIC_NOTES.map((item) => {
                    const checked = !eraseMode && tool.base === item.base
                    return (
                      <button
                        key={item.base}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        aria-label={item.label}
                        className="tbx-tile tbx-tile-lg value-chip"
                        onPointerDown={(e) => startValuePress(e, item.base)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setDecorTool({ mode: 'off' })
                            setTool({ base: item.base })
                          }
                        }}
                      >
                        <NoteGlyph d={item.base} rest={tool.rest} size={30} />
                        <span>{item.label}</span>
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    className="tbx-tile tbx-tile-lg"
                    aria-pressed={!eraseMode && tool.rest}
                    aria-label="Dấu lặng"
                    onClick={() => {
                      setDecorTool({ mode: 'off' })
                      setTool({ rest: !tool.rest })
                    }}
                  >
                    <NoteGlyph d={tool.base} rest={true} size={30} />
                    <span>Dấu lặng</span>
                  </button>
                </div>

                <button
                  type="button"
                  className="tbx-disclosure"
                  aria-expanded={showAdvanced}
                  onClick={() => setShowAdvanced((v) => !v)}
                >
                  <span>Nốt nâng cao</span>
                  <span aria-hidden="true">{showAdvanced ? '▴' : '▾'}</span>
                </button>

                {showAdvanced && (
                  <div className="tbx-basic-grid">
                    {EXT_NOTES.map((item) => {
                      const checked = !eraseMode && tool.base === item.base
                      return (
                        <button
                          key={item.base}
                          type="button"
                          role="radio"
                          aria-checked={checked}
                          aria-label={item.label}
                          className="tbx-tile tbx-tile-sm value-chip"
                          onPointerDown={(e) => startValuePress(e, item.base)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              setDecorTool({ mode: 'off' })
                              setTool({ base: item.base, dot: false })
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
                      className="tbx-tile tbx-tile-sm dot-chip"
                      aria-pressed={!eraseMode && tool.dot}
                      disabled={!canDot}
                      aria-label={
                        canDot
                          ? `Chấm dôi: ${valueName((tool.base * 3) / 2, tool.rest)}`
                          : 'Chấm dôi'
                      }
                      onClick={() => {
                        setDecorTool({ mode: 'off' })
                        setTool({ dot: !tool.dot })
                      }}
                    >
                      <span className="tbx-dot-sym" aria-hidden="true">
                        •
                      </span>
                      <span>Chấm dôi</span>
                    </button>
                    <button
                      type="button"
                      className="tbx-tile tbx-tile-sm"
                      aria-pressed={selectedTied}
                      disabled={!tieAvailable}
                      aria-label="Dấu nối"
                      title="Chọn một nốt liền trước nốt cùng cao độ để nối"
                      onClick={toggleTieSelected}
                    >
                      <svg viewBox="0 0 36 16" width={26} height={14} aria-hidden="true">
                        <path
                          d="M4 5c7 9 21 9 28 0"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth={2.8}
                          strokeLinecap="round"
                        />
                      </svg>
                      <span>Dấu nối</span>
                    </button>
                  </div>
                )}

                <div className="tbx-divider" aria-hidden="true" />

                <button
                  type="button"
                  className="tbx-switch-row"
                  role="switch"
                  aria-checked={score.showNoteNames}
                  onClick={() => commit(setShowNoteNames(getEditor().score, !score.showNoteNames))}
                >
                  <span>Tên Đô Rê Mi</span>
                  <span
                    className="tbx-switch-pill"
                    data-on={score.showNoteNames ? 'true' : 'false'}
                  />
                </button>

                <button
                  type="button"
                  className="tbx-tile tbx-tile-row"
                  aria-pressed={eraseMode}
                  onClick={() => {
                    setDecorTool({ mode: 'off' })
                    setEraseMode(!eraseMode)
                  }}
                >
                  <Icon name="tay" size={18} />
                  <span>Tẩy nốt</span>
                </button>
              </div>
            )}

            {openTab === 'band' && <BandTab />}

            {openTab === 'decor' && (
              <div className="tbx-stack">
                <section className="tbx-sec" aria-label="Lời bài hát">
                  <button
                    type="button"
                    className="tbx-switch-row"
                    role="switch"
                    aria-checked={score.showLyrics}
                    onClick={() => commit(setShowLyrics(getEditor().score, !score.showLyrics))}
                  >
                    <span>Lời bài hát</span>
                    <span
                      className="tbx-switch-pill"
                      data-on={score.showLyrics ? 'true' : 'false'}
                    />
                  </button>
                  {score.showLyrics && (
                    <div className="tbx-lyrics-box">
                      <div className="tbx-seg" role="radiogroup" aria-label="Số lời">
                        {([1, 2, 3] as const).map((v) => (
                          <button
                            key={v}
                            type="button"
                            role="radio"
                            aria-checked={score.verses === v}
                            className="tbx-seg-btn"
                            onClick={() => commit(setVerses(getEditor().score, v))}
                          >
                            {v} lời
                          </button>
                        ))}
                      </div>
                      <VerseEditor />
                    </div>
                  )}
                </section>
                <DecorPalette />
              </div>
            )}

            {openTab === 'settings' && <SettingsTab />}
          </div>
        </div>
      )}
    </aside>
  )
}
