import { MAX_SCORE_BARS, type MelodyInstrument, type PercId } from '@vonhac/contracts'
import {
  addBar,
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
  noteColor,
  noteName,
  removeNoteOnTrack,
  type ScoreBarLayout,
  type ScoreHit,
  type ScoreNoteLayout,
  type ScorePageLayout,
  type ScoreSystemLayout,
  startTicks,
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
  commit,
  getEditor,
  onEditorFx,
  select,
  setActiveMelody,
  setFocusMode,
  showStaff,
  useEditor,
} from '@/entities/score'
import { DecorLayer, useDecorTool } from '@/features/canvas-decor'
import { hearSelected, NoteHandle, setPitch } from '@/features/edit-note'
import { LyricInput, type LyricSlot } from '@/features/lyrics-edit'
import { useRecording } from '@/features/piano-record'
import { type DragKind, landingTick, placeAt, registerDropTarget } from '@/features/place-note'
import { getPlayback, play, setRange, subscribePlayhead, usePlayback } from '@/features/playback'
import { addRow, setInstrument, snapTick, tapRhythm } from '@/features/rhythm-edit'
import { ART } from '@/shared/assets/art'
import { melodyMeta } from '@/shared/lib/bandMeta'
import { usePrefs } from '@/shared/settings/prefs'
import { Icon, InstrumentArt } from '@/shared/ui'
import { clearTextCache, type Fit, fitScore, fitScrollableScore, G, type ZoomPreset } from './fit'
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
const LANE_COL_W = 104

/** True when a verse-0 lyric syllable duplicates the note's Vietnamese solfège name (including Fa/Pha). */
function matchesNoteSolfege(lyric: string | undefined, midi: number): boolean {
  if (!lyric) return false
  const clean = lyric.trim().toLowerCase()
  if (!clean) return false
  const expected = noteName(midi).toLowerCase()
  return clean === expected || (expected === 'pha' && clean === 'fa')
}

type Ghost =
  | { kind: 'note'; x: number; y: number; p: number; rest: boolean; ledgers: number[] }
  | { kind: 'slot'; x: number; y: number; w: number }
  | { kind: 'lane'; x: number; y: number }
  | null

/** Harmonious, high-contrast solfège label ink per pitch class on cream paper. */
const SOLFEGE_INK: Record<number, string> = {
  0: '#c62828', // Đô
  2: '#d46b00', // Rê
  4: '#946d00', // Mi
  5: '#2e7d32', // Pha
  7: '#007c91', // Son
  9: '#1565c0', // La
  11: '#7b1fa2', // Si
}

const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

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

/**
 * The V5 Storybook Spiral Notebook Stage:
 * - Default mode: continuous vertical scrolling showing 2–3 full systems immediately,
 *   multi-instrument simultaneous band staves, pure engraved noteheads with smooth solfège
 *   below each melodic staff, DecorLayer behind the staff, quiet paper header & left lane badges.
 * - Paginated mode (`paginated={true}`): large-legibility Stage/TV presentation view.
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
  const selection = useEditor((s) => s.selection)
  const tool = useEditor((s) => s.tool)
  const activeMelodyId = useEditor((s) => s.activeMelodyId)
  const eraseMode = useEditor((s) => s.eraseMode)
  const focusMode = useEditor((s) => s.focusMode)
  const hideStaff = useEditor((s) => s.hideStaff)
  const playing = usePlayback((p) => p.playing)
  const recording = useRecording()
  const decorTool = useDecorTool()
  const big = usePrefs().staffZoom > 1

  const scrollRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const fxRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)

  const [size, setSize] = useState({ w: 0, h: 0, vh: 720 })
  const [fontsTick, setFontsTick] = useState(0)
  const [zoom, setZoom] = useState<ZoomPreset>('medium')
  const [ghost, setGhost] = useState<Ghost>(null)
  const [lyric, setLyric] = useState<LyricSlot | null>(null)
  const [barMenu, setBarMenu] = useState<{ bar: number; left: number; top: number } | null>(null)
  const [pitchDrag, setPitchDrag] = useState<{ y: number; p: number; trackId?: string } | null>(
    null,
  )
  const lastBar = useRef<number | null>(null)
  const lastSystem = useRef<number>(-1)

  const effectiveFocusTrackId =
    focusMode && score.extraMelodies.length > 0 ? activeMelodyId : undefined
  const showLaneColumn = !paginated && !hideStaff

  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      const laneReserve = showLaneColumn ? LANE_COL_W : 0
      if (paginated) {
        setSize({
          w: Math.max(320, r.width - 80 - laneReserve),
          h: Math.max(180, r.height - 64),
          vh: window.innerHeight,
        })
      } else {
        // .notebook-sheet is centered inside .sv-stage (24px horizontal pad each side), capped at 1440px
        const sheetW = Math.min(Math.max(320, r.width - 48), 1440)
        setSize({
          w: Math.max(320, sheetW - 56 - laneReserve),
          h: Math.max(180, r.height - 24),
          vh: window.innerHeight,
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
    return fitScrollableScore(score, size.w, zoom, {
      hideMelody: hideStaff,
      focusTrackId: effectiveFocusTrackId,
    })
  }, [score, size, fontsTick, paginated, big, hideStaff, zoom, effectiveFocusTrackId])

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
  }, [svgExportRef, layout, shown])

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
  const badgeMapRef = useRef<Map<string, HTMLElement>>(new Map())

  const rebuildDomCaches = useCallback(() => {
    const canvas = canvasRef.current
    const barMap = new Map<number, Element>()
    const noteMap = new Map<string, Element>()
    const hitMap = new Map<string, { x: number; y: number; inst: PercId }>()
    const badgeMap = new Map<string, HTMLElement>()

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
        if (id) badgeMap.set(id, el)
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

  useLayoutEffect(() => {
    if (layout) {
      rebuildDomCaches()
      placeHi()
    }
  }, [layout, rebuildDomCaches, placeHi])

  useEffect(() => {
    let lastBeamH = -1
    let lastBeamX = Number.NaN
    let lastBeamY = Number.NaN
    let beamVisible = false
    let burstCursor = 0
    const soundingCounts = new Map<string, number>()

    // Pre-allocated pool of 6 lightweight burst rings (zero DOM create/remove or SVG cloneNode per beat!)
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
      const badge = badgeMapRef.current.get(trackId)
      if (!badge) return
      if (next > 0) badge.dataset.sounding = 'true'
      else badge.removeAttribute('data-sounding')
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
          const sc = scrollRef.current
          const sysLayout = layout?.systems[barLayout.system]
          if (sc && sysLayout && fit) {
            const top = Math.max(0, sysLayout.y * fit.s - 18)
            const bottom = (sysLayout.y + sysLayout.height) * fit.s
            if (top < sc.scrollTop || bottom > sc.scrollTop + sc.clientHeight) {
              sc.scrollTo({ top, behavior: reduced() ? 'auto' : 'smooth' })
            }
          }
        }
        return
      }
      if (ev.kind === 'start' || ev.kind === 'stop') {
        lastBar.current = null
        lastSystem.current = -1
        lastBeamH = -1
        lastBeamX = Number.NaN
        lastBeamY = Number.NaN
        soundingCounts.clear()
        for (const el of noteMapRef.current.values()) {
          if (el.hasAttribute('data-on')) el.removeAttribute('data-on')
        }
        for (const el of badgeMapRef.current.values()) {
          el.removeAttribute('data-sounding')
        }
        if (beam && beamVisible) {
          beam.style.opacity = '0'
          beamVisible = false
        }
        placeHi()
        return
      }
      const e = ev.e

      // Update golden vertical playhead beam on sounding onset (GPU transform only, deduped per beat!)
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

      // Dance left instrument badge (only on 0 <-> >0 transitions)
      if (!e.rest) {
        setTrackSounding(e.track, ev.kind === 'on' ? 1 : -1)
      }

      // Melodic track (primary 'melody' OR any extraMelodies track)
      if (e.midi !== null || e.track === 'melody' || e.track.startsWith('m')) {
        if (e.rest) return
        const key = e.track === 'melody' ? `${e.bar}:${e.index}` : `${e.track}:${e.bar}:${e.index}`
        const el = noteMapRef.current.get(key)
        if (ev.kind === 'on') el?.setAttribute('data-on', 'true')
        else el?.removeAttribute('data-on')
        return
      }

      // Percussion hit pulse using pooled GPU ring (zero DOM alloc / zero SVG clone!)
      if (ev.kind !== 'on' || e.rest || reduced() || !fit || pool.length === 0) return
      const hit = hitMapRef.current.get(`${e.track}:${e.bar}:${e.index}`)
      if (!hit) return
      const fx = pool[burstCursor % pool.length] as HTMLDivElement
      burstCursor += 1
      const cx = Math.round(hit.x * fit.s - 14)
      const cy = Math.round(hit.y * fit.s - 14)
      fx.animate(
        [
          { transform: `translate3d(${cx}px, ${cy}px, 0) scale(0.75)`, opacity: 0.88 },
          { transform: `translate3d(${cx}px, ${cy - 8}px, 0) scale(1.45)`, opacity: 0 },
        ],
        { duration: 240, easing: 'ease-out' },
      )
    })

    return () => {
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
        const bottomY = em ? em.staff.bottomY : sys.staff.bottomY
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
          ledgers: rest ? [] : ledgerSteps(step).map((st) => bottomY - (st * G) / 2),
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
            y: rl.top + G * 0.25,
            w: sys.staff.right - sys.header.startX,
          }
        }
        const d = getEditor().tool
        const dd = d.dot ? (d.base * 3) / 2 : d.base
        const t = snapTick(capacityOf(s, h.bar), h.tick, dd)
        const x0 = bar.innerX + m.headInset + barTickX(bar, t) - G * 0.7
        const x1 = bar.innerX + m.headInset + barTickX(bar, Math.min(bar.ticks, t + dd)) - G * 0.7
        return { kind: 'slot', x: x0, y: rl.top + G * 0.25, w: Math.max(G * 1.2, x1 - x0) }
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
            const bottomY = em ? em.staff.bottomY : sys.staff.bottomY
            const y = bottomY - (t.step * G) / 2
            setPitchDrag((cur) => (cur && cur.p === t.midi ? cur : { y, p: t.midi, trackId: tid }))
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

  // drop target for drags from the toolbox
  useEffect(() => {
    if (paginated) return
    return registerDropTarget({
      hover: (x, y, kind) => {
        const h = hitAt(x, y)
        const g = ghostFor(h, kind)
        setGhost((cur) => (sameGhost(cur, g) ? cur : g))
        return kind.kind === 'perc' ? h !== null : g !== null && g.kind !== 'lane'
      },
      drop: (x, y, kind) => {
        const h = hitAt(x, y)
        setGhost(null)
        if (!h) return false
        if (kind.kind === 'perc') {
          if (h.kind === 'rhythm') return setInstrument(h.row, kind.id as PercId)
          return addRow(kind.id as PercId)
        }
        if (h.kind === 'staff-position')
          return placeAt(h.bar, h.tick, h.pitch, h.trackId ?? 'melody')
        if (h.kind === 'rhythm') return tapRhythm(h.row, h.bar, h.tick)
        return false
      },
      leave: () => setGhost(null),
    })
  }, [hitAt, ghostFor, paginated])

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

  const handleAppendSystem = () => {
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
    if (changed) commit(cur)
  }

  if (!fit || !layout) {
    return <div ref={stageRef} className="sv-stage" data-paginated={paginated ? 'true' : 'false'} />
  }

  const s = fit.s
  const pg = layout.pages[shown]
  const m = layout.metrics
  const pxW = fit.pageW * s
  const pxH = fit.pageH * s
  const decorActive = !paginated && decorTool.mode !== 'off'

  // Compute System 1 lane header badge positions for the quiet left margin column
  const laneBadges: LaneBadgeItem[] = []
  const sys0 = pg?.systems[0]
  if (showLaneColumn && sys0) {
    const primaryTrackId =
      layout.focusedTrackId && layout.focusedTrackId !== 'melody' ? layout.focusedTrackId : 'melody'
    const primaryInst =
      primaryTrackId === 'melody'
        ? score.melody.instrument
        : (score.extraMelodies.find((em) => em.id === primaryTrackId)?.instrument ??
          score.melody.instrument)
    laneBadges.push({
      id: primaryTrackId,
      kind: 'melody',
      instrument: primaryInst,
      topPx: (sys0.staff.topY + 2 * G) * s,
      isPrimary: primaryTrackId === 'melody',
    })
    for (const em of sys0.extraMelodies) {
      laneBadges.push({
        id: em.id,
        kind: 'melody',
        instrument: em.instrument,
        topPx: (em.staff.topY + 2 * G) * s,
        isPrimary: false,
      })
    }
    for (const rl of sys0.rhythmRows) {
      laneBadges.push({
        id: rl.rowId,
        kind: 'rhythm',
        instrument: rl.instrument,
        topPx: (rl.top + rl.height * 0.5) * s,
        isPrimary: false,
      })
    }
  }

  // Selected note handle position (supports both primary and extra melody lanes!)
  let handle: { left: number; top: number; below: boolean } | null = null
  if (!paginated && selection?.kind === 'note' && !playing && !lyric && !decorActive) {
    const selTid = selection.trackId ?? 'melody'
    for (const sys of pg?.systems ?? []) {
      const notes =
        layout.focusedTrackId && layout.focusedTrackId === selTid
          ? sys.notes
          : selTid === 'melody'
            ? sys.notes
            : (sys.extraMelodies.find((x) => x.id === selTid)?.notes ?? [])
      const n = notes.find((x) => x.bar === selection.bar && x.index === selection.index)
      if (!n) continue
      const topY = Math.min(n.y - m.headRy, n.stemEndY ?? n.y) - G * 0.55
      const belowIt = topY * s < 54
      handle = belowIt
        ? {
            left: n.x * s,
            top: (Math.max(n.y + m.headRy, n.stemEndY ?? n.y) + G * 0.65) * s,
            below: true,
          }
        : { left: n.x * s, top: topY * s, below: false }
    }
  }

  let lyricPos: { left: number; top: number } | null = null
  if (!paginated && lyric) {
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
                recording={false}
                showNoteNames={score.showNoteNames}
                isEmptyScore={false}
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

  // Default V5 Scrollable Spiral Notebook Stage
  return (
    <div ref={stageRef} className="sv-stage sv-stage-scroll">
      <div className="notebook-sheet sv-paper">
        <SpiralBinding />

        {/* Subtle corner florals (meadow & festival only; pointer-events: none) */}
        <img className="sv-flora sv-flora-tl" src={ART.corners.tl} alt="" aria-hidden="true" />
        <img className="sv-flora sv-flora-tr" src={ART.corners.tr} alt="" aria-hidden="true" />
        <img className="sv-flora sv-flora-bl" src={ART.corners.bl} alt="" aria-hidden="true" />
        <img className="sv-flora sv-flora-br" src={ART.corners.br} alt="" aria-hidden="true" />

        <PaperHeader zoom={zoom} onZoom={setZoom} />

        {/* Focus-mode instrument switcher strip (ONLY when Tập trung is active) */}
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
              Xem cả ban nhạc
            </button>
          </div>
        )}

        <div ref={scrollRef} className="notebook-scroll">
          {isEmptyScore && !playing && (
            <div className="sv-empty-banner" role="status">
              Chạm vào khuông để đặt nốt · mở Đàn để ghi · hoặc chọn Mẫu ghép bên trái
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
              width: pxW + (showLaneColumn ? LANE_COL_W : 0),
              minHeight: pxH,
            }}
          >
            {showLaneColumn && (
              <div className="sv-lane-col" style={{ width: LANE_COL_W }}>
                <LaneBadgesOverlay items={laneBadges} />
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
              aria-label={`Bản nhạc ${score.title || 'Bài hát mới'}`}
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
                    recording={recording}
                    showNoteNames={score.showNoteNames}
                    isEmptyScore={isEmptyScore}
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
                  {pitchDrag && (
                    <PitchGhost
                      x={handleX(pg?.systems, selection, layout.focusedTrackId)}
                      y={pitchDrag.y}
                      p={pitchDrag.p}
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

              {/* Playback FX & vertical golden playhead beam (contain: strict) */}
              <div ref={fxRef} className="sv-fx" aria-hidden="true">
                <div ref={playheadRef} className="band-playhead" />
              </div>

              {/* Quiet per-bar clickable bar-number badges (zero clutter at rest!) */}
              {!playing && !decorActive && !layout.melodyHidden && (
                <div className="sv-bar-triggers">
                  {pg?.systems.flatMap((sys) =>
                    sys.bars
                      .filter((b) => !b.isPickup)
                      .map((b) => {
                        const displayNum = b.index + (score.pickupTicks > 0 ? 0 : 1)
                        return (
                          <button
                            key={b.index}
                            type="button"
                            className="sv-bar-num-btn"
                            style={{
                              left: (b.x + 2) * s,
                              top: (sys.staff.topY - G * 1.15) * s,
                            }}
                            aria-label={`Tùy chọn ô nhịp ${displayNum}`}
                            title={`Ô nhịp ${displayNum} — bấm để nghe, nhân đôi hoặc xoá ô`}
                            onClick={(e) => {
                              e.stopPropagation()
                              setBarMenu((cur) =>
                                cur?.bar === b.index
                                  ? null
                                  : {
                                      bar: b.index,
                                      left: (b.x + b.width / 2) * s,
                                      top: Math.max(4, (sys.staff.topY - G * 1.65) * s),
                                    },
                              )
                            }}
                          >
                            {displayNum}
                          </button>
                        )
                      }),
                  )}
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

              {/* Layer 5: Contextual Note Handle & Inline Lyric Input */}
              {handle && <NoteHandle left={handle.left} top={handle.top} below={handle.below} />}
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

          {!playing && normalBars < MAX_SCORE_BARS && (
            <div className="sv-footer-add">
              <button type="button" className="sv-add-bars-btn" onClick={handleAppendSystem}>
                <Icon name="them" size={16} />
                <span>Thêm 4 ô nhịp</span>
              </button>
            </div>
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
  recording,
  showNoteNames,
  isEmptyScore,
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
  recording: boolean
  showNoteNames: boolean
  isEmptyScore: boolean
}) {
  const uniquePercs = useMemo(() => {
    const set = new Set<PercId>()
    for (const sys of page.systems) {
      for (const rl of sys.rhythmRows) set.add(rl.instrument)
    }
    return [...set]
  }, [page.systems])

  return (
    <div
      className="sv-page"
      data-page={page.index}
      data-pos={pos}
      data-active={pos === 'on' ? 'true' : undefined}
      data-live={live ? 'true' : undefined}
    >
      {uniquePercs.length > 0 && (
        <div className="sv-inst-templates" aria-hidden="true">
          {uniquePercs.map((inst) => (
            <span key={inst} data-inst-wrap={inst}>
              <InstrumentArt id={inst} size={32} />
            </span>
          ))}
        </div>
      )}
      <svg
        className="score-svg"
        width={pxW}
        height={pxH}
        viewBox={`0 0 ${vw} ${vh}`}
        aria-hidden="true"
      >
        {uniquePercs.length > 0 && (
          <defs>
            {uniquePercs.map((inst) => (
              <g key={inst} id={`sv-perc-${page.index}-${inst}`}>
                <InstrumentArt id={inst} size={64} />
              </g>
            ))}
          </defs>
        )}
        {page.systems.map((sys) => (
          <System
            key={sys.index}
            sys={sys}
            pageIndex={page.index}
            metrics={metrics}
            selection={selection}
            dragging={dragging}
            hidden={hidden}
            activeMelodyId={activeMelodyId}
            focusedTrackId={focusedTrackId}
            recording={recording}
            showNoteNames={showNoteNames}
            isEmptyScore={isEmptyScore}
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

function PitchGhost({ x, y, p }: { x: number; y: number; p: number }) {
  return (
    <g className="ghost" pointerEvents="none">
      <ellipse
        cx={x}
        cy={y}
        rx={G * 0.62}
        ry={G * 0.46}
        transform={`rotate(-20 ${x} ${y})`}
        style={{ fill: noteColor(p) ?? undefined }}
        className="ghost-head"
      />
      <NameTag x={x} y={y} p={p} />
    </g>
  )
}

function NameTag({ x, y, p }: { x: number; y: number; p: number }) {
  const name = noteName(p)
  return (
    <g className="name-tag" transform={`translate(${x + G * 1.1} ${y})`}>
      <rect
        x={0}
        y={-G * 0.62}
        width={G * 0.62 * name.length + G * 0.6}
        height={G * 1.24}
        rx={G * 0.62}
        style={{ fill: noteColor(p) ?? undefined }}
      />
      <text
        x={G * 0.3}
        y={G * 0.36}
        className="name-tag-text"
        data-light={p % 12 === 4 || p % 12 === 2 ? 'true' : 'false'}
      >
        {name}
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
    return (
      <g className="ghost" pointerEvents="none">
        {g.ledgers.map((ly) => (
          <line key={ly} x1={g.x - G} x2={g.x + G} y1={ly} y2={ly} className="ledger" />
        ))}
        <ellipse
          cx={g.x}
          cy={g.y}
          rx={G * 0.62}
          ry={G * 0.46}
          transform={`rotate(-20 ${g.x} ${g.y})`}
          className="ghost-head"
          style={{
            fill: tool.base >= 8 ? 'transparent' : (noteColor(g.p) ?? undefined),
            stroke: noteColor(g.p) ?? undefined,
          }}
        />
        <NameTag x={g.x} y={g.y} p={g.p} />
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
        height={G * 3.1}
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

/** Pure engraved notes + smooth aligned solfège row BELOW the staff (NEVER inside noteheads!). */
function MelodyNotesLayer({
  notes,
  trackId,
  bottomY,
  metrics: m,
  selection,
  dragging,
  showNoteNames,
  verse0Lyrics,
}: {
  notes: readonly ScoreNoteLayout[]
  trackId: string
  bottomY: number
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  showNoteNames: boolean
  verse0Lyrics?: ReadonlyMap<string, string>
}) {
  const midY = bottomY - 2 * G
  const solfegeY = bottomY + G * 2.05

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
        const color = n.p === null ? undefined : (noteColor(n.p) ?? undefined)
        const open = n.head === 'open' || n.head === 'whole'
        const solfegeInk = n.p !== null ? (SOLFEGE_INK[n.p % 12] ?? '#2b221c') : undefined
        const redundantWithLyric =
          n.p !== null &&
          verse0Lyrics !== undefined &&
          matchesNoteSolfege(verse0Lyrics.get(`${n.bar}:${n.index}`), n.p)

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
            {sel && <circle className="sel-ring" cx={n.x} cy={n.y} r={G * 1.1} />}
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
                    y1={n.y + (n.stemUp ? -2 : 2)}
                    y2={n.stemEndY}
                  />
                )}
                {!n.beamed && <Flags it={n} count={n.flags} />}
                <circle className="halo" cx={n.x} cy={n.y} r={G * 1.05} style={{ fill: color }} />
                {/* 100% pure engraved musical notehead — ZERO text inside! */}
                <g className="pop head-wrap">
                  <ellipse
                    className="head"
                    data-open={open ? 'true' : 'false'}
                    cx={n.x}
                    cy={n.y}
                    rx={m.headRx * (open ? 1.05 : 1)}
                    ry={m.headRy * (open ? 1.05 : 1)}
                    transform={`rotate(-20 ${n.x} ${n.y})`}
                    style={open ? { stroke: color } : { fill: color }}
                  />
                  {open && (
                    <ellipse
                      className="head-rim"
                      cx={n.x}
                      cy={n.y}
                      rx={m.headRx * 1.05 + 1.8}
                      ry={m.headRy * 1.05 + 1.8}
                      transform={`rotate(-20 ${n.x} ${n.y})`}
                    />
                  )}
                </g>
                {/* Smooth, evenly aligned solfège label cleanly BELOW the staff (skipped if verse-0 lyric already shows the exact same solfège) */}
                {showNoteNames && n.p !== null && !redundantWithLyric && (
                  <text className="solfege-below" x={n.x} y={solfegeY} style={{ fill: solfegeInk }}>
                    {noteName(n.p)}
                  </text>
                )}
              </>
            )}
            {Array.from({ length: n.dots }, (_, k) => (
              <circle
                // biome-ignore lint/suspicious/noArrayIndexKey: dots have no identity
                key={k}
                className="ink-fill"
                cx={n.x + m.headRx + G * 0.45 + k * G * 0.4}
                cy={
                  n.rest ? midY - G * 0.5 : n.step !== null && n.step % 2 === 0 ? n.y - G / 2 : n.y
                }
                r={G * 0.16}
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
  recording,
  showNoteNames,
}: {
  em: ExtraMelodySystemLayout
  sys: ScoreSystemLayout
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  isActive: boolean
  recording: boolean
  showNoteNames: boolean
}) {
  const bottomY = em.staff.bottomY
  const topY = em.staff.topY
  const lines = [0, 1, 2, 3, 4].map((k) => bottomY - k * G)
  const accent = melodyMeta(em.instrument).accent

  return (
    <g
      className="extra-melody-lane"
      data-track-lane={em.id}
      data-active={isActive ? 'true' : undefined}
      data-recording={isActive && recording ? 'true' : undefined}
    >
      {isActive && (
        <rect
          className="lane-active-bg"
          x={em.staff.left - 8}
          y={topY - m.topPad * 0.6}
          width={em.staff.right - em.staff.left + 14}
          height={4 * G + m.topPad * 0.6 + m.bottomPad * 0.85}
          rx={10}
        />
      )}
      <rect
        x={em.staff.left - 8}
        y={topY - 2}
        width={4}
        height={4 * G + 4}
        rx={2}
        fill={accent}
        opacity={isActive ? 1 : 0.72}
      />

      {lines.map((y) => (
        <line key={y} className="staff-line" x1={em.staff.left} x2={em.staff.right} y1={y} y2={y} />
      ))}
      <line className="barline" x1={em.staff.left} x2={em.staff.left} y1={topY} y2={bottomY} />
      <Clef x={sys.header.clefX} bottomY={bottomY} />
      {em.keyGlyphs.map((k) => (
        <Accidental key={`${k.kind}${k.step}`} kind={k.kind} x={k.x} y={k.y} />
      ))}
      {sys.timeSig && (
        <TimeSig x={sys.timeSig.x} bottomY={bottomY} num={sys.timeSig.num} den={sys.timeSig.den} />
      )}
      {em.bars.map((b) =>
        b.end === 'final' ? (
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
  pageIndex,
  metrics: m,
  selection,
  dragging,
  hidden,
  activeMelodyId,
  focusedTrackId,
  recording,
  showNoteNames,
  isEmptyScore,
}: {
  sys: ScoreSystemLayout
  pageIndex: number
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  hidden: boolean
  activeMelodyId: string
  focusedTrackId: string | null
  recording: boolean
  showNoteNames: boolean
  isEmptyScore: boolean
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

  // Bottom coordinate for ensemble bracket and continuous connecting barlines
  const lastRhythm = sys.rhythmRows[sys.rhythmRows.length - 1]
  const lastExtra = sys.extraMelodies[sys.extraMelodies.length - 1]
  const ensembleTopY = hidden && sys.rhythmRows[0] ? sys.rhythmRows[0].top + G * 0.2 : topY
  const ensembleBottomY = lastRhythm
    ? lastRhythm.top + lastRhythm.height - G * 0.2
    : lastExtra
      ? lastExtra.staff.bottomY
      : bottomY

  // Build verse-0 lyric lookup so showNoteNames never stacks duplicate solfège over identical verse-0 lyrics
  const verse0Lyrics = useMemo(() => {
    if (!score.showLyrics || sys.lyrics.length === 0) return undefined
    const map = new Map<string, string>()
    for (const l of sys.lyrics) {
      if (l.verse === 0) map.set(`${l.bar}:${l.index}`, l.text)
    }
    return map.size > 0 ? map : undefined
  }, [score.showLyrics, sys.lyrics])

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
            x1={b.end === 'final' ? b.x + b.width - 2.5 : b.x + b.width}
            x2={b.end === 'final' ? b.x + b.width - 2.5 : b.x + b.width}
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
          data-recording={isPrimaryActive && recording ? 'true' : undefined}
        >
          {isPrimaryActive && (
            <rect
              className="lane-active-bg"
              x={sys.staff.left - 8}
              y={topY - m.topPad * 0.6}
              width={sys.staff.right - sys.staff.left + 14}
              height={4 * G + m.topPad * 0.6 + m.bottomPad * 0.85}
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
          <Clef x={sys.header.clefX} bottomY={bottomY} />
          {sys.keyGlyphs.map((k) => (
            <Accidental key={`${k.kind}${k.step}`} kind={k.kind} x={k.x} y={k.y} />
          ))}
          {sys.timeSig && (
            <TimeSig
              x={sys.timeSig.x}
              bottomY={bottomY}
              num={sys.timeSig.num}
              den={sys.timeSig.den}
            />
          )}
          {sys.bars.map((b) =>
            b.end === 'final' ? (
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

      {/* Lyric lane verse numbers */}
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
        metrics={m}
        selection={selection}
        dragging={dragging}
        showNoteNames={showNoteNames}
        verse0Lyrics={verse0Lyrics}
      />

      {/* Quiet hollow note silhouette ONLY on empty score (Bar 1 Beat 1) */}
      {!hidden && isEmptyScore && firstEmpty && sys.index === 0 && (
        <ellipse
          className="hint-head"
          cx={firstEmpty.innerX + m.headInset + G * 0.4}
          cy={midY}
          rx={m.headRx}
          ry={m.headRy}
          transform={`rotate(-20 ${firstEmpty.innerX + m.headInset + G * 0.4} ${midY})`}
        />
      )}

      {/* Lyric lane hints ONLY when score.showLyrics === true (ZERO ghost "Lời 1" on blank score!) */}
      {score.showLyrics &&
        sys.lyricLanes
          .filter((l) => !sys.lyrics.some((x) => x.verse === l.verse))
          .map((l) => (
            <text
              key={`hint${l.verse}`}
              className="hint-text"
              x={(sys.bars[0]?.innerX ?? sys.header.startX) + G * 0.4}
              y={l.y + m.lyricFontPx * 0.3}
              fontSize={m.lyricFontPx * 0.8}
            >
              {`Lời ${l.verse + 1}`}
            </text>
          ))}

      {/* Sung lyrics */}
      {sys.lyrics.map((l) => (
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
            recording={recording}
            showNoteNames={showNoteNames}
          />
        ))}

      {/* Percussion rhythm rows with realistic shaded InstrumentArt */}
      {sys.rhythmRows.map((rl) => {
        const row = score.rhythm.find((r) => r.id === rl.rowId)
        if (!row) return null
        const head = rl.top + rl.height * 0.44
        const dy = head - rl.headY
        const picY = rl.top + rl.height * 0.72
        const sylY = rl.top + rl.height * 0.94
        const hits = sys.hits.filter((h) => h.rowId === rl.rowId)
        const bandX = hidden ? sys.header.startX - G * 0.4 : sys.staff.left
        const bandRight = last ? last.x + last.width : sys.staff.right
        const iconCenterX = hidden ? rl.iconX : sys.header.clefX + G * 0.75
        return (
          <g key={rl.rowId} className="rrow" data-row={rl.rowId}>
            <rect
              className="rrow-band"
              x={bandX}
              y={rl.top + G * 0.18}
              width={Math.max(0, bandRight - bandX)}
              height={rl.height - G * 0.3}
              rx={G * 0.5}
            />
            <g
              transform={`translate(${iconCenterX - G * 0.95} ${rl.top + rl.height * 0.5 - G * 0.95}) scale(${(G * 1.9) / 64})`}
              className="rrow-icon"
            >
              <use href={`#sv-perc-${pageIndex}-${row.instrument}`} />
            </g>
            {sys.bars.map((b) => (
              <BeatSlots key={b.index} bar={b} hits={row.bars[b.index] ?? []} y={head} m={m} />
            ))}
            <g transform={`translate(0 ${dy})`}>
              {sys.hitBeams
                .filter((b) => b.items[0]?.rowId === rl.rowId)
                .map((b) => (
                  <Beam
                    key={`${b.items[0]?.bar}:${b.items[0]?.index}`}
                    b={b}
                    thick={m.beamThickness * 0.85}
                  />
                ))}
            </g>
            {hits.map((h) => (
              <g
                key={`${h.bar}:${h.index}`}
                data-h={`${rl.rowId}:${h.bar}:${h.index}`}
                data-bar={h.bar}
                data-inst={row.instrument}
                className="hit"
                data-px={h.x}
                data-py={picY}
              >
                {h.rest ? (
                  <g className="pop">
                    <Rest base={h.restBase ?? 4} x={h.x} midY={head - G * 0.3} />
                  </g>
                ) : (
                  <>
                    <g transform={`translate(0 ${dy})`}>
                      {h.stemEndY !== null && (
                        <line
                          className="stem"
                          x1={h.stemX}
                          x2={h.stemX}
                          y1={h.y - 2}
                          y2={h.stemEndY}
                        />
                      )}
                      {!h.beamed && <Flags it={h} count={h.flags} />}
                    </g>
                    <g className="pop">
                      <ellipse
                        className="rhead"
                        data-open={h.head !== 'filled' ? 'true' : 'false'}
                        cx={h.x}
                        cy={head}
                        rx={m.headRx * 0.86}
                        ry={m.headRy * 0.86}
                        transform={`rotate(-20 ${h.x} ${head})`}
                      />
                    </g>
                    <g className="pic">
                      <g
                        transform={`translate(${h.x - G * 0.62} ${picY - G * 0.62}) scale(${(G * 1.24) / 64})`}
                      >
                        <use href={`#sv-perc-${pageIndex}-${row.instrument}`} />
                      </g>
                    </g>
                  </>
                )}
                {h.dots > 0 && (
                  <circle
                    className="ink-fill"
                    cx={h.x + m.headRx + G * 0.45}
                    cy={head - G * 0.2}
                    r={G * 0.15}
                  />
                )}
                {h.syllable && (
                  <text className="syllable" x={h.x} y={sylY} fontSize={m.syllableFontPx}>
                    {h.syllable}
                  </text>
                )}
              </g>
            ))}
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
        r={G * 0.2}
      />,
    )
  }
  return <>{dots}</>
}
