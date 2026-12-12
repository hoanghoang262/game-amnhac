import type { PercId } from '@vonhac/contracts'
import {
  barTickX,
  capacityOf,
  hitTestScore,
  ledgerSteps,
  locateInSystem,
  midiToStep,
  noteColor,
  noteName,
  type ScoreBarLayout,
  type ScoreHit,
  type ScorePageLayout,
  type ScoreSystemLayout,
  startTicks,
} from '@vonhac/core'
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { getEditor, onEditorFx, select, showStaff, useEditor } from '@/entities/score'
import { hearSelected, NoteHandle, setPitch } from '@/features/edit-note'
import { LyricInput, type LyricSlot } from '@/features/lyrics-edit'
import { type DragKind, landingTick, placeAt, registerDropTarget } from '@/features/place-note'
import { getPlayback, subscribePlayhead, usePlayback } from '@/features/playback'
import { addRow, setInstrument, snapTick, tapRhythm } from '@/features/rhythm-edit'
import { usePrefs } from '@/shared/settings/prefs'
import { Icon } from '@/shared/ui'
import { clearTextCache, type Fit, fitScore, G } from './fit'
import { Accidental, Beam, Clef, Flags, Rest, Tie, TimeSig } from './Glyphs'
import './score-view.css'

/** What the page needs to know about the paging (for the overview strip). */
export interface ScorePageInfo {
  pages: number
  perPage: number
  /** Page of each bar. */
  pageOfBar: number[]
}

interface Props {
  page: number
  onPage: (page: number) => void
  onInfo?: (info: ScorePageInfo) => void
  /** Extra px under the stage the paper may grow into while performing (the faded dock). */
  growRoom?: number
}

const PAD = 14
/** Side gutter of the stage (room for the page arrows). */
const GUTTER = 64

type Ghost =
  | { kind: 'note'; x: number; y: number; p: number; rest: boolean; ledgers: number[] }
  | { kind: 'slot'; x: number; y: number; w: number }
  | { kind: 'lane'; x: number; y: number }
  | null

const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** The score on paper: one page (two systems, or one) of melody, lyrics and rhythm rows. */
export function ScoreView({ page, onPage, onInfo, growRoom = 0 }: Props) {
  const score = useEditor((s) => s.score)
  const selection = useEditor((s) => s.selection)
  const tool = useEditor((s) => s.tool)
  const playing = usePlayback((p) => p.playing)
  const big = usePrefs().staffZoom > 1
  const stageRef = useRef<HTMLDivElement>(null)
  /** The overlay SVG (pointer input, ghosts) over the page on screen. */
  const svgRef = useRef<SVGSVGElement>(null)
  /** Holds every page; the one on screen is `.sv-page[data-active]`. */
  const canvasRef = useRef<HTMLDivElement>(null)
  /** Layout-contained layer for the bouncing pictures, so adding one never re-lays out the score. */
  const fxRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0, vh: 720 })
  const [fontsTick, setFontsTick] = useState(0)
  const [ghost, setGhost] = useState<Ghost>(null)
  // a rhythm-only piece hides its empty staff (decided when it was opened; "+" brings it back)
  const hideStaff = useEditor((s) => s.hideStaff)
  const [lyric, setLyric] = useState<LyricSlot | null>(null)
  const [pitchDrag, setPitchDrag] = useState<{ y: number; p: number } | null>(null)
  const lastBar = useRef<number | null>(null)

  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      setSize({
        w: Math.max(200, r.width - GUTTER * 2 - PAD * 2),
        h: Math.max(120, r.height - 20 - PAD * 2),
        vh: window.innerHeight,
      })
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Lyric widths are measured with the real font: re-layout once it is loaded.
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
  const fit: Fit | null = useMemo(
    () => (size.w > 0 ? fitScore(score, size.w, size.h, size.vh, big, hideStaff) : null),
    [score, size, fontsTick, big, hideStaff],
  )
  const layout = fit?.layout
  const pages = layout?.pages.length ?? 1
  const shown = Math.max(0, Math.min(page, pages - 1))

  // Off-screen pages skip style and layout (content-visibility). After a re-layout every page is
  // live for two frames, so each gets its style once, off the playback path; then only the page
  // on screen is live, plus the next one, warmed when the browser is idle (before Play, and after
  // every page turn), so a page turn is an opacity change.
  const [primed, setPrimed] = useState(false)
  const [warm, setWarm] = useState(-1)
  const warmKey = shown + 1
  useEffect(() => {
    if (!layout) return
    setPrimed(false)
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => setPrimed(true))
    })
    return () => cancelAnimationFrame(id)
  }, [layout])
  useEffect(() => {
    if (!primed || warm === warmKey || warmKey >= pages) return
    return whenIdle(() => setWarm(warmKey))
  }, [primed, warm, warmKey, pages])

  // The paper grows on Play one frame after the music has been scheduled (the first note sounds
  // START_DELAY later), so the click and the grow never share a frame; it shrinks back at once.
  const [grown, setGrown] = useState(false)
  useEffect(() => {
    if (!playing) {
      setGrown(false)
      return
    }
    let id = requestAnimationFrame(() => {
      id = requestAnimationFrame(() => setGrown(true))
    })
    return () => cancelAnimationFrame(id)
  }, [playing])

  useEffect(() => {
    if (!layout || !onInfo) return
    onInfo({
      pages: layout.pages.length,
      perPage: layout.systemsPerPage,
      pageOfBar: layout.bars.map((b) => b?.page ?? 0),
    })
  }, [layout, onInfo])

  useEffect(() => {
    if (page !== shown) onPage(shown)
  }, [page, shown, onPage])

  // Follow the selection to its page when the selection itself changes (never while playing:
  // playback turns the pages then, and paging by hand must not snap back to an old selection).
  const followed = useRef(selection)
  useEffect(() => {
    if (followed.current === selection) return
    followed.current = selection
    if (!layout || !selection || getPlayback().playing) return
    const p = layout.bars[selection.bar]?.page
    if (p !== undefined && p !== shown) onPage(p)
  }, [selection, layout, shown, onPage])

  // ---- playback: current bar, glowing notes, bouncing pictures (DOM only) ----
  // Nothing here changes SVG geometry: highlights and halos are pre-drawn and only switch
  // opacity (paint), the bouncing pictures are short-lived HTML copies animated with transform.
  const placeHi = useCallback(() => {
    const canvas = canvasRef.current
    for (const r of canvas?.querySelectorAll('.bar-hi[data-on]') ?? []) r.removeAttribute('data-on')
    const bar = lastBar.current
    if (bar !== null)
      canvas?.querySelector(`.bar-hi[data-hi="${bar}"]`)?.setAttribute('data-on', 'true')
  }, [])

  useLayoutEffect(() => {
    if (layout) placeHi()
  }, [layout, placeHi])

  useEffect(() => {
    let live = 0
    return subscribePlayhead((ev) => {
      const canvas = canvasRef.current
      if (ev.kind === 'bar') {
        lastBar.current = ev.bar
        placeHi()
        const p = layout?.bars[ev.bar]?.page
        if (p !== undefined && p !== shown) onPage(p)
        return
      }
      if (ev.kind === 'start' || ev.kind === 'stop') {
        lastBar.current = null
        for (const el of canvas?.querySelectorAll('.note[data-on]') ?? [])
          el.removeAttribute('data-on')
        placeHi()
        return
      }
      if (!canvas) return
      const e = ev.e
      if (e.track === 'melody') {
        if (e.rest) return
        const el = canvas.querySelector(`[data-n="${e.bar}:${e.index}"]`)
        if (ev.kind === 'on') el?.setAttribute('data-on', 'true')
        else el?.removeAttribute('data-on')
        return
      }
      if (ev.kind !== 'on' || e.rest || reduced() || live >= 8 || !fit) return
      const hit = canvas.querySelector(`[data-h="${e.track}:${e.bar}:${e.index}"]`)
      const icon = hit?.querySelector('.pic svg')
      const x = Number(hit?.getAttribute('data-px'))
      const y = Number(hit?.getAttribute('data-py'))
      if (!hit || !icon || !Number.isFinite(x) || !Number.isFinite(y)) return
      const size = G * 1.2 * fit.s
      const fx = document.createElement('div')
      fx.className = 'pic-burst'
      fx.innerHTML = icon.outerHTML
      fx.style.width = `${size}px`
      fx.style.height = `${size}px`
      fx.style.left = `${x * fit.s - size / 2}px`
      fx.style.top = `${y * fit.s - size / 2}px`
      fxRef.current?.appendChild(fx)
      live += 1
      const a = fx.animate(
        [
          { transform: 'translateY(0) scale(1)', opacity: 0.9 },
          { transform: `translateY(${-size * 0.45}px) scale(1.35)`, opacity: 0.85, offset: 0.45 },
          { transform: `translateY(${-size * 0.2}px) scale(1.1)`, opacity: 0 },
        ],
        { duration: 300, easing: 'cubic-bezier(.3,.7,.4,1)' },
      )
      a.onfinish = () => {
        fx.remove()
        live -= 1
      }
    })
  }, [layout, shown, onPage, placeHi, fit])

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
            : `[data-n="${fx.bar}:${fx.index}"] .pop`
          svg
            .querySelector(sel)
            ?.animate(
              [
                { transform: 'scale(0.4)', opacity: 0.2 },
                { transform: 'scale(1.15)', opacity: 1 },
                { transform: 'scale(1)' },
              ],
              { duration: 260, easing: 'ease-out' },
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
              { duration: 320 },
            )
          }
        }
      })
    })
  }, [])

  // ---- pointer: place, select, drag pitch, rhythm taps, lyrics ----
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
      if (!h || !layout) return null
      const m = layout.metrics
      const s = getEditor().score
      if (h.kind === 'staff-position' && kind.kind === 'value') {
        const bar = layout.bars[h.bar] as ScoreBarLayout
        const sys = layout.systems[h.system] as ScoreSystemLayout
        const land = landingTick(s, h.bar, h.tick)
        const x = bar.innerX + m.headInset + barTickX(bar, land.tick)
        const t = getEditor().tool
        const rest = t.rest
        const step = midiToStep(h.pitch) ?? 0
        const y = rest ? sys.staff.bottomY - 2 * G : sys.staff.bottomY - (step * G) / 2
        return {
          kind: 'note',
          x,
          y,
          p: h.pitch,
          rest,
          ledgers: rest ? [] : ledgerSteps(step).map((st) => sys.staff.bottomY - (st * G) / 2),
        }
      }
      if (h.kind === 'rhythm') {
        const bar = layout.bars[h.bar] as ScoreBarLayout
        const sys = layout.systems[h.system] as ScoreSystemLayout
        const rl = sys.rhythmRows.find((r) => r.rowId === h.row)
        if (!rl) return null
        if (kind.kind === 'perc')
          return {
            kind: 'slot',
            x: bar.x,
            y: rl.top + G * 0.3,
            w: sys.staff.right - sys.header.startX,
          }
        const d = getEditor().tool
        const dd = d.dot ? (d.base * 3) / 2 : d.base
        const t = snapTick(capacityOf(s, h.bar), h.tick, dd)
        const x0 = bar.innerX + m.headInset + barTickX(bar, t) - G * 0.7
        const x1 = bar.innerX + m.headInset + barTickX(bar, Math.min(bar.ticks, t + dd)) - G * 0.7
        return { kind: 'slot', x: x0, y: rl.top + G * 0.3, w: Math.max(G * 1.2, x1 - x0) }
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
    [layout],
  )

  const press = useRef<{
    id: number
    x: number
    y: number
    hit: ScoreHit
    dragging: boolean
  } | null>(null)

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || playing) return
    const h = hitAt(e.clientX, e.clientY)
    if (!h) return
    if (lyric && h.kind !== 'lyric') setLyric(null)
    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, hit: h, dragging: false }
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    if (h.kind === 'note') {
      select({ kind: 'note', bar: h.bar, index: h.index })
      hearSelected()
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const pr = press.current
    if (pr && pr.id === e.pointerId) {
      if (pr.hit.kind === 'note') {
        if (!pr.dragging && Math.abs(e.clientY - pr.y) > 6) pr.dragging = true
        if (pr.dragging && layout) {
          const v = toVirtual(e.clientX, e.clientY)
          if (!v) return
          const t = locateInSystem(layout, pr.hit.system, v.x, v.y)
          const n = layout.systems[pr.hit.system]?.notes.find(
            (x) =>
              x.bar === (pr.hit as { bar: number }).bar &&
              x.index === (pr.hit as { index: number }).index,
          )
          if (t && n && n.p !== null) {
            const y =
              (layout.systems[pr.hit.system] as ScoreSystemLayout).staff.bottomY - (t.step * G) / 2
            setPitchDrag((cur) => (cur && cur.p === t.midi ? cur : { y, p: t.midi }))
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
      placeAt(h.bar, h.tick, h.pitch)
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

  // drop target for drags from the dock
  useEffect(() => {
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
        if (h.kind === 'staff-position') return placeAt(h.bar, h.tick, h.pitch)
        if (h.kind === 'rhythm') return tapRhythm(h.row, h.bar, h.tick)
        return false
      },
      leave: () => setGhost(null),
    })
  }, [hitAt, ghostFor])

  if (!fit || !layout) return <div ref={stageRef} className="sv-stage" />
  const s = fit.s
  const pg = layout.pages[shown]
  const m = layout.metrics
  const pxW = fit.pageW * s
  const pxH = fit.pageH * s
  const paperW = pxW + PAD * 2
  const paperH = pxH + PAD * 2
  const stageH = size.h + PAD * 2 + 20
  const below = (stageH - paperH) / 2 + growRoom
  const grow = Math.max(
    1,
    Math.min(1.16, (size.w + PAD * 2 + GUTTER * 1.6) / paperW, 1 + Math.max(0, below) / paperH),
  )

  // selected note position for the handle
  let handle: { left: number; top: number; below: boolean } | null = null
  if (selection?.kind === 'note' && !playing && !lyric) {
    for (const sys of pg?.systems ?? []) {
      const n = sys.notes.find((x) => x.bar === selection.bar && x.index === selection.index)
      if (!n) continue
      // above the note (it may float over the overview strip); below only with no room at all
      const topY = Math.min(n.y - m.headRy, n.stemEndY ?? n.y) - G * 0.5
      const offsetTop = (stageH - paperH) / 2 + PAD
      const belowIt = offsetTop + topY * s < 16
      handle = belowIt
        ? {
            left: n.x * s,
            top: (Math.max(n.y + m.headRy, n.stemEndY ?? n.y) + G * 0.6) * s,
            below: true,
          }
        : { left: n.x * s, top: topY * s, below: false }
    }
  }

  let lyricPos: { left: number; top: number } | null = null
  if (lyric) {
    for (const sys of pg?.systems ?? []) {
      const n = sys.notes.find((x) => x.bar === lyric.bar && x.index === lyric.index)
      const lane = sys.lyricLanes[lyric.verse]
      if (n && lane) lyricPos = { left: n.x * s, top: lane.y * s }
    }
  }

  return (
    <div ref={stageRef} className="sv-stage">
      <div
        className="sv-paper"
        data-grow={grown ? 'true' : 'false'}
        style={{ ['--grow' as string]: String(grow), width: paperW, height: paperH }}
      >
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
          ref={canvasRef}
          className="sv-canvas"
          style={{ width: pxW, height: pxH }}
          data-page={shown}
          role="img"
          aria-label={`Bản nhạc, trang ${shown + 1} / ${pages}`}
        >
          {layout.pages.map((p) => (
            <PageView
              key={p.index}
              page={p}
              pos={p.index === shown ? 'on' : p.index < shown ? 'before' : 'after'}
              live={!primed || p.index === shown || (p.index === shown + 1 && warm === warmKey)}
              pxW={pxW}
              pxH={pxH}
              vw={fit.pageW}
              vh={fit.pageH}
              metrics={m}
              selection={selection}
              dragging={pitchDrag !== null}
              hidden={layout.melodyHidden}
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
              <PitchGhost x={handleX(pg?.systems, selection)} y={pitchDrag.y} p={pitchDrag.p} />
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
          <div ref={fxRef} className="sv-fx" aria-hidden="true" />
          {handle && <NoteHandle left={handle.left} top={handle.top} below={handle.below} />}
          {lyric && lyricPos && (
            <LyricInput
              slot={lyric}
              left={lyricPos.left}
              top={lyricPos.top}
              fontPx={(m.lyricFontPx * s) | 0}
              onMove={setLyric}
            />
          )}
        </div>
      </div>
      {pages > 1 && !playing && (
        <>
          <button
            type="button"
            className="page-btn page-prev"
            aria-label="Trang trước"
            disabled={shown === 0}
            onClick={() => onPage(shown - 1)}
          >
            <Icon name="buoc-truoc" size={32} />
          </button>
          <button
            type="button"
            className="page-btn page-next"
            aria-label="Trang sau"
            disabled={shown >= pages - 1}
            onClick={() => onPage(shown + 1)}
          >
            <Icon name="buoc-tiep" size={32} />
          </button>
        </>
      )}
    </div>
  )
}

/**
 * One page of the score, drawn once and kept: turning a page only changes `data-pos`
 * (opacity/transform in CSS), so playback never rebuilds the drawing.
 */
/** Run `fn` when the browser is idle (at the latest after 600 ms). Returns a cancel. */
function whenIdle(fn: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout: 600 })
    return () => window.cancelIdleCallback(id)
  }
  const t = setTimeout(fn, 200)
  return () => clearTimeout(t)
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
          />
        ))}
      </svg>
    </div>
  )
})

function handleX(
  systems: ScoreSystemLayout[] | undefined,
  sel: ReturnType<typeof getEditor>['selection'],
): number {
  if (sel?.kind !== 'note') return 0
  for (const sys of systems ?? []) {
    const n = sys.notes.find((x) => x.bar === sel.bar && x.index === sel.index)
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
        height={G * 4}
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

// ---- one system ----

/** Rhythm-only view: short barlines through the rows, and the time signature beside them. */
function RhythmFrame({ sys }: { sys: ScoreSystemLayout }) {
  const rows = sys.rhythmRows
  const first = rows[0]
  const lastRow = rows[rows.length - 1]
  if (!first || !lastRow) return null
  const y1 = first.top + G * 0.25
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
}: {
  sys: ScoreSystemLayout
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  hidden: boolean
}) {
  const score = useEditor((s) => s.score)
  const bottomY = sys.staff.bottomY
  const midY = bottomY - 2 * G
  const lines = [0, 1, 2, 3, 4].map((k) => bottomY - k * G)
  const last = sys.bars[sys.bars.length - 1]
  const firstEmptyIndex = score.melody.bars.findIndex((b) => b.length === 0)
  const firstEmpty = sys.bars.find((b) => b.index === firstEmptyIndex && !b.isPickup)
  return (
    <g className="system" data-system={sys.index}>
      {sys.bars.map((b) => (
        <rect
          key={`hi${b.index}`}
          className="bar-hi"
          data-hi={b.index}
          rx={G * 0.4}
          x={b.x + 2}
          y={sys.y + G * 0.6}
          width={b.width - 4}
          height={sys.height - m.systemGap - G * 0.6}
        />
      ))}
      {!hidden && (
        <>
          {/* staff */}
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
            y1={bottomY - 4 * G}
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
                  y1={bottomY - 4 * G}
                  y2={bottomY}
                />
                <line
                  className="barline-thick"
                  x1={b.x + b.width - 2.5}
                  x2={b.x + b.width - 2.5}
                  y1={bottomY - 4 * G}
                  y2={bottomY}
                />
              </g>
            ) : (
              <line
                key={b.index}
                className="barline"
                x1={b.x + b.width}
                x2={b.x + b.width}
                y1={bottomY - 4 * G}
                y2={bottomY}
              />
            ),
          )}
        </>
      )}
      {hidden && <RhythmFrame sys={sys} />}
      {/* invisible zones (tests and tools locate bars, lanes and rows by them) */}
      {!hidden &&
        sys.bars.map((b) => (
          <rect
            key={`z${b.index}`}
            className="zone"
            data-bar-zone={b.index}
            x={b.x}
            y={bottomY - 4 * G}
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
      {/* bar numbers: small, above the first bar of the system */}
      {!hidden && sys.bars[0] && !sys.bars[0].isPickup && (
        <text className="bar-num" x={sys.bars[0].x + 4} y={bottomY - 4 * G - G * 0.7}>
          {sys.bars[0].index + (score.pickupTicks > 0 ? 0 : 1)}
        </text>
      )}
      {/* lyric lane verse numbers */}
      {score.verses > 1 &&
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

      {/* melody */}
      {sys.ties.map((t) => (
        <Tie key={`${t.from.bar}:${t.from.index}:${t.open ?? ''}`} t={t} />
      ))}
      {sys.beams.map((b) => (
        <Beam key={`${b.items[0]?.bar}:${b.items[0]?.index}`} b={b} thick={m.beamThickness} />
      ))}
      {sys.notes.map((n) => {
        const key = `${n.bar}:${n.index}`
        const sel =
          selection?.kind === 'note' && selection.bar === n.bar && selection.index === n.index
        const color = n.p === null ? undefined : (noteColor(n.p) ?? undefined)
        const open = n.head === 'open' || n.head === 'whole'
        return (
          <g
            key={key}
            className="note"
            data-n={key}
            data-bar={n.bar}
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
                    y1={n.y + (n.stemUp ? -2 : 2)}
                    y2={n.stemEndY}
                  />
                )}
                {!n.beamed && <Flags it={n} count={n.flags} />}
                <circle className="halo" cx={n.x} cy={n.y} r={G * 1.05} style={{ fill: color }} />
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
                      rx={m.headRx * 1.05 + 2}
                      ry={m.headRy * 1.05 + 2}
                      transform={`rotate(-20 ${n.x} ${n.y})`}
                    />
                  )}
                </g>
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
      {/* quiet hints on an empty score: where the next notes go, and the lyric lane */}
      {!hidden && firstEmpty && (
        <ellipse
          className="hint-head"
          cx={firstEmpty.x + firstEmpty.width / 2}
          cy={midY}
          rx={m.headRx}
          ry={m.headRy}
          transform={`rotate(-20 ${firstEmpty.x + firstEmpty.width / 2} ${midY})`}
        />
      )}
      {sys.lyricLanes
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
      {/* lyrics */}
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

      {/* rhythm rows */}
      {sys.rhythmRows.map((rl) => {
        const row = score.rhythm.find((r) => r.id === rl.rowId)
        if (!row) return null
        const head = rl.top + G * 2.05
        const dy = head - rl.headY
        const picY = rl.top + G * 3.15
        const sylY = rl.top + G * 4.35
        const hits = sys.hits.filter((h) => h.rowId === rl.rowId)
        return (
          <g key={rl.rowId} className="rrow" data-row={rl.rowId}>
            <rect
              className="rrow-band"
              x={sys.header.startX - G * 0.4}
              y={rl.top + G * 0.25}
              width={(last ? last.x + last.width : sys.staff.right) - sys.header.startX + G * 0.4}
              height={rl.height - G * 0.35}
              rx={G * 0.5}
            />
            <g
              transform={`translate(${rl.iconX - G * 1.15} ${rl.top + G * 1.1})`}
              className="rrow-icon"
            >
              <Icon name={row.instrument} size={G * 2.3} />
            </g>
            {/* empty beat slots */}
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
                className="hit"
                data-px={h.x}
                data-py={picY}
              >
                {h.rest ? (
                  <g className="pop">
                    <Rest base={h.restBase ?? 4} x={h.x} midY={head - G * 0.5} />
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
                        rx={m.headRx * 0.92}
                        ry={m.headRy * 0.92}
                        transform={`rotate(-20 ${h.x} ${head})`}
                      />
                    </g>
                    <g className="pic">
                      <g transform={`translate(${h.x - G * 0.6} ${picY - G * 0.6})`}>
                        <Icon name={row.instrument} size={G * 1.2} />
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
        r={G * 0.22}
      />,
    )
  }
  return <>{dots}</>
}
