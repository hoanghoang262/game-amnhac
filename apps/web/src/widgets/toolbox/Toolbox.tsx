import { setShowLyrics, setVerses } from '@vonhac/core'
import { useRef } from 'react'
import { commit, getEditor, useEditor } from '@/entities/score'
import { DecorPalette, setDecorTool } from '@/features/canvas-decor'
import { VerseEditor } from '@/features/lyrics-edit'
import { BuildTab } from './BuildTab'
import { NotesTab } from './NotesTab'
import './toolbox.css'

export type ToolboxTabId = 'build' | 'notes' | 'decor'

export interface ToolboxProps {
  openTab: ToolboxTabId | null
  onOpenTab: (tab: ToolboxTabId | null) => void
  mobileOpen?: boolean
  onMobileClose?: () => void
}

interface TabMeta {
  id: ToolboxTabId
  label: string
  title: string
}

const TAB_ITEMS: readonly TabMeta[] = [
  { id: 'build', label: 'Ghép', title: 'Kéo thả ghép khung nhạc và nhạc cụ' },
  { id: 'notes', label: 'Nốt', title: 'Chọn hình nốt nhạc và cao độ Đô Rê Mi' },
  { id: 'decor', label: 'Vẽ', title: 'Bút màu nước, hình dán, phông nền và lời bài hát' },
]

function PuzzleTabSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.5 3a2.2 2.2 0 0 1 2.15 1.75h2.1A2.25 2.25 0 0 1 20 7v2.1a2.2 2.2 0 1 1 0 4.3V17a2.25 2.25 0 0 1-2.25 2.25h-3.6a2.2 2.2 0 1 0-4.3 0H6.25A2.25 2.25 0 0 1 4 17v-3.6a2.2 2.2 0 1 0 0-4.3V7a2.25 2.25 0 0 1 2.25-2.25h2.1A2.2 2.2 0 0 1 10.5 3h3z" />
    </svg>
  )
}

function NotesTabSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.5 4.2a1 1 0 0 0-1.15-.98l-8 1.4A1 1 0 0 0 8.5 5.6v9.56a3.2 3.2 0 1 0 1.8 2.88V9.4l6.4-1.12v5.38a3.2 3.2 0 1 0 1.8 2.88V4.2z" />
    </svg>
  )
}

function DecorTabSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.2C7 3.2 3.2 7 3.2 12c0 4.8 3.6 8.4 8.2 8.4 1.6 0 2.7-.9 2.7-2.2 0-.6-.2-1.1-.5-1.5-.3-.4-.4-.7-.4-1.1 0-.8.6-1.4 1.5-1.4h1.9c2.5 0 4.2-1.7 4.2-4.2 0-3.9-3.9-6.8-8.8-6.8z"
        fill="currentColor"
        fillOpacity="0.2"
        stroke="currentColor"
        strokeWidth="1.9"
      />
      <circle cx="8" cy="11" r="1.4" fill="#ef4444" />
      <circle cx="10.8" cy="7.8" r="1.4" fill="#f59e0b" />
      <circle cx="14.8" cy="8.2" r="1.4" fill="#10b981" />
      <circle cx="16.6" cy="11.5" r="1.4" fill="#3b82f6" />
    </svg>
  )
}

function renderTabIcon(id: ToolboxTabId, size: number) {
  if (id === 'build') return <PuzzleTabSvg size={size} />
  if (id === 'notes') return <NotesTabSvg size={size} />
  return <DecorTabSvg size={size} />
}

/**
 * V8 Left Honey-Oak Wooden Jigsaw Tray (`258px` expanded, collapsible to `72px` rail,
 * slide-over drawer `<=900px`) with 3 clean vibrant tabs: `Ghép` | `Nốt` | `Vẽ`.
 */
export function Toolbox({ openTab, onOpenTab, mobileOpen = false, onMobileClose }: ToolboxProps) {
  const wrapRef = useRef<HTMLElement>(null)
  const score = useEditor((s) => s.score)

  const handleTabClick = (id: ToolboxTabId) => {
    const next = openTab === id ? null : id
    onOpenTab(next)
    if (next !== 'decor') setDecorTool({ mode: 'off' })
  }

  const activeMeta = TAB_ITEMS.find((r) => r.id === openTab)

  return (
    <aside
      ref={wrapRef}
      className="tbx-wrap tbx-wood-tray"
      data-open={openTab ? 'true' : 'false'}
      data-mobile-open={mobileOpen ? 'true' : 'false'}
      aria-label="Khay xếp hình nhạc"
    >
      {openTab === null ? (
        /* Collapsed 72px Honey-Oak Left Rail */
        <nav className="tbx-rail-col" aria-label="Nhóm công cụ">
          <button
            type="button"
            className="tbx-expand-btn"
            aria-label="Mở khay xếp hình"
            title="Mở khay xếp hình"
            onClick={() => onOpenTab('build')}
          >
            <span aria-hidden="true">»</span>
          </button>

          <div className="tbx-rail-inner">
            {TAB_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`tbx-rail-btn tbx-tab-${item.id}`}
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
        /* Expanded 258px Honey-Oak Wooden Jigsaw Tray */
        <div
          className="tbx-flyout"
          data-flyout={openTab}
          role="region"
          aria-label={activeMeta?.title ?? 'Khay xếp hình'}
        >
          <div className="tbx-panel-top">
            <nav className="tbx-head-tabs" aria-label="Nhóm công cụ">
              {TAB_ITEMS.map((item) => {
                const active = openTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`tbx-rail-btn tbx-head-tab tbx-tab-${item.id}`}
                    data-tbx-tab={item.id}
                    aria-label={item.label}
                    aria-expanded={active}
                    data-active={active ? 'true' : undefined}
                    title={item.title}
                    onClick={() => handleTabClick(item.id)}
                  >
                    <span className="tbx-head-icon" aria-hidden="true">
                      {renderTabIcon(item.id, 18)}
                    </span>
                    <span className="tbx-head-label">{item.label}</span>
                  </button>
                )
              })}
            </nav>

            <button
              type="button"
              className="tbx-collapse-btn"
              aria-label="Thu gọn khay xếp hình"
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
            {openTab === 'build' && <BuildTab />}

            {openTab === 'notes' && <NotesTab />}

            {openTab === 'decor' && (
              <div className="tbx-stack">
                <DecorPalette />

                <section className="tbx-sec tbx-lyrics-card" aria-label="Lời bài hát">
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
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  )
}
