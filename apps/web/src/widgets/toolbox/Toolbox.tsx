import { setShowLyrics, setShowNoteNames, setVerses } from '@vonhac/core'
import { type PointerEvent as ReactPointerEvent, useRef } from 'react'
import { commit, getEditor, setEraseMode, setTool, useEditor } from '@/entities/score'
import { DecorPalette, setDecorTool } from '@/features/canvas-decor'
import { canTie, toggleTieSelected } from '@/features/edit-note'
import { VerseEditor } from '@/features/lyrics-edit'
import { beginDockPress } from '@/features/place-note'
import { Icon, type IconName, InstrumentArt, NoteGlyph, valueName } from '@/shared/ui'
import { BandTab } from './BandTab'
import { PatternsTab } from './PatternsTab'
import { SettingsTab } from './SettingsTab'
import './toolbox.css'

export type ToolboxTabId = 'notes' | 'band' | 'patterns' | 'decor' | 'settings'

export interface ToolboxProps {
  openTab: ToolboxTabId | null
  onOpenTab: (tab: ToolboxTabId | null) => void
  onOpenPianoAndRecord?: () => void
  onExportPng?: () => void
  mobileOpen?: boolean
  onMobileClose?: () => void
}

const RAIL_ITEMS: {
  id: ToolboxTabId
  icon: IconName
  label: string
  shortLabel: string
  title: string
}[] = [
  { id: 'notes', icon: 'not-nhac', label: 'Nốt', shortLabel: 'Nốt', title: 'Chọn nốt nhạc' },
  {
    id: 'band',
    icon: 'trong',
    label: 'Ban nhạc',
    shortLabel: 'Nhạc',
    title: 'Quản lý nhạc cụ trong ban nhạc',
  },
  {
    id: 'patterns',
    icon: 'ghep',
    label: 'Ghép mẫu',
    shortLabel: 'Mẫu',
    title: 'Mẫu nhịp và câu nhạc gợi ý',
  },
  {
    id: 'decor',
    icon: 've',
    label: 'Trang trí',
    shortLabel: 'Vẽ',
    title: 'Lời bài hát, vẽ màu nước & hình dán',
  },
  {
    id: 'settings',
    icon: 'cai-dat',
    label: 'Bài nhạc',
    shortLabel: 'Bài',
    title: 'Nhịp, giọng, xuất ảnh & tệp bài',
  },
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
 * V5 Flush Left-Edge Collapsible Push Sidebar (5 focused tabs, ZERO overlap with music score):
 * - Collapsed (`64px`): clean `»` expand button + 5 labeled icon tiles flush on the left edge.
 * - Expanded (`296px`): ONE unified panel with 5-tab top header bar + `‹` collapse button,
 *   pushing the spiral notebook cleanly in-flow to the right so Bar 1, clefs & lane badges
 *   stay 100% visible.
 */
export function Toolbox({
  openTab,
  onOpenTab,
  onOpenPianoAndRecord,
  onExportPng,
  mobileOpen = false,
  onMobileClose,
}: ToolboxProps) {
  const wrapRef = useRef<HTMLElement>(null)

  const score = useEditor((s) => s.score)
  const tool = useEditor((s) => s.tool)
  const eraseMode = useEditor((s) => s.eraseMode)
  const selection = useEditor((s) => s.selection)

  const handleTabClick = (id: ToolboxTabId) => {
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
      },
    )
  }

  const renderTabIcon = (id: ToolboxTabId, size: number) => {
    if (id === 'notes') return <NoteGlyph d={tool.base} rest={tool.rest} size={size} />
    if (id === 'band') return <InstrumentArt id="trong" size={size + 2} />
    const item = RAIL_ITEMS.find((r) => r.id === id)
    return <Icon name={item?.icon ?? 'not-nhac'} size={size} />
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
      className="tbx-wrap tbx-rail-wood"
      data-open={openTab ? 'true' : 'false'}
      data-mobile-open={mobileOpen ? 'true' : 'false'}
      aria-label="Hộp công cụ sáng tác"
    >
      {openTab === null ? (
        /* Collapsed 64px Flush Left Edge Rail */
        <nav className="tbx-rail-col" aria-label="Nhóm công cụ">
          <button
            type="button"
            className="tbx-expand-btn"
            aria-label="Mở bảng công cụ"
            title="Mở bảng công cụ"
            onClick={() => onOpenTab('notes')}
          >
            <span aria-hidden="true">»</span>
          </button>

          <div className="tbx-rail-inner">
            {RAIL_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className="tbx-rail-btn"
                data-tbx-tab={item.id}
                aria-label={item.label}
                aria-expanded={false}
                title={item.title}
                onClick={() => handleTabClick(item.id)}
              >
                <span className="tbx-rail-icon" aria-hidden="true">
                  {renderTabIcon(item.id, 22)}
                </span>
                <span className="tbx-rail-label">{item.label}</span>
              </button>
            ))}
          </div>
        </nav>
      ) : (
        /* Expanded 296px Unified In-Flow Push Panel (NO double rail, NO overlap!) */
        <div
          className="tbx-flyout"
          data-flyout={openTab}
          role="region"
          aria-label={activeMeta?.title ?? 'Công cụ'}
        >
          <div className="tbx-panel-top">
            <nav className="tbx-head-tabs" aria-label="Nhóm công cụ">
              {RAIL_ITEMS.map((item) => {
                const active = openTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    className="tbx-rail-btn tbx-head-tab"
                    data-tbx-tab={item.id}
                    aria-label={item.label}
                    aria-expanded={active}
                    data-active={active ? 'true' : undefined}
                    title={item.title}
                    onClick={() => handleTabClick(item.id)}
                  >
                    <span className="tbx-head-icon" aria-hidden="true">
                      {renderTabIcon(item.id, 19)}
                    </span>
                    <span className="tbx-head-label">{item.shortLabel}</span>
                  </button>
                )
              })}
            </nav>

            <button
              type="button"
              className="tbx-collapse-btn"
              aria-label="Thu gọn bảng công cụ"
              title="Thu gọn"
              onClick={() => {
                onOpenTab(null)
                setDecorTool({ mode: 'off' })
                onMobileClose?.()
              }}
            >
              <span aria-hidden="true">‹</span>
            </button>
          </div>

          <div className="tbx-panel-subhead">
            <span className="tbx-flyout-title">{activeMeta?.label}</span>
          </div>

          <div className="tbx-flyout-body">
            {openTab === 'notes' && (
              <div className="tbx-stack">
                {/* 2x2 big primary durations */}
                <div className="tbx-basic-grid" role="radiogroup" aria-label="Trường độ nốt chính">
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

                {/* Extended 4-button row visible immediately (no hidden accordion!) */}
                <div className="tbx-ext-grid" role="group" aria-label="Nốt mở rộng">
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
                        <NoteGlyph d={item.base} rest={tool.rest} size={22} />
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
                      canDot ? `Chấm dôi: ${valueName((tool.base * 3) / 2, tool.rest)}` : 'Chấm dôi'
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
                    <svg viewBox="0 0 36 16" width={24} height={14} aria-hidden="true">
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

                <div className="tbx-divider" aria-hidden="true" />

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

                {onOpenPianoAndRecord && (
                  <button
                    type="button"
                    className="tbx-piano-rec-btn"
                    onClick={onOpenPianoAndRecord}
                  >
                    <Icon name="dan" size={20} />
                    <span>Mở đàn &amp; Ghi nốt</span>
                  </button>
                )}
              </div>
            )}

            {openTab === 'band' && <BandTab />}

            {openTab === 'patterns' && <PatternsTab />}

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

            {openTab === 'settings' && <SettingsTab onExportPng={onExportPng} />}
          </div>
        </div>
      )}
    </aside>
  )
}
