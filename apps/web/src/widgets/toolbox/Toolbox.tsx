import { setShowLyrics, setVerses } from '@vonhac/core'
import { ChevronLeft } from 'lucide-react'
import { useRef } from 'react'
import { commit, getEditor, useEditor } from '@/entities/score'
import { DecorPalette, setDecorTool } from '@/features/canvas-decor'
import { VerseEditor } from '@/features/lyrics-edit'
import { ART } from '@/shared/assets/art'
import { BuildTab } from './BuildTab'
import { InstrumentsTab } from './InstrumentsTab'
import { NotesTab } from './NotesTab'
import './toolbox.css'

export type ToolboxTabId = 'build' | 'notes' | 'instruments' | 'decor'

export interface ToolboxProps {
  openTab: ToolboxTabId | null
  onOpenTab: (tab: ToolboxTabId | null) => void
  mobileOpen?: boolean
  onMobileClose?: () => void
}

interface TabMeta {
  id: ToolboxTabId
  label: string
  drawerTitle: string
  title: string
}

const TAB_ITEMS: readonly TabMeta[] = [
  {
    id: 'build',
    label: 'Khung',
    drawerTitle: 'Khung nhạc',
    title: 'Kéo thả ghép khuông nhạc, khóa Son và số chỉ nhịp',
  },
  {
    id: 'notes',
    label: 'Nốt',
    drawerTitle: 'Nốt nhạc',
    title: 'Chọn hình nốt nhạc, dấu lặng và ký hiệu',
  },
  {
    id: 'instruments',
    label: 'Nhạc cụ',
    drawerTitle: 'Nhạc cụ',
    title: 'Kéo thả nhạc cụ vào dòng nhạc hoặc thêm dòng mới',
  },
  {
    id: 'decor',
    label: 'Lời & Nền',
    drawerTitle: 'Lời & Phông nền',
    title: 'Lời bài hát, phông nền sống động và mở Trang Vẽ',
  },
]

const TAB_TIPS: Record<ToolboxTabId, string> = {
  build: 'Kéo mảnh ghép thả vào trang để dựng khung nhé!',
  notes: 'Kéo thả nốt vào khuông hoặc bật Viết để chạm!',
  instruments: 'Kéo nhạc cụ vào dòng để đổi, hoặc chạm thêm bè!',
  decor: 'Chọn phông nền tươi vui & thêm lời cho bài hát!',
}

function PuzzleTabSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M13.5 3.1a2.15 2.15 0 0 1 2.1 1.7h2.15A2.25 2.25 0 0 1 20 7.05v2.05a2.15 2.15 0 1 1 0 4.2v3.65A2.25 2.25 0 0 1 17.75 19.2h-3.55a2.15 2.15 0 1 0-4.4 0H6.25A2.25 2.25 0 0 1 4 16.95v-3.55a2.15 2.15 0 1 0 0-4.4V7.05A2.25 2.25 0 0 1 6.25 4.8H8.4a2.15 2.15 0 0 1 2.1-1.7h3z"
        fill="#0ea5e9"
        stroke="#0369a1"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M6.8 7.6c.45-.85 1.35-1.2 2.45-1.2"
        stroke="#ffffff"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.82"
      />
      <circle cx="12" cy="5.4" r="1.15" fill="#bae6fd" opacity="0.88" />
      <circle cx="16.4" cy="14.9" r="1.35" fill="#38bdf8" opacity="0.72" />
    </svg>
  )
}

function NotesTabSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M9.6 5.4L18.4 3.8v3.1L9.6 8.5V5.4z"
        fill="#f59e0b"
        stroke="#9a3412"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d="M9.8 6.4v10.2M18.2 4.9v9.6"
        stroke="#9a3412"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <ellipse
        cx="7.3"
        cy="17.2"
        rx="3.35"
        ry="2.55"
        transform="rotate(-22 7.3 17.2)"
        fill="#f97316"
        stroke="#9a3412"
        strokeWidth="1.45"
      />
      <ellipse
        cx="6.4"
        cy="16.35"
        rx="1.15"
        ry="0.6"
        transform="rotate(-22 6.4 16.35)"
        fill="#ffffff"
        opacity="0.82"
      />
      <ellipse
        cx="15.7"
        cy="15.3"
        rx="3.35"
        ry="2.55"
        transform="rotate(-22 15.7 15.3)"
        fill="#ef4444"
        stroke="#9a3412"
        strokeWidth="1.45"
      />
      <ellipse
        cx="14.8"
        cy="14.45"
        rx="1.15"
        ry="0.6"
        transform="rotate(-22 14.8 14.45)"
        fill="#ffffff"
        opacity="0.82"
      />
    </svg>
  )
}

function InstrumentsTabSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      {/* Wooden xylophone rails */}
      <rect x="3" y="16.4" width="18" height="2.4" rx="1.2" fill="#d97706" />
      <rect x="4" y="10.2" width="16" height="2.2" rx="1.1" fill="#b45309" opacity="0.65" />
      {/* 4 colorful rainbow xylophone bars */}
      <rect
        x="4.2"
        y="6.2"
        width="3.2"
        height="13.2"
        rx="1.4"
        fill="#ef4444"
        stroke="#991b1b"
        strokeWidth="1"
      />
      <rect
        x="8.3"
        y="7.4"
        width="3.2"
        height="11.4"
        rx="1.4"
        fill="#f59e0b"
        stroke="#92400e"
        strokeWidth="1"
      />
      <rect
        x="12.4"
        y="8.6"
        width="3.2"
        height="9.6"
        rx="1.4"
        fill="#10b981"
        stroke="#065f46"
        strokeWidth="1"
      />
      <rect
        x="16.5"
        y="9.8"
        width="3.2"
        height="7.8"
        rx="1.4"
        fill="#3b82f6"
        stroke="#1e40af"
        strokeWidth="1"
      />
      {/* Cute wooden mallet */}
      <path d="M12.5 5.4l7-2.2" stroke="#78350f" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="11.6" cy="5.7" r="1.75" fill="#fbbf24" stroke="#92400e" strokeWidth="1" />
    </svg>
  )
}

function DecorTabSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M11.6 3.1C6.7 3.1 2.9 6.9 2.9 11.8c0 4.6 3.5 8.1 8.1 8.1 1.55 0 2.6-.85 2.6-2.05 0-.55-.2-1-.5-1.35-.25-.35-.35-.65-.35-1 0-.75.55-1.3 1.4-1.3h1.85c2.45 0 4.15-1.65 4.15-4.1 0-3.95-3.8-7-8.55-7z"
        fill="#f6d5a8"
        stroke="#9333ea"
        strokeWidth="1.55"
        strokeLinejoin="round"
      />
      <path
        d="M5.4 11.6c0-3.2 2.4-5.7 5.8-6"
        stroke="#ffffff"
        strokeWidth="1.3"
        strokeLinecap="round"
        opacity="0.65"
      />
      <circle cx="6.8" cy="11.2" r="1.45" fill="#ef4444" />
      <circle cx="8.9" cy="7.5" r="1.45" fill="#f59e0b" />
      <circle cx="13.1" cy="6.9" r="1.45" fill="#22c55e" />
      <circle cx="16.5" cy="9.4" r="1.45" fill="#3b82f6" />
      <circle cx="8.5" cy="15.3" r="1.4" fill="#a855f7" />
      <path d="M15.6 18.8l4.5-4.5" stroke="#b45309" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M19.8 14.6l1.3-1.3" stroke="#e2e8f0" strokeWidth="2.2" strokeLinecap="round" />
      <path
        d="M14.1 20.3c.45-1.2 1.25-1.9 2.35-1.8.1 1.1-.6 1.9-1.8 2.35-.45.15-.7-.1-.55-.55z"
        fill="#ec4899"
      />
    </svg>
  )
}

function CollapseChevronSvg() {
  return <ChevronLeft size={16} strokeWidth={2.4} aria-hidden="true" />
}

function renderTabIcon(id: ToolboxTabId, size: number) {
  if (id === 'build') return <PuzzleTabSvg size={size} />
  if (id === 'notes') return <NotesTabSvg size={size} />
  if (id === 'instruments') return <InstrumentsTabSvg size={size} />
  return <DecorTabSvg size={size} />
}

/**
 * Option A Canva/Figma 4-Icon Vertical Rail (`64px`, always visible on desktop) +
 * Crisp Pure-White Push Drawer (`236px`, total open `300px`, slide-over `<=900px`).
 * 4 strictly separated groups: `Khung` | `Nốt` | `Nhạc cụ` | `Trang trí`.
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
      aria-label="Thanh công cụ sáng tác"
    >
      <div className="tbx-card">
        {/* Flush-left Luminous Porcelain Vertical Icon Rail */}
        <nav className="tbx-rail-col" aria-label="Nhóm công cụ">
          <div className="tbx-rail-inner">
            {TAB_ITEMS.map((item) => {
              const active = openTab === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`tbx-rail-btn tbx-tab-${item.id}`}
                  data-tbx-tab={item.id}
                  data-active={active ? 'true' : undefined}
                  aria-label={item.label}
                  aria-expanded={active}
                  title={item.title}
                  onClick={() => handleTabClick(item.id)}
                >
                  <span className="tbx-rail-icon" aria-hidden="true">
                    {renderTabIcon(item.id, 24)}
                  </span>
                  <span className="tbx-rail-label">{item.label}</span>
                </button>
              )
            })}
          </div>
        </nav>

        {/* Crisp Pure-White 236px Push Drawer */}
        {openTab !== null && (
          <div
            className="tbx-flyout"
            data-flyout={openTab}
            role="region"
            aria-label={activeMeta?.title ?? 'Ngăn công cụ'}
          >
            <div className="tbx-drawer-head">
              <span className="tbx-drawer-title">
                <span className="tbx-drawer-icon" aria-hidden="true">
                  {renderTabIcon(openTab, 20)}
                </span>
                <span>{activeMeta?.drawerTitle}</span>
              </span>
              <button
                type="button"
                className="tbx-collapse-btn"
                aria-label="Thu gọn ngăn công cụ"
                title="Thu gọn"
                onClick={() => {
                  onOpenTab(null)
                  setDecorTool({ mode: 'off' })
                  onMobileClose?.()
                }}
              >
                <CollapseChevronSvg />
              </button>
            </div>

            <div className="tbx-flyout-body">
              {openTab === 'build' && <BuildTab />}

              {openTab === 'notes' && <NotesTab />}

              {openTab === 'instruments' && <InstrumentsTab />}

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

                  <div className="tbx-lyrics-card">
                    <DecorPalette />
                  </div>
                </div>
              )}
            </div>

            {/* Cheerful Semi-3D Bé Nốt Companion Card (Lingora spirit — zero wasted white tail!) */}
            <div className="tbx-mascot-card" aria-hidden="true">
              <img
                src={ART.v10MascotNote}
                alt=""
                width={52}
                height={52}
                className="tbx-mascot-img"
                decoding="async"
              />
              <span className="tbx-mascot-bubble">{TAB_TIPS[openTab]}</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
