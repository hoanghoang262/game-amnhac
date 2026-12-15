import {
  MAX_SCORE_BARS,
  MAX_WRITTEN_PITCH,
  type MelodyInstrument,
  MIN_WRITTEN_PITCH,
} from '@vonhac/contracts'
import {
  appendLine,
  barCount,
  barTickX,
  capacityOf,
  clearRhythmHit,
  effectiveLineBars,
  hasPickup,
  hitTestScore,
  ledgerSteps,
  locateInSystem,
  midiToStep,
  removeMelodyTrack,
  removeNoteOnTrack,
  type ScoreBarLayout,
  type ScoreHit,
  type ScoreSystemLayout,
  setHideMelodyBadge,
  setLineInstrument,
  startTicks,
} from '@vonhac/core'
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  apply,
  assembleAll,
  commit,
  FULL_ASSEMBLY,
  getEditor,
  isAssemblyReady,
  type SheetAssembly,
  select,
  setActiveMelody,
  setAssemblyPiece,
  setFocusMode,
  showStaff,
  useEditor,
} from '@/entities/score'
import { useDecorTool } from '@/features/canvas-decor'
import { hearSelected, NoteHandle, setPitch } from '@/features/edit-note'
import { LyricInput, type LyricSlot } from '@/features/lyrics-edit'
import { type DragKind, landingTick, placeAt, subscribeDragKind } from '@/features/place-note'
import { getPlayback, phraseRanges, usePlayback } from '@/features/playback'
import { removeRow, snapTick, tapRhythm } from '@/features/rhythm-edit'
import { ART } from '@/shared/assets/art'
import { melodyMeta } from '@/shared/lib/bandMeta'
import { showToast } from '@/shared/lib/toast'
import { usePrefs } from '@/shared/settings/prefs'
import { Icon, InstrumentArt } from '@/shared/ui'
import { clearTextCache, type Fit, fitScore, fitScrollableScore, G } from './fit'
import { type LaneBadgeItem, LaneBadgesOverlay, PaperHeader } from './LaneControls'
import { GhostView, ModifierDropOverlay, PitchGhost } from './ScoreGhostLayer'
import { BlankStaffIllustration, TextbookFooterIllustration } from './ScoreIllustrations'
import {
  AssemblySlotLayer,
  BarActionsPopover,
  type PhraseAnchor,
  PhraseAndEdgeControls,
  TrackBandsBackdrop,
} from './ScoreOverlays'
import { PageView } from './ScoreSystemSvg'
import {
  CARD_PAD_X_COMPACT,
  CARD_PAD_X_DESKTOP,
  computeTrackBounds,
  type DragDropZone,
  type Ghost,
  handleX,
  LANE_COL_W_COMPACT,
  LANE_COL_W_DESKTOP,
  LANE_GAP_COMPACT,
  LANE_GAP_DESKTOP,
  laneGeometry,
  PAD,
  playSnapChime,
  reduced,
  SCROLL_TOP_PAD_PX,
  type SparkleBurst,
  sameGhost,
} from './scoreGeometry'
import { useScoreDropTarget } from './useScoreDropTarget'
import { useScorePlaybackSync } from './useScorePlaybackSync'
import './score-view.css'

/** What the page / stage mode needs to know about paging. */
export interface ScorePageInfo {
  pages: number
  perPage: number
  /** Page of each bar. */
  pageOfBar: number[]
}

export interface ScoreViewProps {
  /** Paginated presentation mode (used by Stage/TV mode); false = continuous scrollable notebook. */
  paginated?: boolean
  page?: number
  onPage?: (page: number) => void
  onInfo?: (info: ScorePageInfo) => void
  /** Ref forwarded to the active score SVG so PNG export can capture it cleanly. */
  svgExportRef?: RefObject<SVGSVGElement | null>
  /** Dark stage presentation backdrop (Stage/TV mode). */
  stageDark?: boolean
}

/**
 * Classroom & Storybook Sheet Stage:
 * - Clean top playback + teacher popover + labeled Chọn/Viết header
 * - Blank-sheet & mid-assembly 5 magnetic drop slots with snap chimes & sparkle bursts
 * - `phraseRanges`-derived clickable Câu N play/stop/loop badges + uniform `+ / − / 🗑` edge controls
 * - Master Column Grid classical engraving with accidentals, rainbow noteheads, Kodály hands & shaded percussion beat icons.
 */
export function ScoreView({
  paginated = false,
  page = 0,
  onPage,
  onInfo,
  svgExportRef,
  stageDark = false,
}: ScoreViewProps) {
  const score = useEditor((s) => s.score)
  const assembly = useEditor((s) => s.assembly)
  const selection = useEditor((s) => s.selection)
  const tool = useEditor((s) => s.tool)
  const activeMelodyId = useEditor((s) => s.activeMelodyId)
  const eraseMode = useEditor((s) => s.eraseMode)
  const pointerMode = useEditor((s) => s.pointerMode)
  const focusMode = useEditor((s) => s.focusMode)
  const hideStaff = useEditor((s) => s.hideStaff)
  const playing = usePlayback((p) => p.playing)
  const decorTool = useDecorTool()
  const big = usePrefs().staffZoom > 1

  const paperRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const appendDropRef = useRef<HTMLButtonElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const fxRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)

  const [size, setSize] = useState({
    w: 0,
    h: 0,
    vh: 720,
    laneColW: LANE_COL_W_DESKTOP,
    laneGap: LANE_GAP_DESKTOP,
  })
  const [fontsTick, setFontsTick] = useState(0)
  const [ghost, setGhost] = useState<Ghost>(null)
  const [dragZone, setDragZone] = useState<DragDropZone>(null)
  const [activeDragKind, setActiveDragKind] = useState<DragKind | null>(null)
  const [panning, setPanning] = useState(false)
  const [sparkles, setSparkles] = useState<SparkleBurst[]>([])
  const [lyric, setLyric] = useState<LyricSlot | null>(null)
  const [activePhraseIdx, setActivePhraseIdx] = useState<number | null>(null)
  const [loopingPhraseIdx, setLoopingPhraseIdx] = useState<number | null>(null)
  const [barMenu, setBarMenu] = useState<{ bar: number; left: number; top: number } | null>(null)
  const [pitchDrag, setPitchDrag] = useState<{
    y: number
    p: number
    trackId?: string
    staffTopY: number
    staffLeft: number
    staffRight: number
  } | null>(null)
  const sparkleSeq = useRef(0)
  const panRef = useRef<{
    id: number
    x: number
    y: number
    scrollLeft: number
    scrollTop: number
  } | null>(null)

  useEffect(() => subscribeDragKind(setActiveDragKind), [])

  useEffect(() => {
    if (!playing) {
      setActivePhraseIdx(null)
      setLoopingPhraseIdx(null)
    }
  }, [playing])

  const effectiveAssembly: SheetAssembly = paginated ? FULL_ASSEMBLY : assembly
  const assemblyReady = isAssemblyReady(effectiveAssembly)
  const effectiveFocusTrackId =
    focusMode && score.extraMelodies.length > 0 ? activeMelodyId : undefined
  const hasAnyAssignedLineInst = Boolean(score.lineInstruments?.some((inst) => inst !== null))
  const hasVisibleBadges =
    score.extraMelodies.length > 0 ||
    score.rhythm.length > 0 ||
    !score.hideMelodyBadge ||
    hasAnyAssignedLineInst ||
    activeDragKind?.kind === 'melody'
  const showLaneColumn = !paginated && !hideStaff && effectiveAssembly.hasStaff && hasVisibleBadges

  const triggerSparkleAtClient = useCallback((clientX: number, clientY: number) => {
    if (reduced()) return
    const paperRect = paperRef.current?.getBoundingClientRect()
    if (!paperRect) return
    const id = ++sparkleSeq.current
    const x = Math.max(24, Math.min(paperRect.width - 24, clientX - paperRect.left))
    const y = Math.max(64, Math.min(paperRect.height - 24, clientY - paperRect.top))
    setSparkles((prev) => [...prev.slice(-3), { id, x, y }])
    window.setTimeout(() => {
      setSparkles((prev) => prev.filter((item) => item.id !== id))
    }, 620)
  }, [])

  const triggerSparkleCenter = useCallback(() => {
    const paperRect = paperRef.current?.getBoundingClientRect()
    if (!paperRect) return
    triggerSparkleAtClient(paperRect.left + paperRect.width * 0.42, paperRect.top + 185)
  }, [triggerSparkleAtClient])

  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      // Keep prior valid size when hidden via content-visibility:hidden (Art page)
      if (r.width < 10 || r.height < 10) return
      const compact = window.innerWidth <= 900
      const laneColW = compact ? LANE_COL_W_COMPACT : LANE_COL_W_DESKTOP
      const laneGap = showLaneColumn ? (compact ? LANE_GAP_COMPACT : LANE_GAP_DESKTOP) : 0
      const laneReserve = showLaneColumn ? laneColW + laneGap : 0
      if (paginated) {
        setSize({
          w: Math.max(320, r.width - 80 - laneReserve),
          h: Math.max(180, r.height - 64),
          vh: window.innerHeight,
          laneColW,
          laneGap,
        })
      } else {
        const horizPad = compact ? 14 : 32
        // Reserve space for scroll padding + right-edge + / − / 🗑 pill cluster so it NEVER clips at 1920px
        const innerPad = compact ? 24 : 96
        const sheetW = Math.min(Math.max(320, r.width - horizPad), 1560)
        setSize({
          w: Math.max(300, sheetW - innerPad - laneReserve),
          h: Math.max(180, r.height - 20),
          vh: window.innerHeight,
          laneColW,
          laneGap,
        })
      }
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [paginated, showLaneColumn])

  useEffect(() => {
    const f = document.fonts
    if (!f) return
    let live = true
    void Promise.all([
      f.load('600 20px "Be Vietnam Pro"'),
      f.load('700 15px "Be Vietnam Pro"'),
    ]).then(() => {
      if (!live) return
      clearTextCache()
      setFontsTick((t) => t + 1)
    })
    return () => {
      live = false
    }
  }, [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: fontsTick re-measures lyric widths
  const fit: Fit | null = useMemo(() => {
    if (size.w <= 0) return null
    if (paginated) {
      return fitScore(score, size.w, size.h, size.vh, big, hideStaff, effectiveFocusTrackId)
    }
    return fitScrollableScore(score, size.w, 'medium', {
      hideMelody: hideStaff,
      focusTrackId: effectiveFocusTrackId,
      viewportH: size.vh,
    })
  }, [score, size, fontsTick, paginated, big, hideStaff, effectiveFocusTrackId])

  const layout = fit?.layout
  const pages = layout?.pages.length ?? 1
  const shown = paginated ? Math.max(0, Math.min(page, pages - 1)) : 0

  // Bind export SVG ref to the currently active score SVG element
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-bind ref whenever layout or page changes
  useEffect(() => {
    if (!svgExportRef) return
    const svgEl =
      canvasRef.current?.querySelector<SVGSVGElement>('.sv-page[data-active] .score-svg') ??
      canvasRef.current?.querySelector<SVGSVGElement>('.score-svg') ??
      null
    svgExportRef.current = svgEl
  }, [svgExportRef, layout, shown, assembly.hasStaff])

  useEffect(() => {
    if (!layout || !onInfo) return
    onInfo({
      pages: layout.pages.length,
      perPage: layout.systemsPerPage,
      pageOfBar: layout.bars.map((b) => b?.page ?? 0),
    })
  }, [layout, onInfo])

  useEffect(() => {
    if (paginated && onPage && page !== shown) onPage(shown)
  }, [paginated, page, shown, onPage])

  // Follow selection to its page in paginated mode
  const followed = useRef(selection)
  useEffect(() => {
    if (followed.current === selection) return
    followed.current = selection
    if (!paginated || !layout || !selection || !onPage || getPlayback().playing) return
    const p = layout.bars[selection.bar]?.page
    if (p !== undefined && p !== shown) onPage(p)
  }, [paginated, selection, layout, shown, onPage])

  useScorePlaybackSync({
    fit,
    layout,
    shown,
    paginated,
    hasStaff: assembly.hasStaff,
    onPage,
    stageRef,
    scrollRef,
    canvasRef,
    fxRef,
    playheadRef,
  })

  // ---- pointer: place, select, erase, drag pitch, rhythm taps, lyrics ----
  const toVirtual = useCallback(
    (clientX: number, clientY: number) => {
      const r = svgRef.current?.getBoundingClientRect()
      if (!r || !fit) return null
      return {
        x: (clientX - r.left) / fit.s,
        y: (clientY - r.top) / fit.s,
        inside: clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom,
      }
    },
    [fit],
  )

  const hitAt = useCallback(
    (clientX: number, clientY: number): ScoreHit | null => {
      const v = toVirtual(clientX, clientY)
      if (!v || !layout || !v.inside) return null
      return hitTestScore(layout, shown, v.x, v.y)
    },
    [toVirtual, layout, shown],
  )

  const ghostFor = useCallback(
    (h: ScoreHit | null, kind: DragKind = { kind: 'value' }): Ghost => {
      if (!h || !layout || eraseMode) return null
      const m = layout.metrics
      const s = getEditor().score
      if (h.kind === 'staff-position' && kind.kind === 'value') {
        const bar = layout.bars[h.bar] as ScoreBarLayout
        const sys = layout.systems[h.system] as ScoreSystemLayout
        const tid = h.trackId ?? 'melody'
        const em = h.trackId ? sys.extraMelodies.find((x) => x.id === h.trackId) : undefined
        const staff = em ? em.staff : sys.staff
        const bottomY = staff.bottomY
        const land = landingTick(s, h.bar, h.tick, tid)
        const x = bar.innerX + m.headInset + barTickX(bar, land.tick)
        const t = getEditor().tool
        const rest = t.rest
        const step = midiToStep(h.pitch) ?? 0
        const y = rest ? bottomY - 2 * G : bottomY - (step * G) / 2
        return {
          kind: 'note',
          x,
          y,
          p: h.pitch,
          rest,
          bar: h.bar,
          ledgers: rest ? [] : ledgerSteps(step).map((st) => bottomY - (st * G) / 2),
          staffTopY: staff.topY,
          staffLeft: staff.left,
          staffRight: staff.right,
        }
      }
      if (h.kind === 'rhythm') {
        const bar = layout.bars[h.bar] as ScoreBarLayout
        const sys = layout.systems[h.system] as ScoreSystemLayout
        const rl = sys.rhythmRows.find((r) => r.rowId === h.row)
        if (!rl) return null
        if (kind.kind === 'perc') {
          return {
            kind: 'slot',
            x: bar.x,
            y: rl.headY - G * 1.35,
            w: sys.staff.right - sys.header.startX,
            bar: h.bar,
          }
        }
        const d = getEditor().tool
        const dd = d.dot ? (d.base * 3) / 2 : d.base
        const t = snapTick(capacityOf(s, h.bar), h.tick, dd)
        const beatX = bar.innerX + m.headInset + barTickX(bar, t)
        const nextX = bar.innerX + m.headInset + barTickX(bar, Math.min(bar.ticks, t + dd))
        const slotW = Math.max(G * 2.3, Math.min(G * 3.4, nextX - beatX))
        return {
          kind: 'slot',
          x: beatX - G * 1.15,
          y: rl.headY - G * 1.35,
          w: slotW,
          bar: h.bar,
        }
      }
      if (h.kind === 'lyric') {
        const sys = layout.systems[h.system] as ScoreSystemLayout
        const n = sys.notes.find((x) => x.bar === h.bar && x.index === h.index)
        const lane = sys.lyricLanes[h.verse]
        if (!n || !lane) return null
        return { kind: 'lane', x: n.x, y: lane.y }
      }
      return null
    },
    [layout, eraseMode],
  )

  const handleAppendSystem = useCallback(() => {
    const cur = getEditor().score
    const r = appendLine(cur, 4)
    if (apply(r)) {
      const lines = effectiveLineBars(r.ok ? r.score : cur)
      playSnapChime(72)
      showToast(`Đã thêm Câu ${lines.length} (+4 ô nhịp)!`, 1800)
    }
  }, [])

  const handleRemoveBadge = useCallback((item: LaneBadgeItem) => {
    const cur = getEditor().score
    if (item.kind === 'rhythm') {
      removeRow(item.id)
      playSnapChime(64)
      showToast('Đã bỏ dòng bộ gõ', 1500)
      return
    }
    if (item.id !== 'melody') {
      const r = removeMelodyTrack(cur, item.id)
      if (apply(r)) {
        setActiveMelody('melody')
        playSnapChime(64)
        showToast('Đã bỏ dòng nhạc cụ phụ', 1500)
      }
      return
    }
    if (cur.lineInstruments && cur.lineInstruments[item.sysIndex] !== undefined) {
      const r = setLineInstrument(cur, item.sysIndex, null)
      if (apply(r)) {
        playSnapChime(64)
        showToast(`Đã gỡ nhạc cụ khỏi Câu ${item.sysIndex + 1}`, 1500)
      }
      return
    }
    commit(setHideMelodyBadge(cur, true))
    playSnapChime(64)
    showToast('Đã ẩn nhãn nhạc cụ mặc định', 1500)
  }, [])

  useScoreDropTarget({
    paginated,
    fit,
    layout,
    shown,
    showLaneColumn,
    paperRef,
    appendDropRef,
    toVirtual,
    hitAt,
    ghostFor,
    setGhost,
    setDragZone,
    handleAppendSystem,
    triggerSparkleAtClient,
  })

  const press = useRef<{
    id: number
    x: number
    y: number
    hit: ScoreHit
    dragging: boolean
  } | null>(null)

  const onScrollPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (paginated || pointerMode !== 'hand' || e.button !== 0) return
    const target = e.target as Element | null
    if (target?.closest('button, input, textarea, select')) return
    const sc = scrollRef.current
    if (!sc) return
    panRef.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      scrollLeft: sc.scrollLeft,
      scrollTop: sc.scrollTop,
    }
    setPanning(true)
    sc.setPointerCapture?.(e.pointerId)
    e.preventDefault()
  }

  const onScrollPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panRef.current
    if (!pan || pan.id !== e.pointerId) return
    const sc = scrollRef.current
    if (!sc) return
    sc.scrollLeft = pan.scrollLeft - (e.clientX - pan.x)
    sc.scrollTop = pan.scrollTop - (e.clientY - pan.y)
  }

  const onScrollPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panRef.current
    if (!pan || pan.id !== e.pointerId) return
    panRef.current = null
    setPanning(false)
    try {
      const sc = scrollRef.current
      if (sc?.hasPointerCapture?.(e.pointerId)) sc.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || playing || paginated || pointerMode === 'hand') return
    if (barMenu) setBarMenu(null)
    const h = hitAt(e.clientX, e.clientY)
    if (!h) {
      if (pointerMode === 'select') select(null)
      return
    }
    if (lyric && h.kind !== 'lyric') setLyric(null)

    if (pointerMode === 'select') {
      if (h.kind === 'note') {
        press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, hit: h, dragging: false }
        ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
        const sel = h.trackId
          ? { kind: 'note' as const, bar: h.bar, index: h.index, trackId: h.trackId }
          : { kind: 'note' as const, bar: h.bar, index: h.index }
        select(sel)
        hearSelected()
      } else if (h.kind === 'lyric') {
        select(null)
        setLyric({ verse: h.verse, bar: h.bar, index: h.index })
      } else {
        select(null)
      }
      return
    }

    if (eraseMode) {
      if (h.kind === 'note') {
        const tid = h.trackId ?? 'melody'
        apply(removeNoteOnTrack(getEditor().score, tid, h.bar, h.index), {
          bar: h.bar,
          select: null,
        })
      } else if (h.kind === 'rhythm') {
        const row = getEditor().score.rhythm.find((r) => r.id === h.row)
        const hits = row?.bars[h.bar] ?? []
        const starts = startTicks(hits)
        const idx = h.index
        const tick = idx !== undefined ? starts[idx] : h.tick
        if (tick !== undefined) {
          apply(clearRhythmHit(getEditor().score, h.row, h.bar, tick), { bar: h.bar, select: null })
        }
      }
      return
    }

    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, hit: h, dragging: false }
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    if (h.kind === 'note') {
      const sel = h.trackId
        ? { kind: 'note' as const, bar: h.bar, index: h.index, trackId: h.trackId }
        : { kind: 'note' as const, bar: h.bar, index: h.index }
      select(sel)
      hearSelected()
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (paginated || pointerMode === 'hand') return
    const pr = press.current
    if (pr && pr.id === e.pointerId) {
      if (pr.hit.kind === 'note') {
        if (!pr.dragging && Math.abs(e.clientY - pr.y) > 6) pr.dragging = true
        if (pr.dragging && layout) {
          const v = toVirtual(e.clientX, e.clientY)
          if (!v) return
          const sys = layout.systems[pr.hit.system]
          if (!sys) return
          const tid = pr.hit.trackId
          const em = tid ? sys.extraMelodies.find((x) => x.id === tid) : undefined
          const dragLayout = {
            ...layout,
            tapPitchRange: { min: MIN_WRITTEN_PITCH, max: MAX_WRITTEN_PITCH },
          }
          const t = locateInSystem(dragLayout, pr.hit.system, v.x, v.y, tid)
          const notes = em ? em.notes : sys.notes
          const n = notes.find(
            (x) =>
              x.bar === (pr.hit as { bar: number }).bar &&
              x.index === (pr.hit as { index: number }).index,
          )
          if (t && n && n.p !== null) {
            const staff = em ? em.staff : sys.staff
            const y = staff.bottomY - (t.step * G) / 2
            setPitchDrag((cur) =>
              cur && cur.p === t.midi
                ? cur
                : {
                    y,
                    p: t.midi,
                    trackId: tid,
                    staffTopY: staff.topY,
                    staffLeft: staff.left,
                    staffRight: staff.right,
                  },
            )
          }
        }
      }
      return
    }
    if (e.pointerType === 'touch' || playing || pointerMode !== 'write') {
      setGhost(null)
      return
    }
    const g = ghostFor(hitAt(e.clientX, e.clientY))
    setGhost((cur) => (sameGhost(cur, g) ? cur : g))
  }

  const onPointerUp = (e: React.PointerEvent) => {
    if (paginated || pointerMode === 'hand') return
    const pr = press.current
    press.current = null
    if (!pr || pr.id !== e.pointerId) return
    const h = pr.hit
    if (h.kind === 'note') {
      if (pitchDrag) {
        setPitch(pitchDrag.p)
        setPitchDrag(null)
      }
      return
    }
    if (pointerMode !== 'write') return
    if (Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > 12) return
    if (h.kind === 'staff-position') {
      if (!isAssemblyReady(getEditor().assembly)) assembleAll()
      placeAt(h.bar, h.tick, h.pitch, h.trackId ?? 'melody')
      triggerSparkleAtClient(e.clientX, e.clientY)
    } else if (h.kind === 'rhythm') {
      tapRhythm(h.row, h.bar, h.tick)
      triggerSparkleAtClient(e.clientX, e.clientY)
    } else if (h.kind === 'lyric') {
      select(null)
      setLyric({ verse: h.verse, bar: h.bar, index: h.index })
    } else {
      select(null)
    }
    if (e.pointerType !== 'touch') setGhost(ghostFor(hitAt(e.clientX, e.clientY)))
  }

  const totalNotes = useMemo(() => {
    let n = 0
    for (const b of score.melody.bars) n += b.length
    for (const em of score.extraMelodies) for (const b of em.bars) n += b.length
    return n
  }, [score.melody.bars, score.extraMelodies])

  const totalHits = useMemo(() => {
    let n = 0
    for (const r of score.rhythm) for (const b of r.bars) n += b.length
    return n
  }, [score.rhythm])

  const isEmptyScore = totalNotes === 0 && totalHits === 0
  const normalBars = barCount(score) - (hasPickup(score) ? 1 : 0)
  const phrases = useMemo(() => phraseRanges(score), [score])
  const pgForAnchors = layout?.pages[shown]
  const scaleForAnchors = fit?.s ?? 1
  const cardPadX = size.laneColW <= LANE_COL_W_COMPACT ? CARD_PAD_X_COMPACT : CARD_PAD_X_DESKTOP

  // Map each line/phrase onto exact bar & system coordinates in the dedicated top header shelf!
  const phraseAnchors: PhraseAnchor[] = useMemo(() => {
    if (!layout || !pgForAnchors) return []
    if (score.lineBars && score.lineBars.length > 0) {
      return pgForAnchors.systems.flatMap((sys, idx) => {
        const firstBar = sys.bars[0]
        const lastBar = sys.bars[sys.bars.length - 1]
        if (!firstBar || !lastBar) return []
        const { laneLeft } = laneGeometry(sys.staff.left)
        const leftPx = showLaneColumn
          ? -(size.laneColW - cardPadX)
          : Math.max(12, laneLeft * scaleForAnchors)
        const topPx = Math.round(sys.y * scaleForAnchors) + 7
        return [
          {
            idx,
            sysIndex: sys.index,
            from: firstBar.index,
            to: lastBar.index,
            barIndex: firstBar.index,
            leftPx,
            topPx,
          },
        ]
      })
    }
    return phrases.flatMap((pr, idx) => {
      const startBar = layout.bars[pr.from]
      if (!startBar) return []
      const sys = pgForAnchors.systems.find((sy) => sy.index === startBar.system)
      if (!sys) return []
      const isFirstInSys = sys.bars[0]?.index === startBar.index
      const { laneLeft } = laneGeometry(sys.staff.left)
      const leftPx = isFirstInSys
        ? showLaneColumn
          ? -(size.laneColW - cardPadX)
          : Math.max(12, laneLeft * scaleForAnchors)
        : (startBar.x + 8) * scaleForAnchors
      const topPx = Math.round(sys.y * scaleForAnchors) + 7
      return [
        {
          idx,
          sysIndex: sys.index,
          from: pr.from,
          to: pr.to,
          barIndex: startBar.index,
          leftPx,
          topPx,
        },
      ]
    })
  }, [
    layout,
    pgForAnchors,
    phrases,
    score.lineBars,
    scaleForAnchors,
    showLaneColumn,
    size.laneColW,
    cardPadX,
  ])

  if (!fit || !layout) {
    return <div ref={stageRef} className="sv-stage" data-paginated={paginated ? 'true' : 'false'} />
  }

  const s = fit.s
  const pg = layout.pages[shown]
  const m = layout.metrics
  const pxW = fit.pageW * s
  const pxH = fit.pageH * s
  const decorActive = !paginated && decorTool.mode !== 'off'
  const hoverBarIdx = ghost && (ghost.kind === 'note' || ghost.kind === 'slot') ? ghost.bar : null

  const primaryTrackId =
    layout.focusedTrackId && layout.focusedTrackId !== 'melody' ? layout.focusedTrackId : 'melody'
  const singleMelodyMode = score.extraMelodies.length === 0 && primaryTrackId === 'melody'
  const resolveSysPrimaryInst = (sysIndex: number): MelodyInstrument | null => {
    if (!singleMelodyMode) {
      return primaryTrackId === 'melody'
        ? score.melody.instrument
        : (score.extraMelodies.find((em) => em.id === primaryTrackId)?.instrument ??
            score.melody.instrument)
    }
    const perLine = score.lineInstruments?.[sysIndex]
    if (perLine !== undefined) return perLine
    return score.hideMelodyBadge ? null : score.melody.instrument
  }

  // Unified Integrated Track Row Header Cells sharing exact [topPx, heightPx] with Right Track Bands
  const laneBadges: LaneBadgeItem[] = []
  if (showLaneColumn && pg) {
    for (const sys of pg.systems) {
      const bounds = computeTrackBounds(sys, m, score.showLyrics, layout.melodyHidden)
      if (bounds.primary) {
        const topPx = Math.round(bounds.primary.top * s)
        const heightPx = Math.max(32, Math.round(bounds.primary.bottom * s) - topPx)
        const centerOffsetPx = Math.round((sys.staff.topY + 2 * G) * s) - topPx
        const sysInst = resolveSysPrimaryInst(sys.index)
        if (sysInst !== null) {
          laneBadges.push({
            key: `${sys.index}:${primaryTrackId}`,
            sysIndex: sys.index,
            id: primaryTrackId,
            kind: 'melody',
            instrument: sysInst,
            topPx,
            heightPx,
            centerOffsetPx,
            isPrimary: primaryTrackId === 'melody',
            removable: singleMelodyMode,
          })
        } else if (activeDragKind?.kind === 'melody') {
          laneBadges.push({
            key: `${sys.index}:${primaryTrackId}`,
            sysIndex: sys.index,
            id: primaryTrackId,
            kind: 'melody',
            instrument: score.melody.instrument,
            topPx,
            heightPx,
            centerOffsetPx,
            isPrimary: true,
            unassigned: true,
          })
        }
      }
      for (const em of bounds.extras) {
        const topPx = Math.round(em.top * s)
        const heightPx = Math.max(32, Math.round(em.bottom * s) - topPx)
        const emLayout = sys.extraMelodies.find((x) => x.id === em.id)
        const centerOffsetPx = emLayout
          ? Math.round((emLayout.staff.topY + 2 * G) * s) - topPx
          : Math.round(heightPx / 2)
        laneBadges.push({
          key: `${sys.index}:${em.id}`,
          sysIndex: sys.index,
          id: em.id,
          kind: 'melody',
          instrument: em.instrument,
          topPx,
          heightPx,
          centerOffsetPx,
          isPrimary: false,
          removable: true,
        })
      }
      for (const rl of bounds.rhythms) {
        const topPx = Math.round(rl.top * s)
        const heightPx = Math.max(32, Math.round(rl.bottom * s) - topPx)
        const rlLayout = sys.rhythmRows.find((x) => x.rowId === rl.rowId)
        const centerOffsetPx = rlLayout
          ? Math.round((rlLayout.headY - 4) * s) - topPx
          : Math.round(heightPx / 2)
        laneBadges.push({
          key: `${sys.index}:${rl.rowId}`,
          sysIndex: sys.index,
          id: rl.rowId,
          kind: 'rhythm',
          instrument: rl.instrument,
          topPx,
          heightPx,
          centerOffsetPx,
          isPrimary: false,
          removable: true,
        })
      }
    }
  }

  // Smart NoteHandle anchor
  let handle: { left: number; top: number; below: boolean; valuesBelow: boolean } | null = null
  if (
    !paginated &&
    effectiveAssembly.hasStaff &&
    selection?.kind === 'note' &&
    !playing &&
    !lyric &&
    !decorActive
  ) {
    const selTid = selection.trackId ?? 'melody'
    const halfW = 148
    const scrollTop = scrollRef.current?.scrollTop ?? 0
    for (const sys of pg?.systems ?? []) {
      const em =
        layout.focusedTrackId && layout.focusedTrackId === selTid
          ? undefined
          : selTid === 'melody'
            ? undefined
            : sys.extraMelodies.find((x) => x.id === selTid)
      const notes = em ? em.notes : sys.notes
      const n = notes.find((x) => x.bar === selection.bar && x.index === selection.index)
      if (!n) continue
      const staff = em ? em.staff : sys.staff
      const aboveVirtualY = Math.min(staff.topY, n.y - m.headRy, n.stemEndY ?? n.y) - G * 0.75
      const topClearancePx = SCROLL_TOP_PAD_PX + aboveVirtualY * s - scrollTop
      const belowIt = topClearancePx < 56
      const clampedLeft = Math.max(halfW + 12, Math.min(pxW - halfW - 12, n.x * s))
      handle = belowIt
        ? {
            left: clampedLeft,
            top: (staff.solfegeY + G * 0.9) * s,
            below: true,
            valuesBelow: true,
          }
        : {
            left: clampedLeft,
            top: aboveVirtualY * s,
            below: false,
            valuesBelow: topClearancePx < 118,
          }
    }
  }

  let lyricPos: { left: number; top: number } | null = null
  if (!paginated && effectiveAssembly.hasStaff && lyric) {
    for (const sys of pg?.systems ?? []) {
      const n = sys.notes.find((x) => x.bar === lyric.bar && x.index === lyric.index)
      const lane = sys.lyricLanes[lyric.verse]
      if (n && lane) lyricPos = { left: n.x * s, top: lane.y * s }
    }
  }

  const allMelodies = [
    { id: 'melody', instrument: score.melody.instrument },
    ...score.extraMelodies.map((em) => ({ id: em.id, instrument: em.instrument })),
  ]

  // Paginated presentation mode (Stage / TV)
  if (paginated) {
    return (
      <div
        ref={stageRef}
        className="sv-stage sv-stage-paginated"
        data-stage-dark={stageDark ? 'true' : 'false'}
      >
        <div
          className="sv-paper sv-paper-paginated"
          style={{ width: pxW + PAD * 2, height: pxH + PAD * 2 }}
        >
          <div
            ref={canvasRef}
            className="sv-canvas"
            style={{ width: pxW, height: pxH }}
            data-page={shown}
            role="img"
            aria-label={`Bản nhạc trình chiếu, trang ${shown + 1} / ${pages}`}
          >
            {layout.pages.map((p) => (
              <PageView
                key={p.index}
                page={p}
                pos={p.index === shown ? 'on' : p.index < shown ? 'before' : 'after'}
                live={p.index === shown || p.index === shown + 1}
                pxW={pxW}
                pxH={pxH}
                vw={fit.pageW}
                vh={fit.pageH}
                metrics={m}
                selection={null}
                dragging={false}
                hidden={layout.melodyHidden}
                activeMelodyId={activeMelodyId}
                focusedTrackId={layout.focusedTrackId}
                showNoteNames={score.showNoteNames}
                showHandSigns={Boolean(score.showHandSigns)}
                showPercIcons={score.showPercIcons !== false}
                isEmptyScore={false}
                assembly={FULL_ASSEMBLY}
                dragZone={null}
                activeDragKind={null}
                paginated={true}
              />
            ))}
            <div ref={fxRef} className="sv-fx" aria-hidden="true">
              <div ref={playheadRef} className="band-playhead" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Continuous Scrollable Storybook Sheet
  return (
    <div ref={stageRef} className="sv-stage sv-stage-scroll">
      {/* Lush Semi-3D Musical Flower Garden Flanks matching Thư viện 100% on wide desktop screens */}
      <div className="sv-stage-garden" aria-hidden="true">
        <div
          className="sv-stage-flank sv-stage-flank-left"
          style={{ backgroundImage: `url(${ART.v17GardenLeft})` }}
        />
        <div
          className="sv-stage-flank sv-stage-flank-right"
          style={{ backgroundImage: `url(${ART.v17GardenRight})` }}
        />
      </div>
      <div ref={paperRef} className="notebook-sheet sv-paper">
        <img className="sv-flora sv-flora-tl" src={ART.corners.tl} alt="" aria-hidden="true" />
        <img className="sv-flora sv-flora-tr" src={ART.corners.tr} alt="" aria-hidden="true" />
        <img className="sv-flora sv-flora-bl" src={ART.corners.bl} alt="" aria-hidden="true" />
        <img className="sv-flora sv-flora-br" src={ART.corners.br} alt="" aria-hidden="true" />

        {sparkles.map((sp) => (
          <div
            key={sp.id}
            className="sv-snap-sparkle"
            style={{ left: sp.x, top: sp.y }}
            aria-hidden="true"
          >
            <span className="sv-sp-ring" />
            <span className="sv-sp-star sv-sp-1" />
            <span className="sv-sp-star sv-sp-2" />
            <span className="sv-sp-star sv-sp-3" />
            <span className="sv-sp-star sv-sp-4" />
          </div>
        ))}

        <PaperHeader />

        {focusMode && score.extraMelodies.length > 0 && (
          <div className="sv-focus-strip" role="tablist" aria-label="Chọn nhạc cụ để viết">
            {allMelodies.map((tr) => {
              const meta = melodyMeta(tr.instrument)
              const active = activeMelodyId === tr.id
              return (
                <button
                  key={tr.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className="sv-focus-pill"
                  onClick={() => setActiveMelody(tr.id)}
                >
                  <InstrumentArt id={tr.instrument} size={20} />
                  <span>{meta.shortName}</span>
                </button>
              )
            })}
            <button type="button" className="sv-focus-all" onClick={() => setFocusMode(false)}>
              Xem tất cả
            </button>
          </div>
        )}

        <div
          ref={scrollRef}
          className="notebook-scroll"
          data-pointer-mode={pointerMode}
          data-panning={panning ? 'true' : undefined}
          onPointerDown={onScrollPointerDown}
          onPointerMove={onScrollPointerMove}
          onPointerUp={onScrollPointerEnd}
          onPointerCancel={onScrollPointerEnd}
        >
          {effectiveAssembly.hasStaff && !assemblyReady && !playing && (
            <div className="sv-guide-pill" role="status">
              <span className="sv-guide-dot" aria-hidden="true" />
              <span>Kéo mảnh ghép từ khay bên trái thả vào trang để dựng khung nhạc</span>
            </div>
          )}

          {!effectiveAssembly.hasStaff ? (
            <div className="sv-blank-stage">
              <button
                type="button"
                className="sv-blank-drop"
                data-drag-over={dragZone?.kind === 'blank-sheet' ? 'true' : undefined}
                data-drag-beacon={
                  activeDragKind &&
                  (activeDragKind.kind === 'piece' ||
                    activeDragKind.kind === 'melody' ||
                    activeDragKind.kind === 'perc')
                    ? 'true'
                    : undefined
                }
                onClick={() => {
                  setAssemblyPiece('hasStaff', true)
                  playSnapChime(67)
                  triggerSparkleCenter()
                  showToast('Đã đặt Khuông nhạc!', 1800)
                }}
              >
                <BlankStaffIllustration />
                <span className="sv-blank-title">
                  {dragZone?.kind === 'blank-sheet'
                    ? dragZone.label
                    : 'Kéo "Khuông nhạc (5 dòng)" vào đây để bắt đầu Câu 1'}
                </span>
                <span className="sv-blank-sub">
                  Hoặc bấm &ldquo;Tạo khung nhanh&rdquo; ở khay bên trái để bắt đầu ngay
                </span>
              </button>
            </div>
          ) : (
            <>
              {assemblyReady && isEmptyScore && !playing && (
                <div className="sv-empty-banner" role="status">
                  <Icon name="not-nhac" size={16} />
                  <span>Chạm khuông hoặc kéo nốt từ tab Nốt để viết nhạc</span>
                </div>
              )}

              {layout.melodyHidden && !playing && (
                <button
                  type="button"
                  className="staff-add"
                  aria-label="Hiện khuông nhạc"
                  title="Hiện khuông nhạc"
                  onClick={showStaff}
                >
                  <svg width="34" height="28" viewBox="0 0 34 28" aria-hidden="true">
                    {[4, 9, 14, 19, 24].map((y) => (
                      <line key={y} x1="1" x2="22" y1={y} y2={y} />
                    ))}
                    <path d="M28 7v10M23 12h10" className="plus" />
                  </svg>
                </button>
              )}

              <div
                className="sv-sheet-row"
                style={{
                  width: pxW + (showLaneColumn ? size.laneColW + size.laneGap : 0),
                  minHeight: pxH,
                }}
              >
                {showLaneColumn && (
                  <div className="sv-lane-col" style={{ width: size.laneColW }}>
                    <LaneBadgesOverlay
                      items={laneBadges}
                      dropHoverKey={
                        dragZone?.kind === 'melody-lane'
                          ? `${dragZone.sysIndex}:${dragZone.trackId}`
                          : null
                      }
                      onRemoveBadge={handleRemoveBadge}
                    />
                  </div>
                )}

                <div
                  ref={canvasRef}
                  className="sv-canvas sheet-canvas"
                  style={{ width: pxW, height: pxH }}
                  data-page={0}
                  data-decor-active={decorActive ? 'true' : 'false'}
                  data-erase={eraseMode ? 'true' : 'false'}
                  data-pointer-mode={pointerMode}
                  role="img"
                  aria-label={`Bản nhạc ${score.title || 'Trang chưa đặt tên'}`}
                >
                  {pg && (
                    <TrackBandsBackdrop
                      pg={pg}
                      metrics={m}
                      scale={s}
                      score={score}
                      melodyHidden={layout.melodyHidden}
                      showLaneColumn={showLaneColumn}
                      laneColW={size.laneColW}
                      cardPadX={cardPadX}
                      primaryTrackId={primaryTrackId}
                      activeMelodyId={activeMelodyId}
                      activeDragKind={activeDragKind}
                      resolveSysPrimaryInst={resolveSysPrimaryInst}
                    />
                  )}

                  <div className="sv-score-wrap">
                    {layout.pages.map((p) => (
                      <PageView
                        key={p.index}
                        page={p}
                        pos="on"
                        live={true}
                        pxW={pxW}
                        pxH={pxH}
                        vw={fit.pageW}
                        vh={fit.pageH}
                        metrics={m}
                        selection={selection}
                        dragging={pitchDrag !== null}
                        hidden={layout.melodyHidden}
                        activeMelodyId={activeMelodyId}
                        focusedTrackId={layout.focusedTrackId}
                        showNoteNames={score.showNoteNames}
                        showHandSigns={Boolean(score.showHandSigns)}
                        showPercIcons={score.showPercIcons !== false}
                        isEmptyScore={isEmptyScore && assemblyReady}
                        assembly={effectiveAssembly}
                        dragZone={dragZone}
                        activeDragKind={activeDragKind}
                        paginated={false}
                      />
                    ))}

                    <svg
                      ref={svgRef}
                      className="sv-overlay"
                      width={pxW}
                      height={pxH}
                      viewBox={`0 0 ${fit.pageW} ${fit.pageH}`}
                      aria-hidden="true"
                    >
                      {hoverBarIdx !== null &&
                        (() => {
                          const hb = layout.bars[hoverBarIdx]
                          const hs = hb ? layout.systems[hb.system] : undefined
                          if (!hb || !hs || layout.melodyHidden) return null
                          return (
                            <rect
                              className="sv-hover-bar"
                              x={hb.x + 1.5}
                              y={hs.staff.topY - G * 0.45}
                              width={Math.max(0, hb.width - 3)}
                              height={4 * G + G * 0.9}
                              rx={6}
                              pointerEvents="none"
                            />
                          )
                        })()}

                      {pitchDrag && (
                        <PitchGhost
                          x={handleX(pg?.systems, selection, layout.focusedTrackId)}
                          y={pitchDrag.y}
                          p={pitchDrag.p}
                          staffTopY={pitchDrag.staffTopY}
                          staffLeft={pitchDrag.staffLeft}
                          staffRight={pitchDrag.staffRight}
                        />
                      )}
                      {ghost && <GhostView g={ghost} tool={tool} metrics={m} />}
                      {dragZone?.kind === 'modifier-note' && (
                        <ModifierDropOverlay zone={dragZone} />
                      )}
                      <rect
                        className="sv-hit"
                        x={0}
                        y={0}
                        width={fit.pageW}
                        height={fit.pageH}
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={() => {
                          press.current = null
                          setPitchDrag(null)
                        }}
                        onPointerLeave={() => setGhost(null)}
                      />
                    </svg>
                  </div>

                  {!playing && !decorActive && !layout.melodyHidden && pg && (
                    <AssemblySlotLayer
                      pg={pg}
                      metrics={m}
                      scale={s}
                      score={score}
                      effectiveAssembly={effectiveAssembly}
                      dragZone={dragZone}
                      activeDragKind={activeDragKind}
                      triggerSparkleAtClient={triggerSparkleAtClient}
                    />
                  )}

                  <div ref={fxRef} className="sv-fx" aria-hidden="true">
                    <div ref={playheadRef} className="band-playhead" />
                  </div>

                  {!decorActive && !layout.melodyHidden && (
                    <PhraseAndEdgeControls
                      pg={pg}
                      scale={s}
                      cardPadX={cardPadX}
                      score={score}
                      normalBars={normalBars}
                      playing={playing}
                      phraseAnchors={phraseAnchors}
                      activePhraseIdx={activePhraseIdx}
                      loopingPhraseIdx={loopingPhraseIdx}
                      setActivePhraseIdx={setActivePhraseIdx}
                      setLoopingPhraseIdx={setLoopingPhraseIdx}
                      triggerSparkleAtClient={triggerSparkleAtClient}
                    />
                  )}

                  {barMenu && !playing && (
                    <BarActionsPopover barMenu={barMenu} onClose={() => setBarMenu(null)} />
                  )}

                  {handle && (
                    <NoteHandle
                      left={handle.left}
                      top={handle.top}
                      below={handle.below}
                      valuesBelow={handle.valuesBelow}
                    />
                  )}
                  {lyric && lyricPos && (
                    <LyricInput
                      slot={lyric}
                      left={lyricPos.left}
                      top={lyricPos.top}
                      fontPx={Math.max(14, (m.lyricFontPx * s) | 0)}
                      onMove={setLyric}
                    />
                  )}
                </div>
              </div>

              {normalBars < MAX_SCORE_BARS &&
                !playing &&
                (activeDragKind &&
                ((activeDragKind.kind === 'piece' && activeDragKind.piece === 'staff') ||
                  activeDragKind.kind === 'melody' ||
                  activeDragKind.kind === 'perc') ? (
                  <div className="sv-footer-add">
                    <button
                      ref={appendDropRef}
                      type="button"
                      className="sv-append-drop"
                      data-drag-over={dragZone?.kind === 'append-zone' ? 'true' : undefined}
                      data-drag-beacon="true"
                      onClick={handleAppendSystem}
                    >
                      <BlankStaffIllustration />
                      <span className="sv-append-title">
                        {dragZone?.kind === 'append-zone'
                          ? dragZone.label
                          : '+ Thả vào đây để thêm Câu / dòng nhạc mới'}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="sv-append-phrase-wrap">
                    <button
                      type="button"
                      className="sv-footer-phrase-btn sv-add-phrase-btn"
                      title="Thêm 1 câu nhạc mới (4 ô nhịp)"
                      onClick={handleAppendSystem}
                    >
                      <span>+ Thêm câu mới</span>
                    </button>
                  </div>
                ))}
            </>
          )}

          <TextbookFooterIllustration playing={playing} />
        </div>
      </div>
    </div>
  )
}
