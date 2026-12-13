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
  { id: 'off', label: 'Tắt', icon: 'not-nhac' },
  { id: 'draw', label: 'Bút vẽ', icon: 've' },
  { id: 'erase', label: 'Tẩy', icon: 'tay' },
  { id: 'sticker', label: 'Sticker', icon: 'hinh-dan' },
]

/**
 * Calm Progressive-Disclosure Decor Palette:
 * Shows 3 mode pills (`Bút vẽ` | `Tẩy` | `Sticker`); clicking an active pill returns to note mode.
 * Swatches & brush widths appear ONLY when `Bút vẽ` is active; watercolour stickers appear ONLY
 * when `Sticker` is active. 3 Paper Theme cards sit cleanly at the bottom.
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
        <div className="cd-mode-row" role="group" aria-label="Chế độ trang trí">
          {MODES.map((m) => {
            const active = tool.mode === m.id
            return (
              <button
                key={m.id}
                type="button"
                className="cd-mode-btn"
                data-mode={m.id}
                aria-pressed={active}
                onClick={() =>
                  setDecorTool({ mode: m.id === 'off' ? 'off' : active ? 'off' : m.id })
                }
              >
                <Icon name={m.icon} size={18} />
                <span>{m.label}</span>
              </button>
            )
          })}
        </div>
      </section>

      {tool.mode === 'draw' && (
        <>
          <section className="cd-section" aria-label="Bảng màu nước">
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
                  onClick={() => setDecorTool({ color: sw.color, mode: 'draw' })}
                />
              ))}
            </div>
          </section>

          <section className="cd-section" aria-label="Cỡ nét vẽ">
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
            {decor.strokes.length > 0 && (
              <button
                type="button"
                className="cd-clear-btn"
                onClick={() => void handleClearDrawings()}
              >
                <Icon name="xoa" size={16} />
                <span>Xoá tranh ({decor.strokes.length})</span>
              </button>
            )}
          </section>
        </>
      )}

      {tool.mode === 'erase' && decor.strokes.length > 0 && (
        <button type="button" className="cd-clear-btn" onClick={() => void handleClearDrawings()}>
          <Icon name="xoa" size={16} />
          <span>Xoá hết nét vẽ ({decor.strokes.length})</span>
        </button>
      )}

      {tool.mode === 'sticker' && (
        <section className="cd-section" aria-label="Kho hình dán">
          <div className="cd-sticker-grid" role="group" aria-label="Chọn hình dán">
            {STICKER_CATALOG.map((item) => (
              <button
                key={item.kind}
                type="button"
                className="cd-sticker-tile"
                data-sticker={item.kind}
                title={item.label}
                aria-label={item.label}
                aria-pressed={tool.stickerKind === item.kind}
                onClick={() => setDecorTool({ mode: 'sticker', stickerKind: item.kind })}
              >
                <StickerArt kind={item.kind} size={34} />
              </button>
            ))}
          </div>
        </section>
      )}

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
