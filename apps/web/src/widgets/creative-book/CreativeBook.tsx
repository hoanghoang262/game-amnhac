import { MAX_BOOK_PAGES } from '@vonhac/contracts'
import { addBookPage, removeBookPage, renameBookPage } from '@vonhac/core'
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import { apply, commit, getEditor, useEditor } from '@/entities/score'
import {
  clearFlipAnim,
  ensureArtHistorySync,
  setActiveBookPage,
  setSpreadMode,
  useArtStudio,
} from '@/features/art-studio'
import { askConfirm } from '@/shared/lib/confirm'
import { showToast } from '@/shared/lib/toast'
import { ArtStudioCanvas } from './ArtStudioCanvas'
import { playPageFlipSound } from './pageFlipSound'
import './creative-book.css'

export interface CreativeBookProps {
  /** Mounted music sheet (`<ScoreView />`), kept alive while viewing Art pages (`A1`). */
  musicSlot: ReactNode
  /** Ref forwarded to the active `<ArtStudioCanvas>` SVG for PNG export. */
  artSvgRef?: RefObject<SVGSVGElement | null>
}

function MusicPageIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M8 14.5V5.2l8-1.7v9.3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="6" cy="14.8" r="2.2" fill="currentColor" />
      <circle cx="14" cy="13.2" r="2.2" fill="currentColor" />
    </svg>
  )
}

function ArtPageIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 2.8C5.9 2.8 2.8 5.9 2.8 9.9c0 3.7 2.8 6.6 6.6 6.6 1.2 0 2.1-.7 2.1-1.6 0-.5-.2-.8-.4-1.1-.2-.3-.3-.5-.3-.8 0-.6.5-1 1.2-1h1.4c2 0 3.4-1.3 3.4-3.3 0-3.3-3.1-5.9-6.8-5.9z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="6.7" cy="9.2" r="1.1" fill="currentColor" />
      <circle cx="9.2" cy="6.6" r="1.1" fill="currentColor" />
      <circle cx="12.7" cy="7.5" r="1.1" fill="currentColor" />
    </svg>
  )
}

function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </svg>
  )
}

function SpreadBookIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path
        d="M10 4.8C8.3 3.8 5.5 3.6 2.8 4.4v10.8c2.7-.8 5.5-.6 7.2.4 1.7-1 4.5-1.2 7.2-.4V4.4c-2.7-.8-5.5-.6-7.2.4z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M10 4.8v10.8" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function CloseSmallIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 14 14" fill="none" aria-hidden="true">
      <path
        d="M3.5 3.5l7 7M10.5 3.5l-7 7"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function PencilSmallIcon() {
  return (
    <svg width="11" height="11" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M11.4 2.6l2 2-7.6 7.6-2.6.6.6-2.6 7.6-7.6z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function useDesktopSpreadCapable(): boolean {
  const [ok, setOk] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true,
  )
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => setOk(mq.matches)
    onChange()
    mq.addEventListener?.('change', onChange)
    return () => mq.removeEventListener?.('change', onChange)
  }, [])
  return ok
}

/**
 * Interactive 3D Creative Flipbook wrapping the live Music sheet (`musicSlot`, ALWAYS kept mounted
 * per `A1`) and up to 8 Euclidean `1200x760` Art pages (`ArtStudioCanvas`), with top page ribbon,
 * curled bottom-right flip corner, GPU `rotateY` turning leaf, synthesized paper-rustle sound,
 * `M6` single-owner `[data-art-page-active]` flag, `M7` undo-reveals sync, and desktop 2-page spread.
 */
export function CreativeBook({ musicSlot, artSvgRef }: CreativeBookProps) {
  const bookPages = useEditor((s) => s.score.bookPages)
  const art = useArtStudio()
  const desktopSpreadOk = useDesktopSpreadCapable()

  const musicPaneRef = useRef<HTMLDivElement | null>(null)
  const artPaneRef = useRef<HTMLDivElement | null>(null)
  const renameInputRef = useRef<HTMLInputElement | null>(null)

  const [hasVisitedArt, setHasVisitedArt] = useState(false)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')

  useEffect(() => {
    if (renamingId) renameInputRef.current?.focus()
  }, [renamingId])

  // Start M7 undo-reveals + song-load reset observer once
  useEffect(() => {
    ensureArtHistorySync()
  }, [])

  // Auto-exit desktop spread mode if viewport shrinks below 1024px
  useEffect(() => {
    if (!desktopSpreadOk && art.spreadMode) {
      setSpreadMode(false)
    }
  }, [desktopSpreadOk, art.spreadMode])

  const effectiveSpread = art.spreadMode && desktopSpreadOk && bookPages.length > 0
  const isArtSinglePage =
    art.activePage !== 'music' && !effectiveSpread && bookPages.some((p) => p.id === art.activePage)

  const resolvedArtPageId = effectiveSpread
    ? art.spreadArtPageId && bookPages.some((p) => p.id === art.spreadArtPageId)
      ? art.spreadArtPageId
      : (bookPages[0]?.id ?? null)
    : isArtSinglePage
      ? art.activePage
      : art.spreadArtPageId && bookPages.some((p) => p.id === art.spreadArtPageId)
        ? art.spreadArtPageId
        : (bookPages[0]?.id ?? null)

  // Lazy-mount ArtStudioCanvas on first visit to an Art page, then keep mounted while bookPages exist
  useEffect(() => {
    if ((isArtSinglePage || effectiveSpread) && !hasVisitedArt) {
      setHasVisitedArt(true)
    } else if (bookPages.length === 0 && hasVisitedArt) {
      setHasVisitedArt(false)
    }
  }, [isArtSinglePage, effectiveSpread, bookPages.length, hasVisitedArt])

  // Apply DOM `inert` property reliably on hidden panes (A1 keep-mounted invariant)
  useEffect(() => {
    const musicEl = musicPaneRef.current as (HTMLDivElement & { inert: boolean }) | null
    if (musicEl) musicEl.inert = isArtSinglePage
    const artEl = artPaneRef.current as (HTMLDivElement & { inert: boolean }) | null
    if (artEl) artEl.inert = !isArtSinglePage && !effectiveSpread
  }, [isArtSinglePage, effectiveSpread])

  // Safety timeout to clear turning leaf even if CSS animationend is skipped
  useEffect(() => {
    const anim = art.flipAnim
    if (!anim) return
    const timer = setTimeout(() => clearFlipAnim(anim.seq), 420)
    return () => clearTimeout(timer)
  }, [art.flipAnim])

  const flipTo = (target: 'music' | string, dir?: 'next' | 'prev') => {
    const resolvedDir =
      dir ?? (target === 'music' ? 'prev' : art.activePage === 'music' ? 'next' : 'next')
    if (target !== art.activePage || art.spreadMode) {
      playPageFlipSound(resolvedDir)
    }
    setActiveBookPage(target, { animate: true, dir: resolvedDir })
  }

  const handleAddArtPage = () => {
    const res = addBookPage(getEditor().score)
    if (!res.ok) {
      if (res.reason === 'limit') showToast(`Mỗi vở có tối đa ${MAX_BOOK_PAGES} trang vẽ!`, 2200)
      return
    }
    commit(res.score)
    const created = res.score.bookPages[res.score.bookPages.length - 1]
    if (created) {
      playPageFlipSound('next')
      setActiveBookPage(created.id, { animate: true, dir: 'next' })
    }
  }

  const handleDeleteArtPage = async (pageId: string) => {
    const page = getEditor().score.bookPages.find((p) => p.id === pageId)
    if (!page) return
    const hasContent = page.strokes.length > 0 || page.shapes.length > 0 || page.stickers.length > 0
    if (hasContent) {
      const ok = await askConfirm({
        title: `Xoá "${page.title || 'Trang vẽ'}"?`,
        confirmLabel: 'Xoá trang',
        danger: true,
      })
      if (!ok) return
    }
    const idx = getEditor().score.bookPages.findIndex((p) => p.id === pageId)
    if (apply(removeBookPage(getEditor().score, pageId))) {
      const remaining = getEditor().score.bookPages
      if (remaining.length === 0) {
        setActiveBookPage('music', { animate: true, dir: 'prev' })
      } else if (art.activePage === pageId) {
        const nextTarget = remaining[Math.min(idx, remaining.length - 1)]?.id ?? 'music'
        setActiveBookPage(nextTarget, { animate: false })
      }
      showToast('Đã xoá trang vẽ!', 1600)
    }
  }

  const commitRename = (pageId: string) => {
    const trimmed = renameDraft.trim()
    setRenamingId(null)
    if (!trimmed) return
    apply(renameBookPage(getEditor().score, pageId, trimmed))
  }

  const handleCornerFlip = () => {
    const order: ('music' | string)[] = ['music', ...bookPages.map((p) => p.id)]
    if (order.length <= 1) {
      handleAddArtPage()
      return
    }
    const curIdx = order.indexOf(art.activePage)
    const nextIdx = (curIdx + 1) % order.length
    const target = order[nextIdx] ?? 'music'
    flipTo(target, nextIdx === 0 ? 'prev' : 'next')
  }

  const cornerLabel =
    bookPages.length === 0
      ? 'Thêm và lật sang Trang Vẽ'
      : isArtSinglePage
        ? bookPages[bookPages.length - 1]?.id === art.activePage
          ? 'Lật về Trang Nhạc'
          : 'Lật sang trang vẽ tiếp theo'
        : 'Lật sang Trang Vẽ'

  return (
    <div
      className="cb-book"
      data-creative-book="true"
      data-art-page-active={isArtSinglePage ? 'true' : 'false'}
      data-spread={effectiveSpread ? 'true' : 'false'}
    >
      {/* Top Book Page Ribbon */}
      <div className="cb-ribbon" role="toolbar" aria-label="Điều hướng trang vở">
        <div className="cb-tabs" role="tablist" aria-label="Các trang trong vở">
          <button
            type="button"
            role="tab"
            className="cb-tab cb-tab-music"
            data-book-tab="music"
            aria-selected={!isArtSinglePage && !effectiveSpread}
            onClick={() => flipTo('music', 'prev')}
          >
            <MusicPageIcon />
            <span>Trang Nhạc</span>
          </button>

          {bookPages.map((p, idx) => {
            const isSelected = isArtSinglePage && art.activePage === p.id
            const isSpreadSelected = effectiveSpread && resolvedArtPageId === p.id
            return (
              <div
                key={p.id}
                className="cb-tab-pill-wrap"
                data-active={isSelected || isSpreadSelected ? 'true' : 'false'}
              >
                {renamingId === p.id ? (
                  <input
                    ref={renameInputRef}
                    type="text"
                    className="cb-rename-input"
                    aria-label="Đổi tên trang vẽ"
                    value={renameDraft}
                    maxLength={40}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={() => commitRename(p.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(p.id)
                      if (e.key === 'Escape') setRenamingId(null)
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    role="tab"
                    className="cb-tab cb-tab-art"
                    data-book-tab={p.id}
                    aria-selected={isSelected || isSpreadSelected}
                    onClick={() => {
                      if (effectiveSpread) {
                        setSpreadMode(true, p.id)
                      } else {
                        const curPos =
                          art.activePage === 'music'
                            ? -1
                            : bookPages.findIndex((x) => x.id === art.activePage)
                        flipTo(p.id, idx >= curPos ? 'next' : 'prev')
                      }
                    }}
                    onDoubleClick={() => {
                      setRenamingId(p.id)
                      setRenameDraft(p.title || `Trang vẽ ${idx + 1}`)
                    }}
                  >
                    <ArtPageIcon />
                    <span>{p.title || `Trang Vẽ ${idx + 1}`}</span>
                  </button>
                )}

                {isSelected && renamingId !== p.id && (
                  <button
                    type="button"
                    className="cb-tab-mini-btn"
                    aria-label={`Đổi tên ${p.title || `Trang Vẽ ${idx + 1}`}`}
                    title="Đổi tên trang"
                    onClick={() => {
                      setRenamingId(p.id)
                      setRenameDraft(p.title || `Trang vẽ ${idx + 1}`)
                    }}
                  >
                    <PencilSmallIcon />
                  </button>
                )}

                <button
                  type="button"
                  className="cb-tab-mini-btn cb-tab-del-btn"
                  data-book-del={p.id}
                  aria-label={`Xoá ${p.title || `Trang Vẽ ${idx + 1}`}`}
                  title="Xoá trang vẽ"
                  onClick={() => void handleDeleteArtPage(p.id)}
                >
                  <CloseSmallIcon />
                </button>
              </div>
            )
          })}

          <button
            type="button"
            className="cb-add-btn"
            data-book-add="true"
            disabled={bookPages.length >= MAX_BOOK_PAGES}
            onClick={handleAddArtPage}
          >
            <PlusIcon />
            <span>Thêm trang vẽ</span>
          </button>
        </div>

        <div className="cb-ribbon-right">
          {desktopSpreadOk && bookPages.length > 0 && (
            <button
              type="button"
              className="cb-spread-btn"
              data-book-spread-toggle="true"
              aria-pressed={effectiveSpread}
              onClick={() => {
                playPageFlipSound(effectiveSpread ? 'prev' : 'next')
                setSpreadMode(!effectiveSpread, resolvedArtPageId ?? undefined)
              }}
            >
              <SpreadBookIcon />
              <span>Mở đôi 2 mặt (Tranh + Nhạc)</span>
            </button>
          )}
        </div>
      </div>

      {/* Book Body Stage */}
      <div className="cb-stage" data-spread={effectiveSpread ? 'true' : 'false'}>
        {/* Music Pane — ALWAYS MOUNTED (A1) to preserve scroll & prevent >100ms remount */}
        <div
          ref={musicPaneRef}
          className="cb-pane cb-music-pane"
          data-hidden={isArtSinglePage ? 'true' : 'false'}
          aria-hidden={isArtSinglePage ? 'true' : undefined}
        >
          {musicSlot}
        </div>

        {/* Center spine gutter crease in 2-page desktop spread */}
        {effectiveSpread && <div className="cb-spine-gutter" aria-hidden="true" />}

        {/* Art Pane — lazily mounted on first Art flip, then kept mounted */}
        {hasVisitedArt && resolvedArtPageId && (
          <div
            ref={artPaneRef}
            className="cb-pane cb-art-pane"
            data-hidden={!isArtSinglePage && !effectiveSpread ? 'true' : 'false'}
            aria-hidden={!isArtSinglePage && !effectiveSpread ? 'true' : undefined}
          >
            {effectiveSpread && (
              <div className="cb-spread-art-head">
                <span className="cb-spread-art-title">
                  <ArtPageIcon />
                  <span>
                    {bookPages.find((p) => p.id === resolvedArtPageId)?.title || 'Trang vẽ 1'}
                  </span>
                </span>
                <button
                  type="button"
                  className="cb-spread-edit-btn"
                  data-book-spread-edit="true"
                  onClick={() => flipTo(resolvedArtPageId, 'next')}
                >
                  <PencilSmallIcon />
                  <span>Vẽ trang này</span>
                </button>
              </div>
            )}
            <ArtStudioCanvas
              pageId={resolvedArtPageId}
              active={isArtSinglePage}
              compact={effectiveSpread}
              svgRef={artSvgRef}
            />
          </div>
        )}

        {/* Interactive Curled Bottom-Right Page Corner (single-page mode) */}
        {!effectiveSpread && (
          <button
            type="button"
            className="cb-corner-curl"
            data-book-corner-flip="true"
            aria-label={cornerLabel}
            title={cornerLabel}
            onClick={handleCornerFlip}
          >
            <span className="cb-corner-fold" aria-hidden="true" />
          </button>
        )}

        {/* Lightweight GPU 3D Turning Sheet Overlay Leaf (transform & opacity ONLY) */}
        {art.flipAnim && (
          <div
            key={art.flipAnim.seq}
            className={`cb-flip-leaf cb-flip-${art.flipAnim.dir}`}
            aria-hidden="true"
            onAnimationEnd={() => clearFlipAnim(art.flipAnim?.seq)}
          />
        )}
      </div>
    </div>
  )
}
