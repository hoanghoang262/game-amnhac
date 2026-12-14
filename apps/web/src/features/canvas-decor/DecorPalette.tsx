import type { DecorTheme } from '@vonhac/contracts'
import { setDecorTheme } from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { commit, getEditor, subscribeEditor } from '@/entities/score'
import { showToast } from '@/shared/lib/toast'
import { DECOR_THEME_CARDS } from './store'
import './canvas-decor.css'

export interface DecorPaletteProps {
  className?: string
}

/**
 * Clean Background Theme Picker (`Phông nền`) for `Trang Nhạc`:
 * Drawing & stickers belong strictly to `Trang Vẽ` so music staves stay 100% uncluttered.
 */
export function DecorPalette({ className }: DecorPaletteProps) {
  const decor = useSyncExternalStore(
    subscribeEditor,
    () => getEditor().score.decor,
    () => getEditor().score.decor,
  )

  const handleSelectTheme = (theme: DecorTheme, label: string) => {
    commit(setDecorTheme(getEditor().score, theme))
    showToast(`Đã đổi phông nền ${label}!`, 1800)
  }

  return (
    <div className={className ? `cd-palette ${className}` : 'cd-palette'}>
      <section className="cd-section" aria-label="Phông nền vở nhạc">
        <div className="cd-section-title">
          <span>Phông nền sống động</span>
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
