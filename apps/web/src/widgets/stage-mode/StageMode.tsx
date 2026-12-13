import { MAX_SCORE_BPM, MIN_SCORE_BPM } from '@vonhac/contracts'
import { setBpm } from '@vonhac/core'
import { type ReactNode, useEffect } from 'react'
import { commit, getEditor, useEditor } from '@/entities/score'
import { setLiveBpm, setLoop, togglePlay, usePlayback } from '@/features/playback'
import logo128 from '@/shared/assets/brand/logo-128.webp'
import { Icon } from '@/shared/ui'
import './stage-mode.css'

export interface StageModeProps {
  open: boolean
  dark: boolean
  onToggleDark: () => void
  page: number
  pages: number
  onPage: (next: number) => void
  onClose: () => void
  scoreSlot: ReactNode
  pianoSlot: ReactNode
}

/**
 * Full-Viewport Stage / TV Presentation Overlay (`Trình chiếu`):
 * Hides chrome, displays paginated large-legibility systems (`←/→` / `PageUp/PageDown` clicker nav),
 * optional `Phòng tối` dark charcoal mode for dim projectors, and a bottom floating transport pill
 * with the slim 26px synchronized rainbow key strip.
 */
export function StageMode({
  open,
  dark,
  onToggleDark,
  page,
  pages,
  onPage,
  onClose,
  scoreSlot,
  pianoSlot,
}: StageModeProps) {
  const title = useEditor((s) => s.score.title)
  const bpm = useEditor((s) => s.score.bpm)
  const playing = usePlayback((p) => p.playing)
  const loop = usePlayback((p) => p.loop)

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault()
        onPage(Math.min(pages - 1, page + 1))
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault()
        onPage(Math.max(0, page - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, page, pages, onPage, onClose])

  if (!open) return null

  const onTempo = (nextBpm: number) => {
    commit(setBpm(getEditor().score, nextBpm), { history: false })
    setLiveBpm(nextBpm)
  }

  return (
    <div
      className="stage-overlay"
      data-dark={dark ? 'true' : 'false'}
      role="dialog"
      aria-modal="true"
      aria-label={`Trình chiếu: ${title || 'Bài hát mới'}`}
    >
      <div className="stage-top-bar">
        <div className="stage-brand">
          <img
            className="stage-logo"
            src={logo128}
            alt="Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy"
            width={32}
            height={32}
          />
          <div className="stage-title-group">
            <span className="stage-title">{title || 'Bài hát mới'}</span>
            <span className="stage-subtitle">
              Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy
            </span>
          </div>
        </div>
        <div className="stage-top-pill">
          <button
            type="button"
            className="stage-pill-btn"
            aria-pressed={dark}
            onClick={onToggleDark}
          >
            <Icon name="phong-toi" size={18} />
            <span>Phòng tối</span>
          </button>

          {pages > 1 && (
            <div className="stage-pager">
              <button
                type="button"
                className="stage-pill-icon"
                aria-label="Trang trước"
                disabled={page <= 0}
                onClick={() => onPage(Math.max(0, page - 1))}
              >
                ◀
              </button>
              <span className="stage-page-num">
                Trang {page + 1}/{pages}
              </span>
              <button
                type="button"
                className="stage-pill-icon"
                aria-label="Trang sau"
                disabled={page >= pages - 1}
                onClick={() => onPage(Math.min(pages - 1, page + 1))}
              >
                ▶
              </button>
            </div>
          )}

          <button type="button" className="stage-pill-btn stage-exit-btn" onClick={onClose}>
            <Icon name="dong" size={18} />
            <span>Thoát</span>
          </button>
        </div>
      </div>

      <div className="stage-body">{scoreSlot}</div>

      <div className="stage-bottom">
        <div className="stage-piano-slim">{pianoSlot}</div>
        <div className="stage-transport-pill">
          <button
            type="button"
            className="stage-play-btn play-btn"
            data-playing={playing ? 'true' : 'false'}
            aria-label={playing ? 'Dừng' : 'Phát'}
            onClick={togglePlay}
          >
            <Icon name={playing ? 'dung' : 'phat'} size={22} />
            <span>{playing ? 'Dừng' : 'Phát'}</span>
          </button>
          <div className="stage-tempo">
            <Icon name="toc-do" size={18} />
            <input
              type="range"
              className="tempo-slider"
              aria-label="Tốc độ trình chiếu"
              min={MIN_SCORE_BPM}
              max={MAX_SCORE_BPM}
              step={2}
              value={bpm}
              onChange={(e) => onTempo(Number(e.target.value))}
            />
            <span className="bpm">{bpm}</span>
          </div>
          <button
            type="button"
            className="stage-loop-btn"
            aria-label="Lặp lại"
            aria-pressed={loop}
            onClick={() => setLoop(!loop)}
          >
            <Icon name="lap-lai" size={18} />
          </button>
        </div>
      </div>
    </div>
  )
}
