import {
  MAX_SCORE_BARS,
  type MelodyInstrument,
  type PercId,
  type ScoreTimeSig,
} from '@vonhac/contracts'
import {
  addBar,
  addMelodyTrack,
  barCount,
  barTickX,
  capacityOf,
  clearBar,
  clearRhythmHit,
  duplicateBar,
  type ExtraMelodySystemLayout,
  hasPickup,
  hitTestScore,
  ledgerSteps,
  locateInSystem,
  melodyTrackBars,
  midiToStep,
  noteName,
  removeNoteOnTrack,
  type ScoreBarLayout,
  type ScoreHit,
  type ScoreNoteLayout,
  type ScorePageLayout,
  type ScoreSystemLayout,
  setMelodyTrackInstrument,
  setTimeSig,
  startTicks,
  ticksUsed,
} from '@vonhac/core'
import {
  memo,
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
  onEditorFx,
  type SheetAssembly,
  select,
  setActiveMelody,
  setAssemblyPiece,
  setFocusMode,
  showStaff,
  useEditor,
} from '@/entities/score'
import { DecorLayer, useDecorTool } from '@/features/canvas-decor'
import { hearSelected, NoteHandle, setPitch } from '@/features/edit-note'
import { LyricInput, type LyricSlot } from '@/features/lyrics-edit'
import { type DragKind, landingTick, placeAt, registerDropTarget } from '@/features/place-note'
import {
  getPlayback,
  play,
  playPhrase,
  setLiveTrack,
  setRange,
  subscribePlayhead,
  usePlayback,
} from '@/features/playback'
import { addRow, setInstrument, snapTick, tapRhythm } from '@/features/rhythm-edit'
import { ART } from '@/shared/assets/art'
import { audio, previewPerc } from '@/shared/audio'
import { melodyMeta, percMeta } from '@/shared/lib/bandMeta'
import { showToast } from '@/shared/lib/toast'
import { usePrefs } from '@/shared/settings/prefs'
import { Icon, InstrumentArt } from '@/shared/ui'
import { clearTextCache, type Fit, fitScore, fitScrollableScore, G } from './fit'
import { Accidental, Beam, Clef, Flags, Rest, Tie, TimeSig } from './Glyphs'
import { type LaneBadgeItem, LaneBadgesOverlay, PaperHeader } from './LaneControls'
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

const PAD = 14
const LANE_COL_W_DESKTOP = 104
const LANE_COL_W_COMPACT = 68
const SCROLL_TOP_PAD_PX = 40

/** Saturated elementary rainbow notehead palette (C..B). */
const V8_NOTE_FILL: Record<number, string> = {
  0: '#ee3b3b', // Đô
  2: '#ff8a1d', // Rê
  4: '#f2c200', // Mi
  5: '#22b14c', // Pha
  7: '#00a8b5', // Son
  9: '#2b75f0', // La
  11: '#8e44ec', // Si
}

/** High-contrast solfège badge ink per pitch class. */
const SOLFEGE_INK: Record<number, string> = {
  0: '#c62828', // Đô
  2: '#c25900', // Rê
  4: '#8a6300', // Mi
  5: '#1b7a38', // Pha
  7: '#007882', // Son
  9: '#1d5bbf', // La
  11: '#6e28b5', // Si
}

/** Soft pastel pill tint behind each solfège badge. */
const SOLFEGE_BG: Record<number, string> = {
  0: '#fff1f1',
  2: '#fff6eb',
  4: '#fefce8',
  5: '#effdf3',
  7: '#ecfeff',
  9: '#eff6ff',
  11: '#f5f3ff',
}

function v8PitchColor(midi: number): string {
  const pc = ((midi % 12) + 12) % 12
  return V8_NOTE_FILL[pc] ?? '#231914'
}

/** True when a verse-0 lyric syllable duplicates the note's Vietnamese solfège name (including Fa/Pha). */
function matchesNoteSolfege(lyric: string | undefined, midi: number): boolean {
  if (!lyric) return false
  const clean = lyric.trim().toLowerCase()
  if (!clean) return false
  const expected = noteName(midi).toLowerCase()
  return clean === expected || (expected === 'pha' && clean === 'fa')
}

type Ghost =
  | {
      kind: 'note'
      x: number
      y: number
      p: number
      rest: boolean
      bar: number
      ledgers: number[]
      staffTopY: number
      staffLeft: number
      staffRight: number
    }
  | { kind: 'slot'; x: number; y: number; w: number; bar: number }
  | { kind: 'lane'; x: number; y: number }
  | null

type DragDropZone =
  | { kind: 'blank-sheet'; label: string }
  | { kind: 'append-zone'; label: string }
  | { kind: 'clef-slot' }
  | { kind: 'timesig-slot'; sig?: ScoreTimeSig }
  | { kind: 'barline-edge' }
  | { kind: 'endbar-slot' }
  | { kind: 'lane-badge'; trackId: string }
  | null

interface SparkleBurst {
  id: number
  x: number
  y: number
}

const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function playSnapChime(baseMidi = 72) {
  void audio.unlock()
  const t = audio.now() + 0.008
  audio.noteWith('xylophone', baseMidi, t, 0.22)
  audio.noteWith('xylophone', baseMidi + 4, t + 0.055, 0.3)
}

function playFanfareChime() {
  void audio.unlock()
  const t = audio.now() + 0.01
  const notes = [72, 76, 79, 84]
  notes.forEach((midi, idx) => {
    audio.noteWith('xylophone', midi, t + idx * 0.07, idx === notes.length - 1 ? 0.55 : 0.26)
  })
}

/** Spiral binding loops along the top edge of the notebook sheet. */
function SpiralBinding() {
  return (
    <div className="sv-spiral" aria-hidden="true">
      <svg
        className="sv-spiral-svg"
        viewBox="0 0 1000 24"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {Array.from({ length: 24 }, (_, i) => {
          const x = 24 + i * 41.4
          return (
            <g key={x}>
              <circle cx={x} cy={17} r={4.2} className="sv-spiral-hole" />
              <path
                d={`M ${x - 4} 17 C ${x - 5} 3, ${x + 5} 3, ${x + 4} 17`}
                className="sv-spiral-wire"
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function BlankStaffIllustration() {
  return (
    <div className="sv-blank-icons" aria-hidden="true">
      <span className="sv-blank-mini-staff">
        <svg width="46" height="28" viewBox="0 0 46 28" aria-hidden="true">
          {[4, 9, 14, 19, 24].map((y) => (
            <line key={y} x1="3" x2="43" y1={y} y2={y} stroke="#475569" strokeWidth="1.4" />
          ))}
        </svg>
      </span>
      <span className="sv-blank-plus">+</span>
      <span className="sv-blank-inst-pill">
        <InstrumentArt id="piano" size={24} />
      </span>
      <span className="sv-blank-inst-pill">
        <InstrumentArt id="sao" size={24} />
      </span>
      <span className="sv-blank-inst-pill">
        <InstrumentArt id="trong" size={24} />
      </span>
    </div>
  )
}

/**
 * V8 Jigsaw Storybook Sheet Stage:
 * - Clean top playback + blank/phrase header (NO floating bottom capsule, NO bloated settings popover!)
 * - Blank-sheet & mid-assembly drag-and-drop canvas with snap chimes, sparkle bursts & assembly fanfare
 * - Crystal-clear `▶ Câu N` phrase badges vs `Ô M` bar labels with beat-fill dots
 * - Tall balanced classical engraving with vibrant tilted rainbow noteheads, calligraphic flags & solfège pills.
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
  const focusMode = useEditor((s) => s.focusMode)
  const hideStaff = useEditor((s) => s.hideStaff)
  const playing = usePlayback((p) => p.playing)
  const decorTool = useDecorTool()
  const big = usePrefs().staffZoom > 1

  const paperRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const fxRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)

  const [size, setSize] = useState({ w: 0, h: 0, vh: 720, laneColW: LANE_COL_W_DESKTOP })
  const [fontsTick, setFontsTick] = useState(0)
  const [ghost, setGhost] = useState<Ghost>(null)
  const [dragZone, setDragZone] = useState<DragDropZone>(null)
  const [sparkles, setSparkles] = useState<SparkleBurst[]>([])
  const [lyric, setLyric] = useState<LyricSlot | null>(null)
  const [barMenu, setBarMenu] = useState<{ bar: number; left: number; top: number } | null>(null)
  const [pitchDrag, setPitchDrag] = useState<{
    y: number
    p: number
    trackId?: string
    staffTopY: number
    staffLeft: number
    staffRight: number
  } | null>(null)
  const lastBar = useRef<number | null>(null)
  const lastSystem = useRef<number>(-1)
  const sparkleSeq = useRef(0)

  const effectiveAssembly: SheetAssembly = paginated ? FULL_ASSEMBLY : assembly
  const assemblyReady = isAssemblyReady(effectiveAssembly)
  const effectiveFocusTrackId =
    focusMode && score.extraMelodies.length > 0 ? activeMelodyId : undefined
  const showLaneColumn = !paginated && !hideStaff && effectiveAssembly.hasStaff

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
      const compact = window.innerWidth <= 900
      const laneColW = compact ? LANE_COL_W_COMPACT : LANE_COL_W_DESKTOP
      const laneReserve = showLaneColumn ? laneColW : 0
      if (paginated) {
        setSize({
          w: Math.max(320, r.width - 80 - laneReserve),
          h: Math.max(180, r.height - 64),
          vh: window.innerHeight,
          laneColW,
        })
      } else {
        const horizPad = compact ? 14 : 30
        const innerPad = compact ? 22 : 46
        const sheetW = Math.min(Math.max(320, r.width - horizPad), 1640)
        setSize({
          w: Math.max(300, sheetW - innerPad - laneReserve),
          h: Math.max(180, r.height - 20),
          vh: window.innerHeight,
          laneColW,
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

  // ---- Zero-React-Render Playback Sync (DOM attributes + GPU translate3d only!) ----
  const barHiMapRef = useRef<Map<number, Element>>(new Map())
  const noteMapRef = useRef<Map<string, Element>>(new Map())
  const hitMapRef = useRef<Map<string, { x: number; y: number; inst: PercId }>>(new Map())
  const badgeMapRef = useRef<Map<string, HTMLElement[]>>(new Map())

  const rebuildDomCaches = useCallback(() => {
    const canvas = canvasRef.current
    const barMap = new Map<number, Element>()
    const noteMap = new Map<string, Element>()
    const hitMap = new Map<string, { x: number; y: number; inst: PercId }>()
    const badgeMap = new Map<string, HTMLElement[]>()

    if (canvas) {
      for (const el of canvas.querySelectorAll('.bar-hi[data-hi]')) {
        barMap.set(Number(el.getAttribute('data-hi')), el)
      }
      for (const el of canvas.querySelectorAll('.note[data-n]')) {
        const k = el.getAttribute('data-n')
        if (k) noteMap.set(k, el)
      }
      for (const el of canvas.querySelectorAll('.hit[data-h]')) {
        const k = el.getAttribute('data-h')
        const x = Number(el.getAttribute('data-px'))
        const y = Number(el.getAttribute('data-py'))
        const inst = el.getAttribute('data-inst') as PercId | null
        if (k && inst && Number.isFinite(x) && Number.isFinite(y)) {
          hitMap.set(k, { x, y, inst })
        }
      }
    }
    if (stageRef.current) {
      for (const el of stageRef.current.querySelectorAll<HTMLElement>('[data-track-badge]')) {
        const id = el.dataset.trackBadge
        if (!id) continue
        const list = badgeMap.get(id)
        if (list) list.push(el)
        else badgeMap.set(id, [el])
      }
    }
    barHiMapRef.current = barMap
    noteMapRef.current = noteMap
    hitMapRef.current = hitMap
    badgeMapRef.current = badgeMap
  }, [])

  const placeHi = useCallback(() => {
    for (const el of barHiMapRef.current.values()) {
      if (el.hasAttribute('data-on')) el.removeAttribute('data-on')
    }
    const bar = lastBar.current
    if (bar !== null) {
      barHiMapRef.current.get(bar)?.setAttribute('data-on', 'true')
    }
  }, [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuild DOM caches when staff visibility changes
  useLayoutEffect(() => {
    if (layout) {
      rebuildDomCaches()
      placeHi()
    }
  }, [layout, assembly.hasStaff, rebuildDomCaches, placeHi])

  useEffect(() => {
    let lastBeamH = -1
    let lastBeamX = Number.NaN
    let lastBeamY = Number.NaN
    let beamVisible = false
    let burstCursor = 0
    const soundingCounts = new Map<string, number>()

    const pool: HTMLDivElement[] = []
    if (fxRef.current) {
      for (let i = 0; i < 6; i++) {
        const d = document.createElement('div')
        d.className = 'pic-burst'
        fxRef.current.appendChild(d)
        pool.push(d)
      }
    }

    const setTrackSounding = (trackId: string, delta: 1 | -1) => {
      const prev = soundingCounts.get(trackId) ?? 0
      const next = Math.max(0, prev + delta)
      soundingCounts.set(trackId, next)
      if (prev > 0 === next > 0) return
      const badges = badgeMapRef.current.get(trackId)
      if (!badges) return
      const curSys = String(Math.max(0, lastSystem.current))
      for (const badge of badges) {
        if (next > 0 && badge.dataset.sysBadge === curSys) badge.dataset.sounding = 'true'
        else if (badge.hasAttribute('data-sounding')) badge.removeAttribute('data-sounding')
      }
    }

    let scrollRafId: number | null = null
    let pendingScrollSys: { y: number; height: number } | null = null

    const cancelPendingScroll = () => {
      pendingScrollSys = null
      if (scrollRafId !== null) {
        cancelAnimationFrame(scrollRafId)
        scrollRafId = null
      }
    }

    const scheduleSystemScroll = (sysLayout: { y: number; height: number }) => {
      pendingScrollSys = sysLayout
      if (scrollRafId !== null) return
      scrollRafId = requestAnimationFrame(() => {
        scrollRafId = null
        const target = pendingScrollSys
        pendingScrollSys = null
        const sc = scrollRef.current
        if (!target || !sc || !fit) return
        const top = Math.max(0, target.y * fit.s)
        const bottom = SCROLL_TOP_PAD_PX + (target.y + target.height) * fit.s
        if (top < sc.scrollTop || bottom > sc.scrollTop + sc.clientHeight - 32) {
          sc.scrollTo({ top, behavior: reduced() ? 'auto' : 'smooth' })
        }
      })
    }

    const unsub = subscribePlayhead((ev) => {
      const beam = playheadRef.current
      if (ev.kind === 'bar') {
        lastBar.current = ev.bar
        placeHi()
        const barLayout = layout?.bars[ev.bar]
        if (paginated && onPage && barLayout && barLayout.page !== shown) {
          onPage(barLayout.page)
        } else if (!paginated && barLayout && barLayout.system !== lastSystem.current) {
          lastSystem.current = barLayout.system
          const sysLayout = layout?.systems[barLayout.system]
          if (sysLayout && fit) {
            scheduleSystemScroll(sysLayout)
          }
        }
        return
      }
      if (ev.kind === 'start' || ev.kind === 'stop') {
        cancelPendingScroll()
        lastBar.current = null
        lastSystem.current = -1
        lastBeamH = -1
        lastBeamX = Number.NaN
        lastBeamY = Number.NaN
        soundingCounts.clear()
        for (const el of noteMapRef.current.values()) {
          if (el.hasAttribute('data-on')) el.removeAttribute('data-on')
        }
        for (const list of badgeMapRef.current.values()) {
          for (const el of list) el.removeAttribute('data-sounding')
        }
        if (beam && beamVisible) {
          beam.style.opacity = '0'
          beamVisible = false
        }
        placeHi()
        return
      }
      const e = ev.e

      if (ev.kind === 'on' && beam && layout && fit) {
        const barLayout = layout.bars[e.bar]
        const sysLayout = barLayout ? layout.systems[barLayout.system] : undefined
        if (barLayout && sysLayout && (!paginated || barLayout.page === shown)) {
          const tickInBar = Math.max(0, Math.min(barLayout.ticks, e.tick - barLayout.startTick))
          const vx = barLayout.innerX + layout.metrics.headInset + barTickX(barLayout, tickInBar)
          const pxX = Math.round(vx * fit.s)
          const pxY = Math.round((sysLayout.y + G * 0.5) * fit.s)
          const pxH = Math.round((sysLayout.height - layout.metrics.systemGap - G * 0.5) * fit.s)
          if (pxH !== lastBeamH) {
            beam.style.height = `${pxH}px`
            lastBeamH = pxH
          }
          if (pxX !== lastBeamX || pxY !== lastBeamY) {
            beam.style.transform = `translate3d(${pxX - 13}px, ${pxY}px, 0)`
            lastBeamX = pxX
            lastBeamY = pxY
          }
          if (!beamVisible) {
            beam.style.opacity = '1'
            beamVisible = true
          }
        }
      }

      if (!e.rest) {
        setTrackSounding(e.track, ev.kind === 'on' ? 1 : -1)
      }

      if (e.midi !== null || e.track === 'melody' || e.track.startsWith('m')) {
        if (e.rest) return
        const key = e.track === 'melody' ? `${e.bar}:${e.index}` : `${e.track}:${e.bar}:${e.index}`
        const el = noteMapRef.current.get(key)
        if (ev.kind === 'on') el?.setAttribute('data-on', 'true')
        else el?.removeAttribute('data-on')
        return
      }

      if (ev.kind !== 'on' || e.rest || reduced() || !fit || pool.length === 0) return
      const hit = hitMapRef.current.get(`${e.track}:${e.bar}:${e.index}`)
      if (!hit) return
      const fx = pool[burstCursor % pool.length] as HTMLDivElement
      burstCursor += 1
      const cx = Math.round(hit.x * fit.s - 14)
      const cy = Math.round(hit.y * fit.s - 14)
      fx.animate(
        [
          { transform: `translate3d(${cx}px, ${cy}px, 0) scale(0.7)`, opacity: 0.9 },
          { transform: `translate3d(${cx}px, ${cy}px, 0) scale(1.65)`, opacity: 0 },
        ],
        { duration: 240, easing: 'ease-out' },
      )
    })

    return () => {
      cancelPendingScroll()
      unsub()
      for (const d of pool) d.remove()
    }
  }, [layout, shown, onPage, placeHi, fit, paginated])

  // ---- fx: pop on place, wiggle on refusal ----
  useEffect(() => {
    return onEditorFx((fx) => {
      if (reduced()) return
      requestAnimationFrame(() => {
        const svg = canvasRef.current
        if (!svg) return
        if (fx.kind === 'placed') {
          const sel = fx.row
            ? `[data-h="${fx.row}:${fx.bar}:${fx.index}"] .pop`
            : fx.trackId && fx.trackId !== 'melody'
              ? `[data-n="${fx.trackId}:${fx.bar}:${fx.index}"] .pop`
              : `[data-n="${fx.bar}:${fx.index}"] .pop`
          svg
            .querySelector(sel)
            ?.animate(
              [
                { transform: 'scale(0.4)', opacity: 0.2 },
                { transform: 'scale(1.15)', opacity: 1 },
                { transform: 'scale(1)' },
              ],
              { duration: 240, easing: 'ease-out' },
            )
        } else if (fx.bar !== null) {
          for (const el of svg.querySelectorAll(`[data-bar="${fx.bar}"]`)) {
            el.animate(
              [
                { transform: 'translateX(0)' },
                { transform: 'translateX(-5px)' },
                { transform: 'translateX(5px)' },
                { transform: 'translateX(-3px)' },
                { transform: 'translateX(0)' },
              ],
              { duration: 300 },
            )
          }
        }
      })
    })
  }, [])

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
            y: rl.top + G * 0.2,
            w: sys.staff.right - sys.header.startX,
            bar: h.bar,
          }
        }
        const d = getEditor().tool
        const dd = d.dot ? (d.base * 3) / 2 : d.base
        const t = snapTick(capacityOf(s, h.bar), h.tick, dd)
        const x0 = bar.innerX + m.headInset + barTickX(bar, t) - G * 0.7
        const x1 = bar.innerX + m.headInset + barTickX(bar, Math.min(bar.ticks, t + dd)) - G * 0.7
        return {
          kind: 'slot',
          x: x0,
          y: rl.top + G * 0.2,
          w: Math.max(G * 1.2, x1 - x0),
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
    let cur = getEditor().score
    let changed = false
    for (let i = 0; i < 4; i++) {
      const r = addBar(cur)
      if (!r.ok) {
        if (!changed) apply(r)
        break
      }
      cur = r.score
      changed = true
    }
    if (changed) {
      commit(cur)
      const phraseNum = Math.max(2, Math.ceil((barCount(cur) - (hasPickup(cur) ? 1 : 0)) / 4))
      playSnapChime(72)
      showToast(`Đã thêm Câu ${phraseNum}!`, 1800)
    }
  }, [])

  const press = useRef<{
    id: number
    x: number
    y: number
    hit: ScoreHit
    dragging: boolean
  } | null>(null)

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || playing || paginated) return
    if (barMenu) setBarMenu(null)
    const h = hitAt(e.clientX, e.clientY)
    if (!h) return
    if (lyric && h.kind !== 'lyric') setLyric(null)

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
    if (paginated) return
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
          const t = locateInSystem(layout, pr.hit.system, v.x, v.y, tid)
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
    if (e.pointerType === 'touch' || playing) return
    const g = ghostFor(hitAt(e.clientX, e.clientY))
    setGhost((cur) => (sameGhost(cur, g) ? cur : g))
  }

  const onPointerUp = (e: React.PointerEvent) => {
    if (paginated) return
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
    if (Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > 12) return
    if (h.kind === 'staff-position') {
      if (!isAssemblyReady(getEditor().assembly)) assembleAll()
      placeAt(h.bar, h.tick, h.pitch, h.trackId ?? 'melody')
    } else if (h.kind === 'rhythm') {
      tapRhythm(h.row, h.bar, h.tick)
    } else if (h.kind === 'lyric') {
      select(null)
      setLyric({ verse: h.verse, bar: h.bar, index: h.index })
    } else {
      select(null)
    }
    if (e.pointerType !== 'touch') setGhost(ghostFor(hitAt(e.clientX, e.clientY)))
  }

  // Detect if client (x, y) is over an existing melody lane badge
  const findMelodyBadgeAt = useCallback((clientX: number, clientY: number): string | null => {
    const root = paperRef.current
    if (!root) return null
    for (const el of root.querySelectorAll<HTMLElement>(
      '[data-lane-badge-track][data-lane-kind="melody"]',
    )) {
      const r = el.getBoundingClientRect()
      if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
        return el.dataset.laneBadgeTrack ?? null
      }
    }
    return null
  }, [])

  // Silky drag-and-drop target for ALL DragKinds (jigsaw pieces, notes, melody & perc instruments!)
  useEffect(() => {
    if (paginated) return
    const insidePaper = (x: number, y: number) => {
      const r = paperRef.current?.getBoundingClientRect()
      if (!r) return false
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    }

    return registerDropTarget({
      hover: (x, y, kind) => {
        if (!insidePaper(x, y)) {
          setGhost(null)
          setDragZone(null)
          return false
        }
        const ed = getEditor()
        const hasStaff = ed.assembly.hasStaff

        if (kind.kind === 'piece') {
          setGhost(null)
          if (kind.piece === 'staff') {
            setDragZone(
              hasStaff
                ? { kind: 'append-zone', label: 'Thả để thêm Câu mới (+4 ô nhịp)' }
                : { kind: 'blank-sheet', label: 'Thả Khuông nhạc vào đây để bắt đầu Câu 1' },
            )
            return true
          }
          if (kind.piece === 'clef') {
            setDragZone(
              hasStaff
                ? { kind: 'clef-slot' }
                : { kind: 'blank-sheet', label: 'Thả để đặt Khóa Son trên Khuông nhạc' },
            )
            return true
          }
          if (kind.piece === 'timesig') {
            setDragZone(
              hasStaff
                ? { kind: 'timesig-slot', sig: kind.sig }
                : { kind: 'blank-sheet', label: `Thả để đặt nhịp ${kind.sig ?? '2/4'}` },
            )
            return true
          }
          if (kind.piece === 'barline') {
            setDragZone(
              hasStaff
                ? { kind: 'barline-edge' }
                : { kind: 'blank-sheet', label: 'Thả để thêm Ô nhịp' },
            )
            return true
          }
          if (kind.piece === 'endbar') {
            setDragZone(
              hasStaff
                ? { kind: 'endbar-slot' }
                : { kind: 'blank-sheet', label: 'Thả để đặt Vạch kết ||' },
            )
            return true
          }
        }

        if (kind.kind === 'melody') {
          setGhost(null)
          const meta = melodyMeta(kind.instrument)
          if (!hasStaff) {
            setDragZone({ kind: 'blank-sheet', label: `Thả để bắt đầu với ${meta.shortName}` })
            return true
          }
          const badgeTrack = findMelodyBadgeAt(x, y)
          if (badgeTrack) {
            setDragZone({ kind: 'lane-badge', trackId: badgeTrack })
            return true
          }
          setDragZone({ kind: 'append-zone', label: `Thả để thêm làn ${meta.shortName}` })
          return true
        }

        if (kind.kind === 'perc') {
          const meta = percMeta(kind.id as PercId)
          if (!hasStaff) {
            setGhost(null)
            setDragZone({ kind: 'blank-sheet', label: `Thả để thêm ${meta.shortName}` })
            return true
          }
          const h = hitAt(x, y)
          if (h?.kind === 'rhythm') {
            setDragZone(null)
            const g = ghostFor(h, kind)
            setGhost((cur) => (sameGhost(cur, g) ? cur : g))
            return true
          }
          setGhost(null)
          setDragZone({ kind: 'append-zone', label: `Thả để thêm hàng ${meta.shortName}` })
          return true
        }

        // kind.kind === 'value'
        if (!hasStaff) {
          setGhost(null)
          setDragZone({ kind: 'blank-sheet', label: 'Thả nốt để tự dựng khung nhạc và đặt nốt!' })
          return true
        }
        setDragZone(null)
        const h = hitAt(x, y)
        const g = ghostFor(h, kind)
        setGhost((cur) => (sameGhost(cur, g) ? cur : g))
        return g !== null && g.kind !== 'lane'
      },

      drop: (x, y, kind) => {
        setGhost(null)
        setDragZone(null)
        if (!insidePaper(x, y)) return false
        const ed = getEditor()
        const wasReady = isAssemblyReady(ed.assembly)

        if (kind.kind === 'piece') {
          if (kind.piece === 'staff') {
            if (!ed.assembly.hasStaff) {
              setAssemblyPiece('hasStaff', true)
              playSnapChime(67)
              triggerSparkleAtClient(x, y)
              showToast('Đã đặt Khuông nhạc!', 1800)
            } else {
              handleAppendSystem()
              triggerSparkleAtClient(x, y)
            }
            return true
          }
          if (kind.piece === 'clef') {
            setAssemblyPiece('hasClef', true)
            triggerSparkleAtClient(x, y)
            if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
            else playSnapChime(69)
            showToast('Đã đặt Khóa Son!', 1800)
            return true
          }
          if (kind.piece === 'timesig') {
            const sig = kind.sig ?? ed.score.timeSig
            apply(setTimeSig(getEditor().score, sig))
            setAssemblyPiece('hasTimeSig', true)
            triggerSparkleAtClient(x, y)
            if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
            else playSnapChime(71)
            showToast(`Đã chọn nhịp ${sig}!`, 1800)
            return true
          }
          if (kind.piece === 'barline') {
            setAssemblyPiece('hasStaff', true)
            const r = addBar(getEditor().score)
            if (apply(r)) {
              playSnapChime(65)
              triggerSparkleAtClient(x, y)
              showToast('Đã thêm 1 Ô nhịp!', 1800)
            }
            return true
          }
          if (kind.piece === 'endbar') {
            setAssemblyPiece('hasEndBar', true)
            triggerSparkleAtClient(x, y)
            if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
            else playSnapChime(72)
            showToast('Đã đặt Vạch kết ||!', 1800)
            return true
          }
        }

        if (kind.kind === 'melody') {
          const meta = melodyMeta(kind.instrument)
          void audio.unlock()
          audio.noteWith(kind.instrument, 72, audio.now() + 0.01, 0.45)
          triggerSparkleAtClient(x, y)
          if (!ed.assembly.hasStaff) {
            apply(setMelodyTrackInstrument(ed.score, 'melody', kind.instrument))
            setLiveTrack('melody', { instrument: kind.instrument })
            assembleAll()
            playFanfareChime()
            showToast(`Đã dựng khung với ${meta.shortName}!`, 1800)
            return true
          }
          const badgeTrack = findMelodyBadgeAt(x, y)
          if (badgeTrack) {
            if (apply(setMelodyTrackInstrument(ed.score, badgeTrack, kind.instrument))) {
              setLiveTrack(badgeTrack, { instrument: kind.instrument })
              showToast(`Đã đổi sang ${meta.shortName}!`, 1800)
            }
            return true
          }
          const beforeIds = new Set(ed.score.extraMelodies.map((m) => m.id))
          const res = addMelodyTrack(ed.score, kind.instrument)
          if (apply(res) && res.ok) {
            showStaff()
            const added = res.score.extraMelodies.find((m) => !beforeIds.has(m.id))
            if (added) setActiveMelody(added.id)
            showToast(`Đã thêm ${meta.shortName}!`, 1800)
          }
          return true
        }

        if (kind.kind === 'perc') {
          const percId = kind.id as PercId
          previewPerc(percId, true)
          triggerSparkleAtClient(x, y)
          if (!ed.assembly.hasStaff) {
            assembleAll()
            addRow(percId)
            showToast(`Đã thêm ${percMeta(percId).shortName}!`, 1800)
            return true
          }
          const h = hitAt(x, y)
          if (h?.kind === 'rhythm') {
            setInstrument(h.row, percId)
            showToast(`Đã đổi sang ${percMeta(percId).shortName}!`, 1800)
            return true
          }
          if (addRow(percId)) {
            showToast(`Đã thêm ${percMeta(percId).shortName}!`, 1800)
          }
          return true
        }

        // kind.kind === 'value'
        if (!ed.assembly.hasStaff) {
          assembleAll()
          playFanfareChime()
          triggerSparkleAtClient(x, y)
          return placeAt(0, 0, 60, 'melody')
        }
        const h = hitAt(x, y)
        if (!h) return false
        if (!wasReady) assembleAll()
        if (h.kind === 'staff-position') {
          triggerSparkleAtClient(x, y)
          return placeAt(h.bar, h.tick, h.pitch, h.trackId ?? 'melody')
        }
        if (h.kind === 'rhythm') {
          triggerSparkleAtClient(x, y)
          return tapRhythm(h.row, h.bar, h.tick)
        }
        return false
      },

      leave: () => {
        setGhost(null)
        setDragZone(null)
      },
    })
  }, [hitAt, ghostFor, paginated, findMelodyBadgeAt, handleAppendSystem, triggerSparkleAtClient])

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

  const emptyExtraIds = useMemo(() => {
    const set = new Set<string>()
    for (const em of score.extraMelodies) {
      if (em.bars.every((b) => b.length === 0)) set.add(em.id)
    }
    return set
  }, [score.extraMelodies])

  const isEmptyScore = totalNotes === 0 && totalHits === 0
  const normalBars = barCount(score) - (hasPickup(score) ? 1 : 0)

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
  const primaryBars = melodyTrackBars(score, primaryTrackId) ?? score.melody.bars

  // Left instrument identity cards for EVERY system
  const laneBadges: LaneBadgeItem[] = []
  if (showLaneColumn && pg) {
    const primaryInst =
      primaryTrackId === 'melody'
        ? score.melody.instrument
        : (score.extraMelodies.find((em) => em.id === primaryTrackId)?.instrument ??
          score.melody.instrument)
    for (const sys of pg.systems) {
      laneBadges.push({
        key: `${sys.index}:${primaryTrackId}`,
        sysIndex: sys.index,
        id: primaryTrackId,
        kind: 'melody',
        instrument: primaryInst,
        topPx: (sys.staff.topY + 2 * G) * s,
        isPrimary: primaryTrackId === 'melody',
      })
      for (const em of sys.extraMelodies) {
        laneBadges.push({
          key: `${sys.index}:${em.id}`,
          sysIndex: sys.index,
          id: em.id,
          kind: 'melody',
          instrument: em.instrument,
          topPx: (em.staff.topY + 2 * G) * s,
          isPrimary: false,
        })
      }
      for (const rl of sys.rhythmRows) {
        laneBadges.push({
          key: `${sys.index}:${rl.rowId}`,
          sysIndex: sys.index,
          id: rl.rowId,
          kind: 'rhythm',
          instrument: rl.instrument,
          topPx: (rl.top + rl.height * 0.5) * s,
          isPrimary: false,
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

  const firstSys = pg?.systems[0]
  const lastSys = pg?.systems[pg.systems.length - 1]
  const lastBarOfSheet = lastSys?.bars[lastSys.bars.length - 1]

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
                isEmptyScore={false}
                emptyExtraIds={emptyExtraIds}
                assembly={FULL_ASSEMBLY}
                dragZone={null}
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

  // V8 Scrollable Spiral Storybook Sheet
  return (
    <div ref={stageRef} className="sv-stage sv-stage-scroll">
      <div ref={paperRef} className="notebook-sheet sv-paper">
        <SpiralBinding />

        {/* Subtle corner florals strictly at bottom corners */}
        <img className="sv-flora sv-flora-bl" src={ART.corners.bl} alt="" aria-hidden="true" />
        <img className="sv-flora sv-flora-br" src={ART.corners.br} alt="" aria-hidden="true" />

        {/* Game-like snap sparkle bursts (CSS transform/opacity only) */}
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

        {/* Ultra-clean V8 Top Sheet Strip (Play, Dừng từng câu, Tốc độ·Điệu nền popover, + Trang trắng, + Câu mới) */}
        <PaperHeader onAppendPhrase={handleAppendSystem} />

        {/* Focus-mode instrument switcher strip (ONLY when Chỉ 1 dòng is active) */}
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
              Xem cả ban
            </button>
          </div>
        )}

        <div ref={scrollRef} className="notebook-scroll">
          {/* Friendly blue guidance pill while sheet assembly is incomplete */}
          {!assemblyReady && !playing && (
            <div className="sv-guide-pill" role="status">
              <span className="sv-guide-dot" aria-hidden="true" />
              <span>Kéo mảnh ghép từ khay bên trái thả vào trang để dựng khung nhạc</span>
            </div>
          )}

          {/* BLANK-PAGE JIGSAW CANVAS (!assembly.hasStaff) */}
          {!effectiveAssembly.hasStaff ? (
            <div className="sv-blank-stage">
              <button
                type="button"
                className="sv-blank-drop"
                data-drag-over={dragZone?.kind === 'blank-sheet' ? 'true' : undefined}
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
                  Hoặc bấm &ldquo;Dựng khung sẵn&rdquo; ở khay gỗ bên trái để bắt đầu ngay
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
                  width: pxW + (showLaneColumn ? size.laneColW : 0),
                  minHeight: pxH,
                }}
              >
                {showLaneColumn && (
                  <div className="sv-lane-col" style={{ width: size.laneColW }}>
                    <LaneBadgesOverlay
                      items={laneBadges}
                      dropHoverTrackId={dragZone?.kind === 'lane-badge' ? dragZone.trackId : null}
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
                  role="img"
                  aria-label={`Bản nhạc ${score.title || 'Trang chưa đặt tên'}`}
                >
                  {/* Layer 2 & 3: Watercolor strokes & real .webp stickers strictly BEHIND the staff */}
                  <div className="sv-decor-host">
                    <DecorLayer />
                  </div>

                  {/* Layer 4: Staff & Notes SVG */}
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
                        isEmptyScore={isEmptyScore && assemblyReady}
                        emptyExtraIds={emptyExtraIds}
                        assembly={effectiveAssembly}
                        dragZone={dragZone}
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
                      {/* Soft hover tint highlighting the exact measure compartment */}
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
                      {ghost && <GhostView g={ghost} tool={tool} />}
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

                  {/* Interactive clickable Mid-Assembly Jigsaw Slots (Khóa Son, Nhịp, Kết ||) */}
                  {!playing && !decorActive && !layout.melodyHidden && firstSys && (
                    <div className="sv-slot-layer">
                      {!effectiveAssembly.hasClef && (
                        <button
                          type="button"
                          className="sv-slot-btn"
                          data-hot={dragZone?.kind === 'clef-slot' ? 'true' : undefined}
                          style={{
                            left: (firstSys.header.clefX - 4) * s,
                            top: (firstSys.staff.topY - G * 0.65) * s,
                            width: (m.clefW - 12) * s,
                            height: (4 * G + G * 1.3) * s,
                          }}
                          title="Kéo hoặc bấm để đặt Khóa Son"
                          onClick={(e) => {
                            const wasReady = isAssemblyReady(getEditor().assembly)
                            setAssemblyPiece('hasClef', true)
                            triggerSparkleAtClient(e.clientX, e.clientY)
                            if (!wasReady && isAssemblyReady(getEditor().assembly))
                              playFanfareChime()
                            else playSnapChime(69)
                            showToast('Đã đặt Khóa Son!', 1600)
                          }}
                        >
                          <span className="sv-slot-pill">Khóa Son</span>
                        </button>
                      )}

                      {!effectiveAssembly.hasTimeSig && (
                        <button
                          type="button"
                          className="sv-slot-btn sv-slot-timesig"
                          data-hot={dragZone?.kind === 'timesig-slot' ? 'true' : undefined}
                          style={{
                            left:
                              ((firstSys.header.sigX ?? firstSys.header.clefX + m.clefW) -
                                m.sigW * 0.36) *
                              s,
                            top: (firstSys.staff.topY - G * 0.3) * s,
                            width: m.sigW * 0.88 * s,
                            height: (4 * G + G * 0.6) * s,
                          }}
                          title="Kéo hoặc bấm để đặt Nhịp điệu"
                          onClick={(e) => {
                            const wasReady = isAssemblyReady(getEditor().assembly)
                            setAssemblyPiece('hasTimeSig', true)
                            triggerSparkleAtClient(e.clientX, e.clientY)
                            if (!wasReady && isAssemblyReady(getEditor().assembly))
                              playFanfareChime()
                            else playSnapChime(71)
                            showToast(`Đã chọn nhịp ${score.timeSig}!`, 1600)
                          }}
                        >
                          <span className="sv-slot-pill sv-slot-pill-blue">
                            {dragZone?.kind === 'timesig-slot'
                              ? `Thả nhịp ${dragZone.sig ?? score.timeSig}`
                              : 'Nhịp'}
                          </span>
                        </button>
                      )}

                      {!effectiveAssembly.hasEndBar && lastSys && lastBarOfSheet && (
                        <button
                          type="button"
                          className="sv-slot-btn sv-slot-endbar"
                          data-hot={dragZone?.kind === 'endbar-slot' ? 'true' : undefined}
                          style={{
                            left: (lastBarOfSheet.x + lastBarOfSheet.width - G * 0.85) * s,
                            top: (lastSys.staff.topY - G * 0.35) * s,
                            width: G * 1.25 * s,
                            height: (4 * G + G * 0.7) * s,
                          }}
                          title="Kéo hoặc bấm để đặt Vạch kết ||"
                          onClick={(e) => {
                            setAssemblyPiece('hasEndBar', true)
                            triggerSparkleAtClient(e.clientX, e.clientY)
                            playSnapChime(72)
                            showToast('Đã đặt Vạch kết ||!', 1600)
                          }}
                        >
                          <span className="sv-slot-end-tag">Kết ||</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Playback FX & vertical golden playhead beam */}
                  <div ref={fxRef} className="sv-fx" aria-hidden="true">
                    <div ref={playheadRef} className="band-playhead" />
                  </div>

                  {/* Phrase badges (▶ Câu 1, Câu 2...) + Bar labels (Ô 1, Ô 2...) with beat fill dots */}
                  {!playing && !decorActive && !layout.melodyHidden && (
                    <div className="sv-bar-triggers">
                      {pg?.systems.map((sys) => {
                        const firstB = sys.bars[0]?.index ?? 0
                        const lastB = sys.bars[sys.bars.length - 1]?.index ?? firstB
                        return (
                          <button
                            key={`phrase-${sys.index}`}
                            type="button"
                            className="sv-phrase-btn"
                            style={{
                              left: Math.max(0, sys.staff.left * s - 4),
                              top: Math.max(0, (sys.staff.topY - G * 1.8) * s),
                            }}
                            aria-label={`Nghe Câu ${sys.index + 1}`}
                            title={`Bấm để nghe riêng Câu ${sys.index + 1}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              playPhrase(firstB, lastB)
                            }}
                          >
                            <Icon name="phat" size={11} />
                            <span>Câu {sys.index + 1}</span>
                          </button>
                        )
                      })}

                      {pg?.systems.flatMap((sys) => {
                        const phraseLeft = Math.max(0, sys.staff.left * s - 4)
                        const normalBarsInSys = sys.bars.filter((b) => !b.isPickup)
                        return normalBarsInSys.map((b, biInSys) => {
                          const displayNum = b.index + (score.pickupTicks > 0 ? 0 : 1)
                          const cap = capacityOf(score, b.index)
                          const totalBeats = Math.max(1, Math.round(cap / 4))
                          const used = ticksUsed(primaryBars[b.index] ?? [])
                          const filledBeats = Math.min(totalBeats, Math.floor(used / 4 + 0.001))
                          const barLeft =
                            biInSys === 0 ? Math.max((b.x + 4) * s, phraseLeft + 74) : (b.x + 4) * s
                          return (
                            <button
                              key={b.index}
                              type="button"
                              className="sv-bar-num-btn"
                              style={{
                                left: barLeft,
                                top: Math.max(0, (sys.staff.topY - G * 1.45) * s),
                              }}
                              aria-label={`Tùy chọn Ô ${displayNum}`}
                              title={`Ô ${displayNum} (${filledBeats}/${totalBeats} phách) — bấm để nghe, nhân đôi hoặc xoá ô`}
                              onClick={(e) => {
                                e.stopPropagation()
                                setBarMenu((cur) =>
                                  cur?.bar === b.index
                                    ? null
                                    : {
                                        bar: b.index,
                                        left: (b.x + b.width / 2) * s,
                                        top: Math.max(4, (sys.staff.topY - G * 1.75) * s),
                                      },
                                )
                              }}
                            >
                              <span className="sv-bar-tag">Ô {displayNum}</span>
                              <span className="sv-beat-dots" aria-hidden="true">
                                {Array.from({ length: totalBeats }, (_, bi) => (
                                  <span
                                    // biome-ignore lint/suspicious/noArrayIndexKey: beat index within bar
                                    key={bi}
                                    className="sv-beat-dot-mini"
                                    data-filled={bi < filledBeats ? 'true' : undefined}
                                  />
                                ))}
                              </span>
                            </button>
                          )
                        })
                      })}
                    </div>
                  )}

                  {/* Contextual per-bar actions popover (Nghe ô / Nhân đôi / Xoá ô) */}
                  {barMenu && !playing && (
                    <div
                      className="sv-bar-actions"
                      style={{ left: barMenu.left, top: barMenu.top }}
                      role="toolbar"
                      aria-label={`Ô nhịp ${barMenu.bar + 1}`}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="sv-bar-act"
                        onClick={() => {
                          const b = barMenu.bar
                          setBarMenu(null)
                          setRange({ from: b, to: b })
                          play()
                        }}
                      >
                        <Icon name="phat" size={14} />
                        <span>Nghe ô</span>
                      </button>
                      <button
                        type="button"
                        className="sv-bar-act"
                        onClick={() => {
                          apply(duplicateBar(getEditor().score, barMenu.bar), { bar: barMenu.bar })
                          setBarMenu(null)
                        }}
                      >
                        <Icon name="sao-chep" size={14} />
                        <span>Nhân đôi</span>
                      </button>
                      <button
                        type="button"
                        className="sv-bar-act sv-bar-act-danger"
                        onClick={() => {
                          apply(clearBar(getEditor().score, barMenu.bar), {
                            bar: barMenu.bar,
                            select: null,
                          })
                          setBarMenu(null)
                        }}
                      >
                        <Icon name="xoa" size={14} />
                        <span>Xoá ô</span>
                      </button>
                    </div>
                  )}

                  {/* Layer 5: Smart Contextual Note Handle & Inline Lyric Input */}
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

              {/* Airy dashed drop box below last system (+ Kéo Khuông nhạc hoặc Nhạc cụ vào đây) */}
              {!playing && normalBars < MAX_SCORE_BARS && (
                <div className="sv-footer-add">
                  <button
                    type="button"
                    className="sv-append-drop"
                    data-drag-over={dragZone?.kind === 'append-zone' ? 'true' : undefined}
                    onClick={handleAppendSystem}
                  >
                    <BlankStaffIllustration />
                    <span className="sv-append-title">
                      {dragZone?.kind === 'append-zone'
                        ? dragZone.label
                        : '+ Kéo Khuông nhạc hoặc Nhạc cụ vào đây'}
                    </span>
                    <span className="sv-append-sub">
                      Bấm để thêm Câu mới (+4 ô nhịp) hoặc kéo nhạc cụ từ khay bên trái
                    </span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

const PageView = memo(function PageView({
  page,
  pos,
  live,
  pxW,
  pxH,
  vw,
  vh,
  metrics,
  selection,
  dragging,
  hidden,
  activeMelodyId,
  focusedTrackId,
  showNoteNames,
  isEmptyScore,
  emptyExtraIds,
  assembly,
  dragZone,
}: {
  page: ScorePageLayout
  pos: 'on' | 'before' | 'after'
  live: boolean
  pxW: number
  pxH: number
  vw: number
  vh: number
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  hidden: boolean
  activeMelodyId: string
  focusedTrackId: string | null
  showNoteNames: boolean
  isEmptyScore: boolean
  emptyExtraIds: ReadonlySet<string>
  assembly: SheetAssembly
  dragZone: DragDropZone
}) {
  return (
    <div
      className="sv-page"
      data-page={page.index}
      data-pos={pos}
      data-active={pos === 'on' ? 'true' : undefined}
      data-live={live ? 'true' : undefined}
    >
      <svg
        className="score-svg"
        width={pxW}
        height={pxH}
        viewBox={`0 0 ${vw} ${vh}`}
        aria-hidden="true"
      >
        {page.systems.map((sys) => (
          <System
            key={sys.index}
            sys={sys}
            metrics={metrics}
            selection={selection}
            dragging={dragging}
            hidden={hidden}
            activeMelodyId={activeMelodyId}
            focusedTrackId={focusedTrackId}
            showNoteNames={showNoteNames}
            isEmptyScore={isEmptyScore}
            emptyExtraIds={emptyExtraIds}
            assembly={assembly}
            dragZone={dragZone}
          />
        ))}
      </svg>
    </div>
  )
})

function handleX(
  systems: ScoreSystemLayout[] | undefined,
  sel: ReturnType<typeof getEditor>['selection'],
  focusedTrackId: string | null,
): number {
  if (sel?.kind !== 'note') return 0
  const tid = sel.trackId ?? 'melody'
  for (const sys of systems ?? []) {
    const notes =
      focusedTrackId === tid
        ? sys.notes
        : tid === 'melody'
          ? sys.notes
          : (sys.extraMelodies.find((x) => x.id === tid)?.notes ?? [])
    const n = notes.find((x) => x.bar === sel.bar && x.index === sel.index)
    if (n) return n.x
  }
  return 0
}

function sameGhost(a: Ghost, b: Ghost): boolean {
  if (a === b) return true
  if (!a || !b || a.kind !== b.kind) return false
  if (a.kind === 'note' && b.kind === 'note') return a.x === b.x && a.p === b.p && a.rest === b.rest
  return a.x === b.x && a.y === b.y
}

function PitchGhost({
  x,
  y,
  p,
  staffTopY,
  staffLeft,
  staffRight,
}: {
  x: number
  y: number
  p: number
  staffTopY: number
  staffLeft: number
  staffRight: number
}) {
  return (
    <g className="ghost" pointerEvents="none">
      <ellipse
        cx={x}
        cy={y}
        rx={G * 0.65}
        ry={G * 0.48}
        transform={`rotate(-24 ${x} ${y})`}
        style={{ fill: v8PitchColor(p) }}
        className="ghost-head"
      />
      <NameTag
        x={x}
        y={y}
        p={p}
        staffTopY={staffTopY}
        staffLeft={staffLeft}
        staffRight={staffRight}
      />
    </g>
  )
}

/** Floating hover/drag pitch bubble (`La ♪`) above the ghost notehead. */
function NameTag({
  x,
  y,
  p,
  staffTopY,
  staffLeft,
  staffRight,
}: {
  x: number
  y: number
  p: number
  staffTopY: number
  staffLeft: number
  staffRight: number
}) {
  const label = `${noteName(p)} ♪`
  const w = Math.max(G * 2.25, G * 0.56 * label.length + G * 0.8)
  const h = G * 1.28
  const flipBelow = y <= staffTopY + G * 0.5
  const cy = flipBelow ? y + G * 1.65 : y - G * 1.65
  const minCx = staffLeft + w / 2 + 4
  const maxCx = Math.max(minCx, staffRight - w / 2 - 4)
  const cx = Math.max(minCx, Math.min(maxCx, x))

  return (
    <g className="name-tag" transform={`translate(${cx} ${cy})`}>
      <rect
        className="name-tag-pill"
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={h / 2}
        style={{ fill: v8PitchColor(p) }}
      />
      <text
        x={0}
        y={G * 0.34}
        textAnchor="middle"
        className="name-tag-text"
        data-light={p % 12 === 4 ? 'true' : 'false'}
      >
        {label}
      </text>
    </g>
  )
}

function GhostView({ g, tool }: { g: NonNullable<Ghost>; tool: { base: number; rest: boolean } }) {
  if (g.kind === 'note') {
    if (g.rest) {
      return (
        <g className="ghost" pointerEvents="none">
          <Rest base={tool.base} x={g.x} midY={g.y} />
        </g>
      )
    }
    const col = v8PitchColor(g.p)
    return (
      <g className="ghost" pointerEvents="none">
        {g.ledgers.map((ly) => (
          <line key={ly} x1={g.x - G} x2={g.x + G} y1={ly} y2={ly} className="ledger" />
        ))}
        <circle cx={g.x} cy={g.y} r={G * 0.98} className="ghost-ring" style={{ stroke: col }} />
        <ellipse
          cx={g.x}
          cy={g.y}
          rx={G * 0.65}
          ry={G * 0.48}
          transform={`rotate(-24 ${g.x} ${g.y})`}
          className="ghost-head"
          style={{
            fill: tool.base >= 8 ? '#fffefb' : col,
            stroke: tool.base >= 8 ? col : '#231914',
            strokeWidth: tool.base >= 8 ? 3.8 : 1.6,
          }}
        />
        <NameTag
          x={g.x}
          y={g.y}
          p={g.p}
          staffTopY={g.staffTopY}
          staffLeft={g.staffLeft}
          staffRight={g.staffRight}
        />
      </g>
    )
  }
  if (g.kind === 'slot') {
    return (
      <rect
        className="ghost-slot"
        x={g.x}
        y={g.y}
        width={g.w}
        height={G * 2.7}
        rx={G * 0.4}
        pointerEvents="none"
      />
    )
  }
  return (
    <rect
      className="ghost-lane"
      x={g.x - G * 1.3}
      y={g.y - G * 0.75}
      width={G * 2.6}
      height={G * 1.5}
      rx={G * 0.3}
      pointerEvents="none"
    />
  )
}

/** Classical engraved notes with plump -24° rainbow heads, glossy sheen, tall stems & solfège pills! */
function MelodyNotesLayer({
  notes,
  trackId,
  bottomY,
  solfegeY,
  metrics: m,
  selection,
  dragging,
  showNoteNames,
}: {
  notes: readonly ScoreNoteLayout[]
  trackId: string
  bottomY: number
  solfegeY: number
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  showNoteNames: boolean
}) {
  const midY = bottomY - 2 * G

  return (
    <>
      {notes.map((n) => {
        const dataN =
          trackId === 'melody' ? `${n.bar}:${n.index}` : `${trackId}:${n.bar}:${n.index}`
        const sel =
          selection?.kind === 'note' &&
          selection.bar === n.bar &&
          selection.index === n.index &&
          (selection.trackId ?? 'melody') === trackId
        const pc = n.p !== null ? ((n.p % 12) + 12) % 12 : -1
        const color = n.p !== null ? v8PitchColor(n.p) : undefined
        const open = n.head === 'open' || n.head === 'whole'
        const solfegeInk = pc >= 0 ? (SOLFEGE_INK[pc] ?? '#231914') : '#231914'
        const solfegeBg = pc >= 0 ? (SOLFEGE_BG[pc] ?? '#ffffff') : '#ffffff'
        const label = n.p !== null ? noteName(n.p) : ''
        const pillW = Math.max(G * 1.55, label.length * 8.2 + 12)
        const pillH = G * 1.04

        return (
          <g
            key={dataN}
            className="note"
            data-n={dataN}
            data-bar={n.bar}
            data-track={trackId}
            data-selected={sel ? 'true' : undefined}
            data-dragging={sel && dragging ? 'true' : undefined}
          >
            {sel && <circle className="sel-ring" cx={n.x} cy={n.y} r={G * 1.15} />}
            {n.ledgers.map((ly) => (
              <line
                key={ly}
                className="ledger"
                x1={n.x - m.headRx * 1.75}
                x2={n.x + m.headRx * 1.75}
                y1={ly}
                y2={ly}
              />
            ))}
            {n.rest ? (
              <g className="pop">
                <Rest base={n.restBase ?? 4} x={n.x} midY={midY} />
              </g>
            ) : (
              <>
                {n.stemEndY !== null && (
                  <line
                    className="stem"
                    x1={n.stemX}
                    x2={n.stemX}
                    y1={n.y + (n.stemUp ? -2.2 : 2.2)}
                    y2={n.stemEndY}
                  />
                )}
                {!n.beamed && <Flags it={n} count={n.flags} />}
                <circle className="halo" cx={n.x} cy={n.y} r={G * 1.1} style={{ fill: color }} />
                {/* Pure classical tilted -24° notehead with glossy highlight / crisp hollow counter */}
                <g className="pop head-wrap">
                  {open ? (
                    <>
                      <ellipse
                        className="head-outer-dark"
                        cx={n.x}
                        cy={n.y}
                        rx={m.headRx * 1.08 + 1.5}
                        ry={m.headRy * 1.08 + 1.5}
                        transform={`rotate(-24 ${n.x} ${n.y})`}
                      />
                      <ellipse
                        className="head"
                        data-open="true"
                        cx={n.x}
                        cy={n.y}
                        rx={m.headRx * 1.04}
                        ry={m.headRy * 1.04}
                        transform={`rotate(-24 ${n.x} ${n.y})`}
                        style={{ stroke: color }}
                      />
                    </>
                  ) : (
                    <>
                      <ellipse
                        className="head"
                        data-open="false"
                        cx={n.x}
                        cy={n.y}
                        rx={m.headRx}
                        ry={m.headRy}
                        transform={`rotate(-24 ${n.x} ${n.y})`}
                        style={{ fill: color }}
                      />
                      <ellipse
                        className="head-gloss"
                        cx={n.x - m.headRx * 0.24}
                        cy={n.y - m.headRy * 0.28}
                        rx={m.headRx * 0.42}
                        ry={m.headRy * 0.22}
                        transform={`rotate(-24 ${n.x - m.headRx * 0.24} ${n.y - m.headRy * 0.28})`}
                      />
                    </>
                  )}
                </g>

                {/* Pitch-colored rounded solfège pill cleanly below the staff */}
                {showNoteNames && n.p !== null && (
                  <g className="solfege-pill-g" transform={`translate(${n.x} ${solfegeY - 4})`}>
                    <rect
                      className="solfege-pill-bg"
                      x={-pillW / 2}
                      y={-pillH / 2}
                      width={pillW}
                      height={pillH}
                      rx={pillH / 2}
                      style={{
                        fill: sel ? color : solfegeBg,
                        stroke: color,
                      }}
                    />
                    <text
                      className="solfege-below"
                      x={0}
                      y={4.5}
                      style={{
                        fill: sel ? (pc === 4 ? '#3a2600' : '#ffffff') : solfegeInk,
                      }}
                    >
                      {label}
                    </text>
                  </g>
                )}
              </>
            )}
            {Array.from({ length: n.dots }, (_, k) => (
              <circle
                // biome-ignore lint/suspicious/noArrayIndexKey: dots have no identity
                key={k}
                className="ink-fill"
                cx={n.x + m.headRx + G * 0.48 + k * G * 0.42}
                cy={
                  n.rest ? midY - G * 0.5 : n.step !== null && n.step % 2 === 0 ? n.y - G / 2 : n.y
                }
                r={G * 0.17}
              />
            ))}
          </g>
        )
      })}
    </>
  )
}

/** Extra melodic staff inside a multi-instrument ensemble system. */
function ExtraMelodyLane({
  em,
  sys,
  metrics: m,
  selection,
  dragging,
  isActive,
  showNoteNames,
  isEmptyTrack,
  assembly,
}: {
  em: ExtraMelodySystemLayout
  sys: ScoreSystemLayout
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  isActive: boolean
  showNoteNames: boolean
  isEmptyTrack: boolean
  assembly: SheetAssembly
}) {
  const bottomY = em.staff.bottomY
  const topY = em.staff.topY
  const lines = [0, 1, 2, 3, 4].map((k) => bottomY - k * G)
  const meta = melodyMeta(em.instrument)
  const firstBar = em.bars[0]

  return (
    <g
      className="extra-melody-lane"
      data-track-lane={em.id}
      data-active={isActive ? 'true' : undefined}
    >
      {isActive && (
        <rect
          className="lane-active-bg"
          x={em.staff.left - 8}
          y={topY - m.topPad * 0.55}
          width={em.staff.right - em.staff.left + 14}
          height={4 * G + m.topPad * 0.55 + m.bottomPad * 0.8}
          rx={10}
        />
      )}
      <rect
        x={em.staff.left - 8}
        y={topY - 2}
        width={4}
        height={4 * G + 4}
        rx={2}
        fill={meta.accent}
        opacity={isActive ? 1 : 0.72}
      />

      {lines.map((y) => (
        <line key={y} className="staff-line" x1={em.staff.left} x2={em.staff.right} y1={y} y2={y} />
      ))}
      <line className="barline" x1={em.staff.left} x2={em.staff.left} y1={topY} y2={bottomY} />
      {assembly.hasClef && <Clef x={sys.header.clefX} bottomY={bottomY} />}
      {assembly.hasClef &&
        em.keyGlyphs.map((k) => (
          <Accidental key={`${k.kind}${k.step}`} kind={k.kind} x={k.x} y={k.y} />
        ))}
      {assembly.hasTimeSig && sys.timeSig && (
        <TimeSig x={sys.timeSig.x} bottomY={bottomY} num={sys.timeSig.num} den={sys.timeSig.den} />
      )}
      {em.bars.map((b) =>
        b.end === 'final' && assembly.hasEndBar ? (
          <g key={b.index}>
            <line
              className="barline"
              x1={b.x + b.width - 8}
              x2={b.x + b.width - 8}
              y1={topY}
              y2={bottomY}
            />
            <line
              className="barline-thick"
              x1={b.x + b.width - 2.5}
              x2={b.x + b.width - 2.5}
              y1={topY}
              y2={bottomY}
            />
          </g>
        ) : (
          <line
            key={b.index}
            className="barline"
            x1={b.x + b.width}
            x2={b.x + b.width}
            y1={topY}
            y2={bottomY}
          />
        ),
      )}

      {em.bars.map((b) => (
        <rect
          key={`ez${b.index}`}
          className="zone"
          data-bar-zone={`${em.id}:${b.index}`}
          x={b.x}
          y={topY}
          width={b.width}
          height={4 * G}
        />
      ))}

      {isEmptyTrack && sys.index === 0 && firstBar && (
        <text className="sv-empty-track-hint" x={firstBar.innerX + G * 0.4} y={bottomY - 1.65 * G}>
          Chạm để viết cho {meta.name}
        </text>
      )}

      {em.ties.map((t) => (
        <Tie key={`${t.from.bar}:${t.from.index}:${t.open ?? ''}`} t={t} />
      ))}
      {em.beams.map((b) => (
        <Beam key={`${b.items[0]?.bar}:${b.items[0]?.index}`} b={b} thick={m.beamThickness} />
      ))}
      <MelodyNotesLayer
        notes={em.notes}
        trackId={em.id}
        bottomY={bottomY}
        solfegeY={em.staff.solfegeY}
        metrics={m}
        selection={selection}
        dragging={dragging}
        showNoteNames={showNoteNames}
      />
    </g>
  )
}

/** Rhythm-only view: short barlines through the rows, and the time signature beside them. */
function RhythmFrame({ sys }: { sys: ScoreSystemLayout }) {
  const rows = sys.rhythmRows
  const first = rows[0]
  const lastRow = rows[rows.length - 1]
  if (!first || !lastRow) return null
  const y1 = first.top + G * 0.2
  const y2 = lastRow.top + lastRow.height - G * 0.1
  const xs = [sys.header.startX - G * 0.4, ...sys.bars.map((b) => b.x + b.width)]
  return (
    <g className="rframe">
      {xs.map((x) => (
        <line key={x} className="barline" x1={x} x2={x} y1={y1} y2={y2} />
      ))}
      {sys.timeSig && (
        <TimeSig
          x={sys.timeSig.x}
          bottomY={(y1 + y2) / 2 + 2 * G}
          num={sys.timeSig.num}
          den={sys.timeSig.den}
        />
      )}
    </g>
  )
}

const System = memo(SystemImpl)

function SystemImpl({
  sys,
  metrics: m,
  selection,
  dragging,
  hidden,
  activeMelodyId,
  focusedTrackId,
  showNoteNames,
  isEmptyScore,
  emptyExtraIds,
  assembly,
  dragZone,
}: {
  sys: ScoreSystemLayout
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  hidden: boolean
  activeMelodyId: string
  focusedTrackId: string | null
  showNoteNames: boolean
  isEmptyScore: boolean
  emptyExtraIds: ReadonlySet<string>
  assembly: SheetAssembly
  dragZone: DragDropZone
}) {
  const score = useEditor((s) => s.score)
  const bottomY = sys.staff.bottomY
  const topY = sys.staff.topY
  const midY = bottomY - 2 * G
  const lines = [0, 1, 2, 3, 4].map((k) => bottomY - k * G)
  const last = sys.bars[sys.bars.length - 1]

  const primaryTrackId = focusedTrackId && focusedTrackId !== 'melody' ? focusedTrackId : 'melody'
  const primaryInst: MelodyInstrument =
    primaryTrackId === 'melody'
      ? score.melody.instrument
      : (score.extraMelodies.find((em) => em.id === primaryTrackId)?.instrument ??
        score.melody.instrument)
  const primaryBars = melodyTrackBars(score, primaryTrackId) ?? score.melody.bars
  const firstEmptyIndex = primaryBars.findIndex((b) => b.length === 0)
  const firstEmpty = sys.bars.find((b) => b.index === firstEmptyIndex && !b.isPickup)

  const multiMelodies = sys.extraMelodies.length > 0
  const isPrimaryActive = multiMelodies && activeMelodyId === primaryTrackId
  const totalLanes = (hidden ? 0 : 1) + sys.extraMelodies.length + sys.rhythmRows.length

  const lastRhythm = sys.rhythmRows[sys.rhythmRows.length - 1]
  const lastExtra = sys.extraMelodies[sys.extraMelodies.length - 1]
  const ensembleTopY = hidden && sys.rhythmRows[0] ? sys.rhythmRows[0].top + G * 0.2 : topY
  const ensembleBottomY = lastRhythm
    ? lastRhythm.top + lastRhythm.height - G * 0.2
    : lastExtra
      ? lastExtra.staff.bottomY
      : bottomY

  const notePitchByKey = useMemo(() => {
    const map = new Map<string, number>()
    for (const n of sys.notes) {
      if (n.p !== null) map.set(`${n.bar}:${n.index}`, n.p)
    }
    return map
  }, [sys.notes])

  const visibleLyrics = useMemo(() => {
    if (!score.showLyrics) return []
    if (!showNoteNames) return sys.lyrics
    return sys.lyrics.filter((l) => {
      if (l.verse !== 0) return true
      const p = notePitchByKey.get(`${l.bar}:${l.index}`)
      return p === undefined || !matchesNoteSolfege(l.text, p)
    })
  }, [score.showLyrics, showNoteNames, sys.lyrics, notePitchByKey])

  return (
    <g className="system" data-system={sys.index}>
      {/* Whole-bar ensemble playback highlight across ALL lanes */}
      {sys.bars.map((b) => (
        <rect
          key={`hi${b.index}`}
          className="bar-hi"
          data-hi={b.index}
          rx={G * 0.4}
          x={b.x + 2}
          y={sys.y + G * 0.5}
          width={b.width - 4}
          height={sys.height - m.systemGap - G * 0.5}
        />
      ))}

      {/* Warm walnut-gold Ensemble Bracket uniting >= 2 lanes */}
      {totalLanes >= 2 && (
        <path
          className="ensemble-bracket"
          d={`M ${sys.staff.left - 8} ${ensembleTopY - 4} Q ${sys.staff.left - 16} ${ensembleTopY - 4} ${sys.staff.left - 16} ${ensembleTopY + 6} L ${sys.staff.left - 16} ${ensembleBottomY - 6} Q ${sys.staff.left - 16} ${ensembleBottomY + 4} ${sys.staff.left - 8} ${ensembleBottomY + 4}`}
        />
      )}

      {/* Subtle continuous vertical barlines connecting multi-lane ensemble columns */}
      {totalLanes >= 2 &&
        !hidden &&
        sys.bars.map((b) => (
          <line
            key={`cb${b.index}`}
            className="ensemble-barline"
            x1={b.end === 'final' && assembly.hasEndBar ? b.x + b.width - 2.5 : b.x + b.width}
            x2={b.end === 'final' && assembly.hasEndBar ? b.x + b.width - 2.5 : b.x + b.width}
            y1={topY}
            y2={ensembleBottomY}
          />
        ))}

      {/* Primary melodic staff */}
      {!hidden && (
        <g
          className="primary-melody-lane"
          data-track-lane={primaryTrackId}
          data-active={isPrimaryActive ? 'true' : undefined}
        >
          {isPrimaryActive && (
            <rect
              className="lane-active-bg"
              x={sys.staff.left - 8}
              y={topY - m.topPad * 0.55}
              width={sys.staff.right - sys.staff.left + 14}
              height={4 * G + m.topPad * 0.55 + m.bottomPad * 0.8}
              rx={10}
            />
          )}
          {multiMelodies && (
            <rect
              x={sys.staff.left - 8}
              y={topY - 2}
              width={4}
              height={4 * G + 4}
              rx={2}
              fill={melodyMeta(primaryInst).accent}
              opacity={isPrimaryActive ? 1 : 0.72}
            />
          )}

          {lines.map((y) => (
            <line
              key={y}
              className="staff-line"
              x1={sys.staff.left}
              x2={sys.staff.right}
              y1={y}
              y2={y}
            />
          ))}
          <line
            className="barline"
            x1={sys.staff.left}
            x2={sys.staff.left}
            y1={topY}
            y2={bottomY}
          />

          {/* Clef shown ONLY when assembly.hasClef */}
          {assembly.hasClef && <Clef x={sys.header.clefX} bottomY={bottomY} />}
          {assembly.hasClef &&
            sys.keyGlyphs.map((k) => (
              <Accidental key={`${k.kind}${k.step}`} kind={k.kind} x={k.x} y={k.y} />
            ))}

          {/* TimeSig shown ONLY when assembly.hasTimeSig */}
          {assembly.hasTimeSig && sys.timeSig && (
            <TimeSig
              x={sys.timeSig.x}
              bottomY={bottomY}
              num={sys.timeSig.num}
              den={sys.timeSig.den}
            />
          )}

          {/* Crisp vertical barlines (thick double endbar ONLY when assembly.hasEndBar) */}
          {sys.bars.map((b) =>
            b.end === 'final' && assembly.hasEndBar ? (
              <g key={b.index}>
                <line
                  className="barline"
                  x1={b.x + b.width - 8}
                  x2={b.x + b.width - 8}
                  y1={topY}
                  y2={bottomY}
                />
                <line
                  className="barline-thick"
                  x1={b.x + b.width - 2.5}
                  x2={b.x + b.width - 2.5}
                  y1={topY}
                  y2={bottomY}
                />
              </g>
            ) : (
              <line
                key={b.index}
                className="barline"
                x1={b.x + b.width}
                x2={b.x + b.width}
                y1={topY}
                y2={bottomY}
              />
            ),
          )}

          {/* Highlight right edge when dragging Ô nhịp | */}
          {dragZone?.kind === 'barline-edge' && last && (
            <rect
              className="sv-barline-drop-hi"
              x={last.x + last.width - 6}
              y={topY - 6}
              width={12}
              height={4 * G + 12}
              rx={5}
            />
          )}
        </g>
      )}
      {hidden && <RhythmFrame sys={sys} />}

      {/* Invisible hit/test zones */}
      {!hidden &&
        sys.bars.map((b) => (
          <rect
            key={`z${b.index}`}
            className="zone"
            data-bar-zone={b.index}
            x={b.x}
            y={topY}
            width={b.width}
            height={4 * G}
          />
        ))}
      {sys.lyricLanes.map((l) => (
        <rect
          key={`l${l.verse}`}
          className="zone"
          data-lane={l.verse}
          x={sys.header.startX}
          y={l.y - m.lyricLaneH / 2}
          width={sys.staff.right - sys.header.startX}
          height={m.lyricLaneH}
        />
      ))}
      {sys.rhythmRows.flatMap((rl) =>
        sys.bars.map((b) => (
          <rect
            key={`r${rl.rowId}:${b.index}`}
            className="zone"
            data-row-zone={`${rl.rowId}:${b.index}`}
            x={b.x}
            y={rl.top}
            width={b.width}
            height={rl.height}
          />
        )),
      )}

      {/* Lyric lane verse numbers ONLY when score.showLyrics === true */}
      {score.showLyrics &&
        score.verses > 1 &&
        sys.lyricLanes.map((l) => (
          <text
            key={l.verse}
            className="verse-num-svg"
            x={sys.header.clefX + G * 0.6}
            y={l.y + G * 0.35}
          >
            {l.verse + 1}.
          </text>
        ))}

      {/* Primary melody notes, ties, beams */}
      {sys.ties.map((t) => (
        <Tie key={`${t.from.bar}:${t.from.index}:${t.open ?? ''}`} t={t} />
      ))}
      {sys.beams.map((b) => (
        <Beam key={`${b.items[0]?.bar}:${b.items[0]?.index}`} b={b} thick={m.beamThickness} />
      ))}
      <MelodyNotesLayer
        notes={sys.notes}
        trackId={primaryTrackId}
        bottomY={bottomY}
        solfegeY={sys.staff.solfegeY}
        metrics={m}
        selection={selection}
        dragging={dragging}
        showNoteNames={showNoteNames}
      />

      {/* Quiet hollow note silhouette ONLY when assembled & empty */}
      {!hidden && isEmptyScore && firstEmpty && sys.index === 0 && (
        <ellipse
          className="hint-head"
          cx={firstEmpty.innerX + m.headInset + G * 0.35}
          cy={midY}
          rx={m.headRx}
          ry={m.headRy}
          transform={`rotate(-24 ${firstEmpty.innerX + m.headInset + G * 0.35} ${midY})`}
        />
      )}

      {/* Sung lyrics ONLY when score.showLyrics === true (ZERO ghost "Lời 1"!) */}
      {visibleLyrics.map((l) => (
        <text
          key={`${l.verse}:${l.bar}:${l.index}`}
          className="lyric"
          x={l.x}
          y={l.y + m.lyricFontPx * 0.36}
          fontSize={m.lyricFontPx}
        >
          {l.text}
        </text>
      ))}

      {/* Extra simultaneous melodic lanes */}
      {!hidden &&
        sys.extraMelodies.map((em) => (
          <ExtraMelodyLane
            key={em.id}
            em={em}
            sys={sys}
            metrics={m}
            selection={selection}
            dragging={dragging}
            isActive={activeMelodyId === em.id}
            showNoteNames={showNoteNames}
            isEmptyTrack={emptyExtraIds.has(em.id)}
            assembly={assembly}
          />
        ))}

      {/* Clean 1-Line Textbook Percussion Notation */}
      {sys.rhythmRows.map((rl) => {
        const row = score.rhythm.find((r) => r.id === rl.rowId)
        if (!row) return null
        const accent = percMeta(row.instrument).accent
        const head = rl.headY
        const sylY = rl.top + rl.height * 0.93
        const hits = sys.hits.filter((h) => h.rowId === rl.rowId)
        const bandX = hidden ? sys.header.startX - G * 0.4 : sys.staff.left
        const bandRight = last ? last.x + last.width : sys.staff.right
        const bandTop = rl.top + G * 0.14
        const bandH = rl.height - G * 0.24
        return (
          <g key={rl.rowId} className="rrow" data-row={rl.rowId}>
            <rect
              className="rrow-band"
              x={bandX}
              y={bandTop}
              width={Math.max(0, bandRight - bandX)}
              height={bandH}
              rx={G * 0.45}
            />
            <line
              className="rrow-line"
              x1={bandX + G * 0.35}
              x2={Math.max(bandX + G * 0.35, bandRight - G * 0.25)}
              y1={head}
              y2={head}
            />
            {sys.bars.map((b) => (
              <line
                key={`rb${b.index}`}
                className="rrow-barline"
                x1={b.end === 'final' ? b.x + b.width - 2.5 : b.x + b.width}
                x2={b.end === 'final' ? b.x + b.width - 2.5 : b.x + b.width}
                y1={bandTop + G * 0.28}
                y2={bandTop + bandH - G * 0.28}
              />
            ))}
            {sys.bars.map((b) => (
              <BeatSlots key={b.index} bar={b} hits={row.bars[b.index] ?? []} y={head} m={m} />
            ))}
            {sys.hitBeams
              .filter((b) => b.items[0]?.rowId === rl.rowId)
              .map((b) => (
                <Beam
                  key={`${b.items[0]?.bar}:${b.items[0]?.index}`}
                  b={b}
                  thick={m.beamThickness * 0.88}
                />
              ))}
            {hits.map((h) => {
              const open = h.head !== 'filled'
              return (
                <g
                  key={`${h.bar}:${h.index}`}
                  data-h={`${rl.rowId}:${h.bar}:${h.index}`}
                  data-bar={h.bar}
                  data-inst={row.instrument}
                  className="hit"
                  data-px={h.x}
                  data-py={head}
                >
                  {h.rest ? (
                    <g className="pop">
                      <Rest base={h.restBase ?? 4} x={h.x} midY={head - G * 0.15} />
                    </g>
                  ) : (
                    <>
                      {h.stemEndY !== null && (
                        <line
                          className="stem"
                          x1={h.stemX}
                          x2={h.stemX}
                          y1={head - 2.2}
                          y2={h.stemEndY}
                        />
                      )}
                      {!h.beamed && <Flags it={h} count={h.flags} />}
                      <g className="pop">
                        <ellipse
                          className="rhead"
                          data-open={open ? 'true' : 'false'}
                          cx={h.x}
                          cy={head}
                          rx={m.headRx * 0.94}
                          ry={m.headRy * 0.94}
                          transform={`rotate(-24 ${h.x} ${head})`}
                          style={open ? { stroke: accent } : { fill: accent }}
                        />
                        {!open && (
                          <ellipse
                            className="head-gloss"
                            cx={h.x - m.headRx * 0.22}
                            cy={head - m.headRy * 0.25}
                            rx={m.headRx * 0.36}
                            ry={m.headRy * 0.19}
                            transform={`rotate(-24 ${h.x - m.headRx * 0.22} ${head - m.headRy * 0.25})`}
                          />
                        )}
                      </g>
                    </>
                  )}
                  {h.dots > 0 && (
                    <circle
                      className="ink-fill"
                      cx={h.x + m.headRx + G * 0.45}
                      cy={head - G * 0.25}
                      r={G * 0.15}
                    />
                  )}
                  {h.syllable && (
                    <text className="syllable" x={h.x} y={sylY} fontSize={m.syllableFontPx}>
                      {h.syllable}
                    </text>
                  )}
                </g>
              )
            })}
          </g>
        )
      })}
    </g>
  )
}

/** Faint dots on the beats of a rhythm row that nothing covers yet (where a tap will land). */
function BeatSlots({
  bar,
  hits,
  y,
  m,
}: {
  bar: ScoreBarLayout
  hits: readonly { d: number; rest?: true }[]
  y: number
  m: Fit['layout']['metrics']
}) {
  const starts = startTicks(hits)
  const covered = (t: number) =>
    hits.some((h, i) => t >= (starts[i] as number) && t < (starts[i] as number) + h.d)
  const dots = []
  for (let t = 0; t < bar.ticks; t += 4) {
    if (covered(t)) continue
    dots.push(
      <circle
        key={t}
        className="beat-slot"
        cx={bar.innerX + m.headInset + barTickX(bar, t)}
        cy={y}
        r={4.5}
      />,
    )
  }
  return <>{dots}</>
}
