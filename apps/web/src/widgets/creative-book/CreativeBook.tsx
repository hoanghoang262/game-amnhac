import { MAX_BOOK_PAGES, MAX_MUSIC_PAGES } from '@vonhac/contracts'
import {
  activeMusicPageIdOf,
  addBookPage,
  addMusicPage,
  clearCurrentMusicPage,
  listMusicPages,
  removeBookPage,
  removeMusicPage,
  renameBookPage,
  renameMusicPage,
  switchMusicPage,
} from '@vonhac/core'
import { BookOpen, Music, Palette, Pencil, Plus, X } from 'lucide-react'
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react'
import {
  apply,
  assembleAll,
  commit,
  getEditor,
  resetAssembly,
  scoreHasContent,
  useEditor,
} from '@/entities/score'
import {
  clearFlipAnim,
  ensureArtHistorySync,
  setActiveBookPage,
  setSpreadMode,
  useArtStudio,
} from '@/features/art-studio'
import { ART } from '@/shared/assets/art'
import charDrum from '@/shared/assets/brand/char-drum.webp'
import charTambourine from '@/shared/assets/brand/char-tambourine.webp'
import { audio } from '@/shared/audio'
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
  return <Music size={14} strokeWidth={2.2} aria-hidden="true" />
}

function ArtPageIcon() {
  return <Palette size={14} strokeWidth={2.2} aria-hidden="true" />
}

function PlusIcon() {
  return <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
}

function SpreadBookIcon() {
  return <BookOpen size={15} strokeWidth={2.1} aria-hidden="true" />
}

function CloseSmallIcon() {
  return <X size={12} strokeWidth={2.3} aria-hidden="true" />
}

function PencilSmallIcon() {
  return <Pencil size={11} strokeWidth={2.2} aria-hidden="true" />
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
 * Interactive 3D Creative Workbook wrapping up to 8 Music pages (`ScoreView`, kept mounted per `A1`)
 * AND up to 8 full-frame Euclidean Art pages (`ArtStudioCanvas`), with top page ribbon, inline
 * rename & delete/clear on every page tab, curled bottom-right flip corner, GPU `rotateY` turning
 * leaf, synthesized paper-rustle sound, and desktop 2-page spread.
 */
export function CreativeBook({ musicSlot, artSvgRef }: CreativeBookProps) {
  const score = useEditor((s) => s.score)
  const bookPages = score.bookPages
  const musicPages = listMusicPages(score)
  const activeMusicId = activeMusicPageIdOf(score)
  const art = useArtStudio()
  const desktopSpreadOk = useDesktopSpreadCapable()

  const musicPaneRef = useRef<HTMLDivElement | null>(null)
  const artPaneRef = useRef<HTMLDivElement | null>(null)
  const renameInputRef = useRef<HTMLInputElement | null>(null)

  const [hasVisitedArt, setHasVisitedArt] = useState(false)
  const [renamingKey, setRenamingKey] = useState<{ kind: 'music' | 'art'; id: string } | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const addMenuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!addMenuOpen) return
    const onDown = (e: PointerEvent) => {
      if (!addMenuRef.current?.contains(e.target as Node)) setAddMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAddMenuOpen(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [addMenuOpen])

  useEffect(() => {
    if (renamingKey) renameInputRef.current?.focus()
  }, [renamingKey])

  useEffect(() => {
    ensureArtHistorySync()
  }, [])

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

  useEffect(() => {
    if ((isArtSinglePage || effectiveSpread) && !hasVisitedArt) {
      setHasVisitedArt(true)
    } else if (bookPages.length === 0 && hasVisitedArt) {
      setHasVisitedArt(false)
    }
  }, [isArtSinglePage, effectiveSpread, bookPages.length, hasVisitedArt])

  useEffect(() => {
    const musicEl = musicPaneRef.current as (HTMLDivElement & { inert: boolean }) | null
    if (musicEl) musicEl.inert = isArtSinglePage
    const artEl = artPaneRef.current as (HTMLDivElement & { inert: boolean }) | null
    if (artEl) artEl.inert = !isArtSinglePage && !effectiveSpread
  }, [isArtSinglePage, effectiveSpread])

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

  const handleSelectMusicPage = (pageId: string, idx: number) => {
    const cur = getEditor().score
    const curActiveId = activeMusicPageIdOf(cur)
    const curIdx = listMusicPages(cur).findIndex((p) => p.id === curActiveId)
    const dir: 'next' | 'prev' = idx >= curIdx ? 'next' : 'prev'
    if (pageId !== curActiveId) {
      if (apply(switchMusicPage(cur, pageId), { select: null })) {
        if (scoreHasContent(getEditor().score)) assembleAll()
        else resetAssembly()
        playPageFlipSound(dir)
        setActiveBookPage('music', { animate: true, dir })
        return
      }
    }
    if (isArtSinglePage || effectiveSpread) {
      flipTo('music', 'prev')
    }
  }

  const handleAddMusicPage = () => {
    const res = addMusicPage(getEditor().score)
    if (!res.ok) {
      if (res.reason === 'limit') {
        showToast(`Mỗi vở có tối đa ${MAX_MUSIC_PAGES} trang nhạc!`, 2200)
      }
      return
    }
    commit({ ...res.score, hideMelodyBadge: true })
    resetAssembly()
    playPageFlipSound('next')
    setActiveBookPage('music', { animate: true, dir: 'next' })
    const count = listMusicPages(res.score).length
    showToast(`Đã thêm Trang nhạc ${count}!`, 1600)
  }

  const handleDeleteOrClearMusicPage = async (pageId: string) => {
    const cur = getEditor().score
    const allMusic = listMusicPages(cur)
    const target = allMusic.find((p) => p.id === pageId)
    if (!target) return

    if (allMusic.length <= 1) {
      if (scoreHasContent(cur)) {
        const ok = await askConfirm({
          title: 'Làm trắng toàn bộ trang nhạc này?',
          confirmLabel: 'Làm trắng',
          danger: true,
        })
        if (!ok) return
      }
      commit(clearCurrentMusicPage(getEditor().score))
      resetAssembly()
      showToast('Đã làm trắng trang nhạc!', 1600)
      return
    }

    const pageHasNotes =
      target.melody.bars.some((b) => b.length > 0) ||
      target.extraMelodies.some((em) => em.bars.some((b) => b.length > 0)) ||
      target.rhythm.some((r) => r.bars.some((b) => b.length > 0))
    if (pageHasNotes) {
      const ok = await askConfirm({
        title: `Xoá "${target.title || 'Trang nhạc'}"?`,
        confirmLabel: 'Xoá trang',
        danger: true,
      })
      if (!ok) return
    }
    if (apply(removeMusicPage(getEditor().score, pageId), { select: null })) {
      if (scoreHasContent(getEditor().score)) assembleAll()
      else resetAssembly()
      if (isArtSinglePage) setActiveBookPage('music', { animate: true, dir: 'prev' })
      showToast('Đã xoá trang nhạc!', 1600)
    }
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

  const commitRename = () => {
    const target = renamingKey
    const trimmed = renameDraft.trim()
    setRenamingKey(null)
    if (!target || !trimmed) return
    if (target.kind === 'music') {
      apply(renameMusicPage(getEditor().score, target.id, trimmed))
    } else {
      apply(renameBookPage(getEditor().score, target.id, trimmed))
    }
  }

  const handleCornerFlip = () => {
    if (!isArtSinglePage) {
      const curIdx = musicPages.findIndex((p) => p.id === activeMusicId)
      if (curIdx >= 0 && curIdx + 1 < musicPages.length) {
        const nextMusic = musicPages[curIdx + 1]
        if (nextMusic) {
          handleSelectMusicPage(nextMusic.id, curIdx + 1)
          return
        }
      }
      if (bookPages.length > 0) {
        const firstArt = bookPages[0]
        if (firstArt) flipTo(firstArt.id, 'next')
        return
      }
      if (musicPages.length > 1 && musicPages[0]) {
        handleSelectMusicPage(musicPages[0].id, 0)
        return
      }
      handleAddArtPage()
      return
    }
    const artIdx = bookPages.findIndex((p) => p.id === art.activePage)
    if (artIdx >= 0 && artIdx + 1 < bookPages.length) {
      const nextArt = bookPages[artIdx + 1]
      if (nextArt) flipTo(nextArt.id, 'next')
      return
    }
    if (musicPages[0]) {
      handleSelectMusicPage(musicPages[0].id, 0)
    } else {
      flipTo('music', 'prev')
    }
  }

  const cornerLabel =
    bookPages.length === 0 && musicPages.length <= 1
      ? 'Thêm và lật sang Trang Vẽ'
      : isArtSinglePage
        ? bookPages[bookPages.length - 1]?.id === art.activePage
          ? 'Lật về Trang Nhạc'
          : 'Lật sang trang vẽ tiếp theo'
        : 'Lật sang trang tiếp theo'

  return (
    <div
      className="cb-book"
      data-creative-book="true"
      data-art-page-active={isArtSinglePage ? 'true' : 'false'}
      data-spread={effectiveSpread ? 'true' : 'false'}
    >
      {/* Top Book Page Ribbon: All Music Pages + All Art Pages + [+ Trang nhạc] & [+ Trang vẽ] */}
      <div className="cb-ribbon" role="toolbar" aria-label="Điều hướng trang vở">
        <div className="cb-tabs" role="tablist" aria-label="Các trang trong vở">
          {musicPages.map((mp, idx) => {
            const isActiveMusic = mp.id === activeMusicId
            const isSelected = !isArtSinglePage && !effectiveSpread && isActiveMusic
            const isRenaming = renamingKey?.kind === 'music' && renamingKey.id === mp.id
            const defaultLabel = musicPages.length === 1 ? 'Trang Nhạc' : `Trang nhạc ${idx + 1}`
            const displayLabel =
              musicPages.length === 1 && (!mp.title || mp.title === 'Trang nhạc 1')
                ? 'Trang Nhạc'
                : mp.title || defaultLabel

            return (
              <div
                key={mp.id}
                className="cb-tab-pill-wrap cb-music-pill-wrap"
                data-active={isSelected ? 'true' : 'false'}
              >
                {isRenaming ? (
                  <input
                    ref={renameInputRef}
                    type="text"
                    className="cb-rename-input"
                    aria-label="Đổi tên trang nhạc"
                    value={renameDraft}
                    maxLength={40}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename()
                      if (e.key === 'Escape') setRenamingKey(null)
                    }}
                  />
                ) : (
                  <button
                    type="button"
                    role="tab"
                    className="cb-tab cb-tab-music"
                    data-book-tab={idx === 0 ? 'music' : mp.id}
                    data-music-page-tab={mp.id}
                    aria-selected={isSelected}
                    onClick={() => handleSelectMusicPage(mp.id, idx)}
                    onDoubleClick={() => {
                      setRenamingKey({ kind: 'music', id: mp.id })
                      setRenameDraft(displayLabel)
                    }}
                  >
                    <MusicPageIcon />
                    <span>{displayLabel}</span>
                  </button>
                )}

                {isSelected && !isRenaming && musicPages.length > 1 && (
                  <button
                    type="button"
                    className="cb-tab-mini-btn"
                    aria-label={`Đổi tên ${displayLabel}`}
                    title="Đổi tên trang nhạc"
                    onClick={() => {
                      setRenamingKey({ kind: 'music', id: mp.id })
                      setRenameDraft(displayLabel)
                    }}
                  >
                    <PencilSmallIcon />
                  </button>
                )}

                {(musicPages.length > 1 || scoreHasContent(score)) && (
                  <button
                    type="button"
                    className="cb-tab-mini-btn cb-tab-del-btn"
                    data-music-del={mp.id}
                    aria-label={
                      musicPages.length > 1 ? `Xoá ${displayLabel}` : 'Làm trắng trang nhạc'
                    }
                    title={musicPages.length > 1 ? 'Xoá trang nhạc' : 'Làm trắng trang nhạc'}
                    onClick={() => void handleDeleteOrClearMusicPage(mp.id)}
                  >
                    <CloseSmallIcon />
                  </button>
                )}
              </div>
            )
          })}

          {bookPages.map((p, idx) => {
            const isSelected = isArtSinglePage && art.activePage === p.id
            const isSpreadSelected = effectiveSpread && resolvedArtPageId === p.id
            const isRenaming = renamingKey?.kind === 'art' && renamingKey.id === p.id
            return (
              <div
                key={p.id}
                className="cb-tab-pill-wrap"
                data-active={isSelected || isSpreadSelected ? 'true' : 'false'}
              >
                {isRenaming ? (
                  <input
                    ref={renameInputRef}
                    type="text"
                    className="cb-rename-input"
                    aria-label="Đổi tên trang vẽ"
                    value={renameDraft}
                    maxLength={40}
                    onChange={(e) => setRenameDraft(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename()
                      if (e.key === 'Escape') setRenamingKey(null)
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
                      setRenamingKey({ kind: 'art', id: p.id })
                      setRenameDraft(p.title || `Trang vẽ ${idx + 1}`)
                    }}
                  >
                    <ArtPageIcon />
                    <span>{p.title || `Trang Vẽ ${idx + 1}`}</span>
                  </button>
                )}

                {isSelected && !isRenaming && (
                  <button
                    type="button"
                    className="cb-tab-mini-btn"
                    aria-label={`Đổi tên ${p.title || `Trang Vẽ ${idx + 1}`}`}
                    title="Đổi tên trang"
                    onClick={() => {
                      setRenamingKey({ kind: 'art', id: p.id })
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

          <div className="cb-add-menu-wrap" ref={addMenuRef}>
            <button
              type="button"
              className="cb-add-plus-btn"
              data-book-add-menu="true"
              aria-label="Thêm trang mới"
              aria-expanded={addMenuOpen}
              aria-haspopup="menu"
              title="Thêm trang nhạc hoặc trang vẽ mới"
              onClick={() => setAddMenuOpen((v) => !v)}
            >
              <PlusIcon />
            </button>
            {addMenuOpen && (
              <div className="cb-add-menu" role="menu" aria-label="Chọn loại trang mới">
                <button
                  type="button"
                  role="menuitem"
                  className="cb-add-menu-item cb-add-menu-music"
                  data-book-add-music="true"
                  disabled={musicPages.length >= MAX_MUSIC_PAGES}
                  onClick={() => {
                    setAddMenuOpen(false)
                    handleAddMusicPage()
                  }}
                >
                  <MusicPageIcon />
                  <span>Trang nhạc mới</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className="cb-add-menu-item cb-add-menu-art"
                  data-book-add="true"
                  data-book-add-art="true"
                  disabled={bookPages.length >= MAX_BOOK_PAGES}
                  onClick={() => {
                    setAddMenuOpen(false)
                    handleAddArtPage()
                  }}
                >
                  <ArtPageIcon />
                  <span>Trang vẽ mới</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Living Semi-3D Rooftop Sky Garden nestled beside the page tabs (yields automatically to tabs!) */}
        <div className="cb-ribbon-garden">
          <div
            className="cb-rg-flowers"
            style={{ backgroundImage: `url(${ART.v10MeadowFooter})` }}
            aria-hidden="true"
          />
          <button
            type="button"
            tabIndex={-1}
            aria-label="Chim nhỏ hót vui"
            className="cb-rg-actor cb-rg-bird"
            onClick={() => {
              void audio.unlock()
              const t = audio.now() + 0.01
              audio.noteWith('sao', 76, t, 0.14)
              audio.noteWith('sao', 81, t + 0.08, 0.18)
            }}
          >
            <img src={ART.stickers.bird} alt="" width={26} height={26} decoding="async" />
          </button>
          <span className="cb-rg-butterfly" aria-hidden="true">
            <img src={ART.stickers.butterfly} alt="" width={24} height={21} decoding="async" />
          </span>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Bé Nốt nhạc vui vẻ"
            className="cb-rg-actor cb-rg-mascot"
            onClick={() => {
              void audio.unlock()
              const t = audio.now() + 0.01
              audio.noteWith('xylophone', 72, t, 0.12)
              audio.noteWith('xylophone', 76, t + 0.07, 0.12)
              audio.noteWith('xylophone', 79, t + 0.14, 0.18)
            }}
          >
            <img src={ART.v10MascotNote} alt="" width={32} height={32} decoding="async" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Bạn nhỏ đánh trống"
            className="cb-rg-actor cb-rg-student cb-rg-student-1"
            onClick={() => {
              void audio.unlock()
              const t = audio.now() + 0.01
              audio.noteWith('xylophone', 74, t, 0.14)
              audio.noteWith('xylophone', 79, t + 0.08, 0.16)
            }}
          >
            <img src={charDrum} alt="" width={28} height={28} decoding="async" />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Bạn nhỏ gõ lục lạc"
            className="cb-rg-actor cb-rg-student cb-rg-student-2"
            onClick={() => {
              void audio.unlock()
              const t = audio.now() + 0.01
              audio.noteWith('xylophone', 79, t, 0.14)
              audio.noteWith('xylophone', 84, t + 0.08, 0.18)
            }}
          >
            <img src={charTambourine} alt="" width={28} height={28} decoding="async" />
          </button>
          <span className="cb-rg-bee" aria-hidden="true">
            <img src={ART.stickers.bee} alt="" width={22} height={22} decoding="async" />
          </span>
        </div>

        <div className="cb-ribbon-right">
          {desktopSpreadOk && bookPages.length > 0 && (
            <button
              type="button"
              className="cb-spread-btn"
              data-book-spread-toggle="true"
              aria-pressed={effectiveSpread}
              title="Mở đôi 2 mặt (Tranh + Nhạc)"
              onClick={() => {
                playPageFlipSound(effectiveSpread ? 'prev' : 'next')
                setSpreadMode(!effectiveSpread, resolvedArtPageId ?? undefined)
              }}
            >
              <SpreadBookIcon />
              <span>Mở đôi 2 mặt</span>
            </button>
          )}
        </div>
      </div>

      {/* Book Body Stage */}
      <div className="cb-stage" data-spread={effectiveSpread ? 'true' : 'false'}>
        <div
          ref={musicPaneRef}
          className="cb-pane cb-music-pane"
          data-hidden={isArtSinglePage ? 'true' : 'false'}
          aria-hidden={isArtSinglePage ? 'true' : undefined}
        >
          {musicSlot}
        </div>

        {effectiveSpread && <div className="cb-spine-gutter" aria-hidden="true" />}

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
