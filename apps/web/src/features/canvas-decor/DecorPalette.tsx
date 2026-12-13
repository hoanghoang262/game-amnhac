import type { DecorTheme } from '@vonhac/contracts'
import { clearDecorStrokes, setDecorTheme } from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { commit, getEditor, subscribeEditor } from '@/entities/score'
import { askConfirm } from '@/shared/lib/confirm'
import { showToast } from '@/shared/lib/toast'
import { Icon } from '@/shared/ui'
import { STICKER_CATALOG, StickerArt } from './stickers'
import {
  BRUSH_WIDTHS,
  DECOR_THEME_CARDS,
  type DecorMode,
  setDecorTool,
  useDecorTool,
  WATERCOLOR_SWATCHES,
} from './store'
import './canvas-decor.css'

export interface DecorPaletteProps {
  className?: string
}

const MODES: readonly {
  id: DecorMode
  label: string
  icon: 'not-nhac' | 've' | 'tay' | 'hinh-dan'
}[] = [
  { id: 'off', label: 'Chọn nốt', icon: 'not-nhac' },
  { id: 'draw', label: 'Bút màu', icon: 've' },
  { id: 'erase', label: 'Tẩy nét', icon: 'tay' },
  { id: 'sticker', label: 'Hình dán', icon: 'hinh-dan' },
]

/**
 * Tab 3 Toolbox panel for personalizing & decorating the sheet:
 * pen/eraser/sticker toggle, 8 watercolor swatches, 3 brush widths, 12-sticker visual grid,
 * clear-drawings confirm action, and 3 theme cards (`Đồng cỏ`, `Lễ hội`, `Giấy sạch`).
 */
export function DecorPalette({ className }: DecorPaletteProps) {
  const tool = useDecorTool()
  const decor = useSyncExternalStore(
    subscribeEditor,
    () => getEditor().score.decor,
    () => getEditor().score.decor,
  )

  const handleClearDrawings = async () => {
    if (getEditor().score.decor.strokes.length === 0) return
    const ok = await askConfirm({
      icon: '🎨',
      title: 'Xoá hết nét vẽ màu nước?',
      confirmLabel: 'Xoá tranh',
      danger: true,
    })
    if (!ok) return
    commit(clearDecorStrokes(getEditor().score))
    showToast('Đã xoá nét vẽ!', 1800)
  }

  const handleSelectTheme = (theme: DecorTheme, label: string) => {
    commit(setDecorTheme(getEditor().score, theme))
    showToast(`Đã đổi phông nền ${label}!`, 1800)
  }

  return (
    <div className={className ? `cd-palette ${className}` : 'cd-palette'}>
      <section className="cd-section" aria-label="Công cụ vẽ và hình dán">
        <div className="cd-section-title">
          <span>Bút vẽ &amp; Hình dán</span>
        </div>
        <div className="cd-mode-row" role="group" aria-label="Chế độ trang trí">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              className="cd-mode-btn"
              data-mode={m.id}
              aria-pressed={tool.mode === m.id}
              onClick={() => setDecorTool({ mode: m.id })}
            >
              <Icon name={m.icon} size={20} />
              <span>{m.label}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="cd-section" aria-label="Bảng màu nước">
        <div className="cd-section-title">
          <span>Màu nước</span>
        </div>
        <div className="cd-swatch-grid" role="group" aria-label="Chọn màu vẽ">
          {WATERCOLOR_SWATCHES.map((sw) => (
            <button
              key={sw.color}
              type="button"
              className="cd-swatch"
              style={{ backgroundColor: sw.color }}
              aria-label={sw.label}
              title={sw.label}
              aria-pressed={tool.color === sw.color}
              onClick={() =>
                setDecorTool({
                  color: sw.color,
                  mode: tool.mode === 'draw' ? 'draw' : 'draw',
                })
              }
            />
          ))}
        </div>
      </section>

      <section className="cd-section" aria-label="Cỡ nét vẽ">
        <div className="cd-section-title">
          <span>Cỡ nét</span>
        </div>
        <div className="cd-width-row" role="group" aria-label="Chọn cỡ nét">
          {BRUSH_WIDTHS.map((b) => (
            <button
              key={b.width}
              type="button"
              className="cd-width-btn"
              data-width={b.width}
              aria-pressed={tool.width === b.width}
              onClick={() => setDecorTool({ width: b.width, mode: 'draw' })}
            >
              <span
                className="cd-width-dot"
                style={{
                  width: `${Math.min(16, Math.max(6, Math.round(b.width * 0.65)))}px`,
                  height: `${Math.min(16, Math.max(6, Math.round(b.width * 0.65)))}px`,
                  backgroundColor: tool.color,
                }}
                aria-hidden="true"
              />
              <span>{b.label}</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          className="cd-clear-btn"
          disabled={decor.strokes.length === 0}
          onClick={() => void handleClearDrawings()}
        >
          <Icon name="xoa" size={16} />
          <span>Xoá tranh ({decor.strokes.length})</span>
        </button>
      </section>

      <section className="cd-section" aria-label="Kho hình dán">
        <div className="cd-section-title">
          <span>Hình dán trang trí</span>
        </div>
        <div className="cd-sticker-grid" role="group" aria-label="Chọn hình dán">
          {STICKER_CATALOG.map((item) => (
            <button
              key={item.kind}
              type="button"
              className="cd-sticker-tile"
              data-sticker={item.kind}
              title={item.label}
              aria-label={item.label}
              aria-pressed={tool.mode === 'sticker' && tool.stickerKind === item.kind}
              onClick={() => setDecorTool({ mode: 'sticker', stickerKind: item.kind })}
            >
              <StickerArt kind={item.kind} size={32} />
            </button>
          ))}
        </div>
      </section>

      <section className="cd-section" aria-label="Phông nền vở nhạc">
        <div className="cd-section-title">
          <span>Phông nền</span>
        </div>
        <div className="cd-theme-grid" role="group" aria-label="Chọn phông nền">
          {DECOR_THEME_CARDS.map((card) => (
            <button
              key={card.id}
              type="button"
              className="cd-theme-card"
              data-theme-card={card.id}
              title={card.desc}
              aria-pressed={decor.theme === card.id}
              onClick={() => handleSelectTheme(card.id, card.label)}
            >
              <span className="cd-theme-preview" data-theme={card.id} aria-hidden="true" />
              <span>{card.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  )
}
