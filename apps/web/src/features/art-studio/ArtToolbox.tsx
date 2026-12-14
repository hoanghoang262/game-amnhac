import {
  BOOK_PAGE_HEIGHT,
  BOOK_PAGE_WIDTH,
  type BookBackdropId,
  type BookBrushKind,
  type BookShapeKind,
  type DecorStickerKind,
} from '@vonhac/contracts'
import { addBookSticker, clearBookPage, setBookPageBackdrop } from '@vonhac/core'
import { apply, commit, getEditor, useEditor } from '@/entities/score'
import { ART } from '@/shared/assets/art'
import { askConfirm } from '@/shared/lib/confirm'
import { showToast } from '@/shared/lib/toast'
import {
  ART_BACKDROP_CATALOG,
  ART_BRUSH_CATALOG,
  ART_COLOR_SWATCHES,
  ART_FILL_SWATCHES,
  ART_SHAPE_CATALOG,
  ART_STICKER_CATALOG,
  type ArtTabId,
  nextArtItemId,
  setArtSelection,
  setArtState,
  setOpenArtTab,
  useArtStudio,
} from './store'
import './art-studio.css'

export interface ArtToolboxProps {
  pageId: string
  mobileOpen?: boolean
  onMobileClose?: () => void
}

interface ArtTabMeta {
  id: ArtTabId
  label: string
  drawerTitle: string
  title: string
}

const ART_TAB_ITEMS: readonly ArtTabMeta[] = [
  {
    id: 'brush',
    label: 'Bút & Cọ',
    drawerTitle: 'Bút & Cọ vẽ',
    title: 'Chọn bút mực, sáp màu, màu nước, bút phép thuật và bảng màu',
  },
  {
    id: 'shape',
    label: 'Hình chuẩn',
    drawerTitle: 'Hình chuẩn',
    title: 'Vẽ đường thẳng, hình tròn, hình chữ nhật, ngôi sao, trái tim, đám mây',
  },
  {
    id: 'sticker',
    label: 'Hình dán',
    drawerTitle: 'Hình dán',
    title: 'Chọn hình dán màu nước để đặt, xoay và phóng to trên trang vẽ',
  },
  {
    id: 'backdrop',
    label: 'Phông & Tẩy',
    drawerTitle: 'Phông & Tẩy',
    title: 'Chọn phông nền giấy vẽ, công cụ tẩy nét hoặc xoá trang vẽ',
  },
]

function BrushTabSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M17.8 3.6l2.6 2.6-9.8 9.8-3.4.8.8-3.4 9.8-9.8z"
        fill="#f97316"
        stroke="#9a3412"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M15.4 6l2.6 2.6" stroke="#fed7aa" strokeWidth="1.6" strokeLinecap="round" />
      <path
        d="M5.2 19.6c1.5-.3 2.5-1.1 2.9-2.2-.8-.6-1.9-.6-2.8.1-.7.6-.8 1.5-.1 2.1z"
        fill="#ec4899"
        stroke="#9d174d"
        strokeWidth="1.2"
      />
      <path
        d="M4.5 6.5l1.2 1.2M6.2 4.3l.4 1.5M3.3 8.8l1.5.3"
        stroke="#f59e0b"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

function ShapeTabSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="8.2" cy="8.2" r="4.4" fill="#38bdf8" stroke="#0369a1" strokeWidth="1.5" />
      <rect
        x="12.2"
        y="12.2"
        width="8"
        height="8"
        rx="2"
        fill="#fbbf24"
        stroke="#b45309"
        strokeWidth="1.5"
      />
      <path
        d="M16.8 3.4l1.1 2.2 2.4.35-1.75 1.7.42 2.4-2.17-1.15-2.17 1.15.42-2.4-1.75-1.7 2.4-.35 1.1-2.2z"
        fill="#fb7185"
        stroke="#be123c"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function StickerTabSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3.2l2.45 5.1 5.65.8-4.1 4 .97 5.62L12 16.05l-4.97 2.67.97-5.62-4.1-4 5.65-.8L12 3.2z"
        fill="#fde047"
        stroke="#ca8a04"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="10.2" cy="11.2" r="0.95" fill="#713f12" />
      <circle cx="13.8" cy="11.2" r="0.95" fill="#713f12" />
      <path
        d="M10.4 13.4c.55.55 2.65.55 3.2 0"
        stroke="#713f12"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  )
}

function BackdropTabSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect
        x="3.2"
        y="4.2"
        width="17.6"
        height="15.6"
        rx="3"
        fill="#ecfdf5"
        stroke="#047857"
        strokeWidth="1.5"
      />
      <circle cx="8.5" cy="9.2" r="2.1" fill="#fbbf24" />
      <path
        d="M4.2 17.4l4.8-5.2 3.4 3.4 2.8-2.6 4.6 4.4v1.4H4.2v-1.4z"
        fill="#34d399"
        stroke="#059669"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function CollapseChevronSvg() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M12.5 5.5L8 10l4.5 4.5"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function BrushPreviewSvg({ kind, color }: { kind: BookBrushKind; color: string }) {
  if (kind === 'pen') {
    return (
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
        <path d="M4 19c4-6 8-10 18-12" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
      </svg>
    )
  }
  if (kind === 'crayon') {
    return (
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
        <path
          d="M4 19c5-6 9-9 18-12"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeOpacity="0.82"
        />
        <path
          d="M4 19c5-6 9-9 18-12"
          stroke="#ffffff"
          strokeWidth="1.6"
          strokeDasharray="2 3"
          strokeLinecap="round"
          strokeOpacity="0.5"
        />
      </svg>
    )
  }
  if (kind === 'watercolor') {
    return (
      <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
        <path
          d="M4 18c4-5 10-8 18-10"
          stroke={color}
          strokeWidth="9"
          strokeLinecap="round"
          strokeOpacity="0.24"
        />
        <path
          d="M4 18c4-5 10-8 18-10"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeOpacity="0.58"
        />
      </svg>
    )
  }
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
      <path
        d="M4 19c5-5 10-9 18-12"
        stroke={color}
        strokeWidth="4"
        strokeLinecap="round"
        strokeOpacity="0.88"
      />
      <path d="M10 8l1-2.5L12 8l2.5 1-2.5 1-1 2.5L10 10 7.5 9 10 8z" fill="#f59e0b" />
      <path d="M18 15l.7-1.8.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" fill="#ec4899" />
    </svg>
  )
}

function ShapePreviewSvg({
  kind,
  color,
  fill,
}: {
  kind: BookShapeKind
  color: string
  fill: string | null
}) {
  const f = fill ?? 'none'
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" fill="none" aria-hidden="true">
      {kind === 'line' && (
        <path d="M5 20L21 6" stroke={color} strokeWidth="2.6" strokeLinecap="round" />
      )}
      {kind === 'circle' && (
        <circle cx="13" cy="13" r="8" fill={f} stroke={color} strokeWidth="2.2" />
      )}
      {kind === 'rect' && (
        <rect
          x="4.5"
          y="6.5"
          width="17"
          height="13"
          rx="2.5"
          fill={f}
          stroke={color}
          strokeWidth="2.2"
        />
      )}
      {kind === 'star' && (
        <path
          d="M13 4l2.7 5.5 6.1.9-4.4 4.3 1 6.1L13 17.9 7.6 20.8l1-6.1-4.4-4.3 6.1-.9L13 4z"
          fill={f}
          stroke={color}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      {kind === 'heart' && (
        <path
          d="M13 21.5C6.5 16.8 4 12.6 4 9.2 4 6.5 6.2 4.5 8.8 4.5c1.7 0 3.2.9 4.2 2.4 1-1.5 2.5-2.4 4.2-2.4 2.6 0 4.8 2 4.8 4.7 0 3.4-2.5 7.6-9 12.3z"
          fill={f}
          stroke={color}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      {kind === 'cloud' && (
        <path
          d="M7.5 19.5c-2.5 0-4.2-1.8-4.2-4 0-1.9 1.3-3.4 3.1-3.8.5-2.8 3-4.9 6-4.9 2.7 0 5 1.7 5.8 4.1 2.2.3 3.9 2.1 3.9 4.3 0 2.4-1.9 4.3-4.4 4.3H7.5z"
          fill={f}
          stroke={color}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
    </svg>
  )
}

function EraserSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M15.2 4.8l4.8 4.8a2 2 0 0 1 0 2.8l-6.4 6.4H7.4L4 15.4a2 2 0 0 1 0-2.8l8.4-7.8a2 2 0 0 1 2.8 0z"
        fill="#fda4af"
        stroke="#9f1239"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M9.6 10.4l4.8 4.8" stroke="#9f1239" strokeWidth="1.5" />
      <path d="M4 20h16" stroke="#7c6b5b" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

function SelectCursorSvg() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5.5 4.2l13.2 7.2-5.4 1.6-2.4 5.4-5.4-14.2z"
        fill="#38bdf8"
        stroke="#0369a1"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function TrashSvg() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5 7h14M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M7 7l1 12a1.5 1.5 0 0 0 1.5 1.4h5a1.5 1.5 0 0 0 1.5-1.4L17 7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function renderArtTabIcon(id: ArtTabId, size: number) {
  if (id === 'brush') return <BrushTabSvg size={size} />
  if (id === 'shape') return <ShapeTabSvg size={size} />
  if (id === 'sticker') return <StickerTabSvg size={size} />
  return <BackdropTabSvg size={size} />
}

/**
 * Matching Option A Left-Rail Art Toolbox (`64px` ivory rail + `236px` crisp white push drawer)
 * with 4 strictly separated Art tabs: `Bút & Cọ` | `Hình chuẩn` | `Hình dán` | `Phông & Tẩy`.
 */
export function ArtToolbox({ pageId, mobileOpen = false, onMobileClose }: ArtToolboxProps) {
  const art = useArtStudio()
  const page = useEditor((s) => s.score.bookPages.find((p) => p.id === pageId))

  const handleTabClick = (id: ArtTabId) => {
    const next = art.openArtTab === id ? null : id
    setOpenArtTab(next)
    if (next === 'brush') setArtState({ mode: 'brush' })
    else if (next === 'shape') setArtState({ mode: 'shape' })
    else if (next === 'sticker') setArtState({ mode: 'sticker' })
  }

  const handlePlaceSticker = (kind: DecorStickerKind) => {
    const curPage = getEditor().score.bookPages.find((p) => p.id === pageId)
    if (!curPage) return
    const idx = curPage.stickers.length
    const offsetX = ((idx % 5) - 2) * 44
    const offsetY = ((Math.floor(idx / 5) % 3) - 1) * 42
    const id = nextArtItemId('sk')
    const res = addBookSticker(getEditor().score, pageId, {
      id,
      kind,
      x: Math.round(BOOK_PAGE_WIDTH / 2 + offsetX),
      y: Math.round(BOOK_PAGE_HEIGHT / 2 + offsetY),
      scale: 1,
      rot: 0,
    })
    if (!res.ok) {
      if (res.reason === 'limit') showToast('Trang vẽ đã đủ hình dán rồi!', 2200)
      return
    }
    commit(res.score)
    setArtState({ stickerKind: kind, mode: 'select' })
    setArtSelection({ kind: 'sticker', id })
  }

  const handleSelectBackdrop = (backdrop: BookBackdropId, label: string) => {
    if (apply(setBookPageBackdrop(getEditor().score, pageId, backdrop))) {
      showToast(`Đã đổi phông ${label}!`, 1800)
    }
  }

  const handleClearPage = async () => {
    const curPage = getEditor().score.bookPages.find((p) => p.id === pageId)
    if (!curPage) return
    if (
      curPage.strokes.length === 0 &&
      curPage.shapes.length === 0 &&
      curPage.stickers.length === 0
    ) {
      showToast('Trang vẽ đang trống rồi!', 1600)
      return
    }
    const confirmed = await askConfirm({
      title: 'Xoá toàn bộ nét vẽ, hình và hình dán trên trang này?',
      confirmLabel: 'Xoá trang vẽ',
      danger: true,
    })
    if (!confirmed) return
    if (apply(clearBookPage(getEditor().score, pageId))) {
      setArtSelection(null)
      showToast('Đã xoá sạch trang vẽ!', 1800)
    }
  }

  const activeMeta = ART_TAB_ITEMS.find((t) => t.id === art.openArtTab)

  return (
    <aside
      className="atbx-wrap"
      data-art-toolbox="true"
      data-open={art.openArtTab ? 'true' : 'false'}
      data-mobile-open={mobileOpen ? 'true' : 'false'}
      aria-label="Thanh công cụ vẽ trang sáng tạo"
    >
      {/* Flush-left 64px Warm-Ivory Vertical Icon Rail */}
      <nav className="atbx-rail-col" aria-label="Nhóm công cụ vẽ">
        <div className="atbx-rail-inner">
          {ART_TAB_ITEMS.map((item) => {
            const active = art.openArtTab === item.id
            return (
              <button
                key={item.id}
                type="button"
                className={`atbx-rail-btn atbx-tab-${item.id}`}
                data-art-tab={item.id}
                data-active={active ? 'true' : undefined}
                aria-label={item.label}
                aria-expanded={active}
                title={item.title}
                onClick={() => handleTabClick(item.id)}
              >
                <span className="atbx-rail-icon" aria-hidden="true">
                  {renderArtTabIcon(item.id, 24)}
                </span>
                <span className="atbx-rail-label">{item.label}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {/* Crisp Pure-White 236px Push Drawer */}
      {art.openArtTab !== null && (
        <div
          className="atbx-flyout"
          data-art-flyout={art.openArtTab}
          role="region"
          aria-label={activeMeta?.title ?? 'Ngăn công cụ vẽ'}
        >
          <div className="atbx-drawer-head">
            <span className="atbx-drawer-title">
              <span className="atbx-drawer-icon" aria-hidden="true">
                {renderArtTabIcon(art.openArtTab, 20)}
              </span>
              <span>{activeMeta?.drawerTitle}</span>
            </span>
            <button
              type="button"
              className="atbx-collapse-btn"
              aria-label="Thu gọn ngăn công cụ vẽ"
              title="Thu gọn"
              onClick={() => {
                setOpenArtTab(null)
                onMobileClose?.()
              }}
            >
              <CollapseChevronSvg />
            </button>
          </div>

          <div className="atbx-flyout-body">
            {art.openArtTab === 'brush' && (
              <div className="atbx-stack">
                <section className="atbx-sec" aria-label="Loại bút vẽ">
                  <div className="atbx-sec-label">Loại bút</div>
                  <div className="atbx-brush-grid" role="group" aria-label="Chọn loại bút">
                    {ART_BRUSH_CATALOG.map((b) => {
                      const active = art.mode === 'brush' && art.brush === b.id
                      return (
                        <button
                          key={b.id}
                          type="button"
                          className="atbx-card-btn"
                          data-art-brush={b.id}
                          aria-pressed={active}
                          title={b.desc}
                          onClick={() => setArtState({ mode: 'brush', brush: b.id })}
                        >
                          <BrushPreviewSvg kind={b.id} color={art.color} />
                          <span>{b.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </section>

                <section className="atbx-sec" aria-label="Bảng màu vẽ">
                  <div className="atbx-sec-label">Màu sắc</div>
                  <div className="atbx-swatch-grid" role="group" aria-label="Chọn màu bút">
                    {ART_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.color}
                        type="button"
                        className="atbx-swatch"
                        data-art-color={sw.color}
                        style={{ backgroundColor: sw.color }}
                        aria-label={sw.label}
                        title={sw.label}
                        aria-pressed={art.color === sw.color}
                        onClick={() => setArtState({ color: sw.color, mode: 'brush' })}
                      />
                    ))}
                  </div>
                </section>

                <section className="atbx-sec" aria-label="Cỡ nét vẽ">
                  <div className="atbx-sec-head-row">
                    <span className="atbx-sec-label">Cỡ nét</span>
                    <span className="atbx-sec-badge">{art.width}px</span>
                  </div>
                  <input
                    type="range"
                    className="atbx-slider"
                    aria-label="Cỡ nét vẽ"
                    min={3}
                    max={36}
                    step={1}
                    value={art.width}
                    onChange={(e) => setArtState({ width: Number(e.target.value), mode: 'brush' })}
                  />
                  <div className="atbx-width-presets" role="group" aria-label="Cỡ nét nhanh">
                    {[
                      { label: 'Nhỏ', width: 6 },
                      { label: 'Vừa', width: 12 },
                      { label: 'To', width: 22 },
                    ].map((preset) => (
                      <button
                        key={preset.width}
                        type="button"
                        className="atbx-chip-btn"
                        aria-pressed={art.width === preset.width}
                        onClick={() => setArtState({ width: preset.width, mode: 'brush' })}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {art.openArtTab === 'shape' && (
              <div className="atbx-stack">
                <section className="atbx-sec" aria-label="Hình học chuẩn">
                  <div className="atbx-sec-label">Kéo thả để vẽ hình</div>
                  <div className="atbx-shape-grid" role="group" aria-label="Chọn hình chuẩn">
                    {ART_SHAPE_CATALOG.map((sh) => {
                      const active = art.mode === 'shape' && art.shapeKind === sh.id
                      return (
                        <button
                          key={sh.id}
                          type="button"
                          className="atbx-card-btn"
                          data-art-shape-tool={sh.id}
                          aria-pressed={active}
                          onClick={() => setArtState({ mode: 'shape', shapeKind: sh.id })}
                        >
                          <ShapePreviewSvg kind={sh.id} color={art.color} fill={art.fillColor} />
                          <span>{sh.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </section>

                <section className="atbx-sec" aria-label="Màu viền hình">
                  <div className="atbx-sec-label">Màu viền</div>
                  <div className="atbx-swatch-grid" role="group" aria-label="Chọn màu viền hình">
                    {ART_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.color}
                        type="button"
                        className="atbx-swatch"
                        style={{ backgroundColor: sw.color }}
                        aria-label={`Viền ${sw.label}`}
                        title={sw.label}
                        aria-pressed={art.color === sw.color}
                        onClick={() => setArtState({ color: sw.color, mode: 'shape' })}
                      />
                    ))}
                  </div>
                </section>

                <section className="atbx-sec" aria-label="Màu tô bên trong">
                  <div className="atbx-sec-label">Màu tô nhẹ</div>
                  <div className="atbx-fill-row" role="group" aria-label="Chọn màu tô">
                    {ART_FILL_SWATCHES.map((sw) => (
                      <button
                        key={sw.label}
                        type="button"
                        className="atbx-fill-swatch"
                        data-none={sw.color === null ? 'true' : undefined}
                        style={sw.color ? { backgroundColor: sw.color } : undefined}
                        aria-label={sw.label}
                        title={sw.label}
                        aria-pressed={art.fillColor === sw.color}
                        onClick={() => setArtState({ fillColor: sw.color, mode: 'shape' })}
                      />
                    ))}
                  </div>
                </section>

                <section className="atbx-sec" aria-label="Độ dày viền">
                  <div className="atbx-sec-head-row">
                    <span className="atbx-sec-label">Độ dày viền</span>
                    <span className="atbx-sec-badge">{Math.min(20, art.width)}px</span>
                  </div>
                  <input
                    type="range"
                    className="atbx-slider"
                    aria-label="Độ dày viền hình"
                    min={2}
                    max={20}
                    step={1}
                    value={Math.min(20, art.width)}
                    onChange={(e) => setArtState({ width: Number(e.target.value), mode: 'shape' })}
                  />
                </section>
              </div>
            )}

            {art.openArtTab === 'sticker' && (
              <div className="atbx-stack">
                <section className="atbx-sec" aria-label="Kho hình dán màu nước">
                  <div className="atbx-sec-label">Chạm để dán lên tranh</div>
                  <div className="atbx-sticker-grid" role="group" aria-label="Chọn hình dán">
                    {ART_STICKER_CATALOG.map((item) => (
                      <button
                        key={item.kind}
                        type="button"
                        className="atbx-sticker-tile"
                        data-art-sticker-pick={item.kind}
                        aria-label={`Dán ${item.label}`}
                        title={`Dán ${item.label}`}
                        onClick={() => handlePlaceSticker(item.kind)}
                      >
                        <img
                          src={ART.stickers[item.kind]}
                          alt=""
                          width={40}
                          height={40}
                          draggable={false}
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </button>
                    ))}
                  </div>
                </section>
              </div>
            )}

            {art.openArtTab === 'backdrop' && (
              <div className="atbx-stack">
                <section className="atbx-sec" aria-label="Phông nền trang vẽ">
                  <div className="atbx-sec-label">Phông nền trang</div>
                  <div className="atbx-backdrop-grid" role="group" aria-label="Chọn phông nền">
                    {ART_BACKDROP_CATALOG.map((bd) => {
                      const active = (page?.backdrop ?? 'cream') === bd.id
                      return (
                        <button
                          key={bd.id}
                          type="button"
                          className="atbx-backdrop-card"
                          data-art-backdrop={bd.id}
                          aria-pressed={active}
                          title={bd.desc}
                          onClick={() => handleSelectBackdrop(bd.id, bd.label)}
                        >
                          <span className={`atbx-bd-thumb atbx-bd-${bd.id}`} aria-hidden="true" />
                          <span>{bd.label}</span>
                        </button>
                      )
                    })}
                  </div>
                </section>

                <section className="atbx-sec" aria-label="Công cụ tẩy và chọn">
                  <div className="atbx-sec-label">Tẩy & Chỉnh sửa</div>
                  <div className="atbx-action-col">
                    <button
                      type="button"
                      className="atbx-tool-row-btn"
                      data-art-mode-btn="eraser"
                      aria-pressed={art.mode === 'eraser'}
                      onClick={() =>
                        setArtState({ mode: art.mode === 'eraser' ? 'brush' : 'eraser' })
                      }
                    >
                      <EraserSvg />
                      <span>Tẩy nét & hình</span>
                    </button>
                    <button
                      type="button"
                      className="atbx-tool-row-btn"
                      data-art-mode-btn="select"
                      aria-pressed={art.mode === 'select'}
                      onClick={() =>
                        setArtState({ mode: art.mode === 'select' ? 'brush' : 'select' })
                      }
                    >
                      <SelectCursorSvg />
                      <span>Chọn & di chuyển</span>
                    </button>
                    <button
                      type="button"
                      className="atbx-danger-btn"
                      data-art-clear-page="true"
                      onClick={() => void handleClearPage()}
                    >
                      <TrashSvg />
                      <span>Xoá trang vẽ</span>
                    </button>
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>
      )}
    </aside>
  )
}
