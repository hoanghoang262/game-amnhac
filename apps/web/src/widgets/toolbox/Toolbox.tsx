import { setShowLyrics, setVerses } from '@vonhac/core'
import { useRef, useState } from 'react'
import { commit, getEditor, useEditor } from '@/entities/score'
import { DecorPalette, setDecorTool } from '@/features/canvas-decor'
import { VerseEditor } from '@/features/lyrics-edit'
import { Icon, type IconName, InstrumentArt } from '@/shared/ui'
import { BandTab } from './BandTab'
import { PatternsTab } from './PatternsTab'
import './toolbox.css'

export type ToolboxTabId = 'band' | 'patterns' | 'decor'

export interface ToolboxProps {
  openTab: ToolboxTabId | null
  onOpenTab: (tab: ToolboxTabId | null) => void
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
  {
    id: 'band',
    icon: 'trong',
    label: 'Ban nhạc',
    shortLabel: 'Ban nhạc',
    title: 'Quản lý nhạc cụ trong ban nhạc',
  },
  {
    id: 'patterns',
    icon: 'ghep',
    label: 'Ghép mẫu',
    shortLabel: 'Ghép mẫu',
    title: 'Mẫu nhịp và câu nhạc gợi ý',
  },
  {
    id: 'decor',
    icon: 've',
    label: 'Lời & Vẽ',
    shortLabel: 'Lời & Vẽ',
    title: 'Lời bài hát, bút vẽ màu nước, hình dán và phông nền',
  },
]

/**
 * V6 Full-Height 3-Tab Push Sidebar (56px -> 100dvh, ZERO cut-off, ZERO overlap):
 * - Collapsed (`76px`): clean `»` expand button + 3 large >=56px labeled vertical buttons
 *   (`Ban nhạc`, `Ghép mẫu`, `Lời & Vẽ`, custom SVG/InstrumentArt icons only).
 * - Expanded (`304px`): ONE unified panel (no double rail!), top 3-tab bar + `‹` collapse button;
 *   every tab uses a clean 2-pill sub-switch so ALL primary controls fit cleanly inside 640px height.
 */
export function Toolbox({ openTab, onOpenTab, mobileOpen = false, onMobileClose }: ToolboxProps) {
  const wrapRef = useRef<HTMLElement>(null)
  const score = useEditor((s) => s.score)
  const [decorSubTab, setDecorSubTab] = useState<'lyrics' | 'art'>('lyrics')

  const handleTabClick = (id: ToolboxTabId) => {
    const next = openTab === id ? null : id
    onOpenTab(next)
    if (next !== 'decor') setDecorTool({ mode: 'off' })
  }

  const handleSwitchDecorSub = (sub: 'lyrics' | 'art') => {
    setDecorSubTab(sub)
    if (sub !== 'art') setDecorTool({ mode: 'off' })
  }

  const renderTabIcon = (id: ToolboxTabId, size: number) => {
    if (id === 'band') return <InstrumentArt id="trong" size={size + 2} />
    const item = RAIL_ITEMS.find((r) => r.id === id)
    return <Icon name={item?.icon ?? 'ghep'} size={size} />
  }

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
        /* Collapsed 76px Full-Height Left Edge Rail */
        <nav className="tbx-rail-col" aria-label="Nhóm công cụ">
          <button
            type="button"
            className="tbx-expand-btn"
            aria-label="Mở bảng công cụ"
            title="Mở bảng công cụ"
            onClick={() => onOpenTab('band')}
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
                  {renderTabIcon(item.id, 26)}
                </span>
                <span className="tbx-rail-label">{item.label}</span>
              </button>
            ))}
          </div>
        </nav>
      ) : (
        /* Expanded 304px Unified In-Flow Push Panel (NO double rail, NO overlap!) */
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
                      {renderTabIcon(item.id, 20)}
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

          <div className="tbx-flyout-body">
            {openTab === 'band' && <BandTab />}

            {openTab === 'patterns' && <PatternsTab />}

            {openTab === 'decor' && (
              <div className="tbx-stack">
                <div className="tbx-subtabs" role="tablist" aria-label="Chọn lời hát hoặc vẽ">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={decorSubTab === 'lyrics'}
                    className="tbx-subtab"
                    onClick={() => handleSwitchDecorSub('lyrics')}
                  >
                    Lời hát
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={decorSubTab === 'art'}
                    className="tbx-subtab"
                    onClick={() => handleSwitchDecorSub('art')}
                  >
                    Vẽ &amp; Nền
                  </button>
                </div>

                {decorSubTab === 'lyrics' ? (
                  <section className="tbx-sec" aria-label="Lời bài hát">
                    <button
                      type="button"
                      className="tbx-switch-row"
                      role="switch"
                      aria-checked={score.showLyrics}
                      onClick={() => commit(setShowLyrics(getEditor().score, !score.showLyrics))}
                    >
                      <span>Hiện lời bài hát</span>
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
                ) : (
                  <DecorPalette />
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  )
}
