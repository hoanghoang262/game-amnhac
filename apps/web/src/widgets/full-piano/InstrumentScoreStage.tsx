import {
  type AccidentalKind,
  type DraftSurface,
  MAX_WRITTEN_PITCH,
  MIN_WRITTEN_PITCH,
  type PercId,
  type Score,
} from '@vonhac/contracts'
import {
  ACC_NATURAL,
  G_CLEF,
  hitTestScore,
  layoutScore,
  noteColor,
  noteInk,
  noteName,
  REST_EIGHTH,
  REST_HALF,
  REST_QUARTER,
  type ScoreBeamLayout,
  type ScoreHitLayout,
  type ScoreLayout,
  type ScoreNoteLayout,
  type ScoreSystemLayout,
  type ScoreTieLayout,
  TIME_2,
  TIME_3,
  TIME_4,
} from '@vonhac/core'
import {
  type PointerEvent as ReactPointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  type DraftSelection,
  type DraftTool,
  deleteDraftHitAt,
  deleteDraftNoteAt,
  draftHasContent,
  draftToolTicks,
  placeDraftHitAt,
  placeDraftNoteAt,
  resolvePercHitId,
  selectDraft,
} from '@/entities/instrument-draft'
import { audio, previewPerc } from '@/shared/audio'
import { InstrumentArt } from '@/shared/ui'
import { type FullLabelMode, percIdToMeta } from './keyboardMap'

export const STAGE_GAP = 19
const FS = (STAGE_GAP * 4) / 1000
const DIGITS: Record<number, string> = { 2: TIME_2, 3: TIME_3, 4: TIME_4 }

export interface PaletteDragPreview {
  base: number
  dot: boolean
  rest: boolean
  clientX: number
  clientY: number
}

export interface InstrumentScoreStageProps {
  score: Score
  activeSurface: DraftSurface
  tool: DraftTool
  eraseMode: boolean
  selection: DraftSelection | null
  labelMode: FullLabelMode
  emptyPrompt: string
  isLiveRecording: boolean
  onStopLiveRecording?: () => void
  /** Active palette drag state from `InstrumentToolbar` for live ghost placement preview. */
  dragPreview: PaletteDragPreview | null
  /** Ref to the rendered SVG element so `FullPiano` can drive DOM-only playback lighting & playhead. */
  svgRef: RefObject<SVGSVGElement | null>
  /** Called whenever layout recalculates so `FullPiano` can map playback events to playhead coordinates. */
  onLayoutChange?: (layout: ScoreLayout) => void
  /** Register drop callback so `InstrumentToolbar` can commit a dragged note/rest onto the staff. */
  dropHandlerRef: RefObject<((clientX: number, clientY: number, item: DraftTool) => boolean) | null>
}

function StageClef({ x, bottomY }: { x: number; bottomY: number }) {
  return (
    <path
      className="fp-clef fp-ink-fill"
      d={G_CLEF}
      transform={`translate(${x + 3.5} ${bottomY - STAGE_GAP}) scale(${FS})`}
    />
  )
}

function StageTimeSig({
  x,
  bottomY,
  num,
  den,
}: {
  x: number
  bottomY: number
  num: number
  den: number
}) {
  const w = 440 * FS
  return (
    <g className="fp-time-sig">
      <path
        className="fp-ink-fill"
        d={DIGITS[num]}
        transform={`translate(${x - w / 2} ${bottomY - 3 * STAGE_GAP}) scale(${FS})`}
      />
      <path
        className="fp-ink-fill"
        d={DIGITS[den]}
        transform={`translate(${x - w / 2} ${bottomY - STAGE_GAP}) scale(${FS})`}
      />
    </g>
  )
}

function StagePercTimeSig({
  x,
  centerY,
  num,
  den,
}: {
  x: number
  centerY: number
  num: number
  den: number
}) {
  const s = FS * 0.72
  const w = 440 * s
  return (
    <g className="fp-time-sig fp-perc-time-sig">
      <path
        className="fp-ink-fill"
        d={DIGITS[num]}
        transform={`translate(${x - w / 2} ${centerY - 15}) scale(${s})`}
      />
      <path
        className="fp-ink-fill"
        d={DIGITS[den]}
        transform={`translate(${x - w / 2} ${centerY + 15}) scale(${s})`}
      />
    </g>
  )
}

function StageAccidental({ kind, x, y }: { kind: AccidentalKind; x: number; y: number }) {
  const G = STAGE_GAP
  if (kind === 'natural') {
    return (
      <path
        className="fp-ink-fill fp-acc-natural"
        d={ACC_NATURAL}
        transform={`translate(${x - 85 * FS} ${y}) scale(${FS * 0.88})`}
      />
    )
  }
  if (kind === 'flat') {
    return (
      <g transform={`translate(${x} ${y})`}>
        <path
          className="fp-ink-stroke"
          d={`M-3.6 ${-G * 1.5}V${G * 0.42}`}
          strokeWidth={1.8}
          fill="none"
        />
        <path
          className="fp-ink-fill"
          d={`M-3.6 ${G * 0.42}C3.6 ${G * 0.05} 8.2 ${-G * 0.28} 5.4 ${-G * 0.46}C2.7 ${-G * 0.64} -0.9 ${-G * 0.46} -3.6 ${-G * 0.14}V${-G * 0.02}C-0.9 ${-G * 0.28} 1.8 ${-G * 0.35} 2.7 ${-G * 0.22}C3.6 ${-G * 0.04} 0.9 ${G * 0.18} -3.6 ${G * 0.35}Z`}
        />
      </g>
    )
  }
  return (
    <g
      transform={`translate(${x} ${y})`}
      className="fp-ink-stroke"
      fill="none"
      strokeLinecap="round"
    >
      <path d={`M-2.2 ${-G * 0.96}V${G * 0.96}M2.2 ${-G * 1.1}V${G * 0.82}`} strokeWidth={1.5} />
      <path
        d={`M-5.4 ${-G * 0.18}L5.4 ${-G * 0.46}M-5.4 ${G * 0.46}L5.4 ${G * 0.18}`}
        strokeWidth={2.8}
      />
    </g>
  )
}

function StageRest({ base, x, midY }: { base: number; x: number; midY: number }) {
  const G = STAGE_GAP
  if (base >= 16) {
    return (
      <path
        className="fp-ink-fill"
        d={REST_HALF}
        transform={`translate(${x - 141 * FS} ${midY - G + 144 * FS}) scale(${FS})`}
      />
    )
  }
  if (base >= 8) {
    return (
      <path
        className="fp-ink-fill"
        d={REST_HALF}
        transform={`translate(${x - 141 * FS} ${midY}) scale(${FS})`}
      />
    )
  }
  if (base >= 4) {
    return (
      <path
        className="fp-ink-fill"
        d={REST_QUARTER}
        transform={`translate(${x - 135 * FS} ${midY}) scale(${FS})`}
      />
    )
  }
  const one = (dy: number, dx: number) => (
    <path
      className="fp-ink-fill"
      d={REST_EIGHTH}
      transform={`translate(${x - 124 * FS + dx} ${midY + dy}) scale(${FS})`}
    />
  )
  return base >= 2 ? (
    one(0, 0)
  ) : (
    <>
      {one(-G * 0.5, 1.8)}
      {one(G * 0.5, -1.4)}
    </>
  )
}

function StageFlags({
  it,
  count,
}: {
  it: { stemX: number; stemUp: boolean; stemEndY: number | null }
  count: number
}) {
  if (it.stemEndY === null || count === 0) return null
  const G = STAGE_GAP
  const dir = it.stemUp ? 1 : -1
  const out = []
  for (let k = 0; k < count; k++) {
    const y0 = it.stemEndY + dir * k * G * 0.58
    const x0 = it.stemX - 0.8
    const d = [
      `M ${x0} ${y0}`,
      `C ${x0 + G * 0.08} ${y0 + dir * G * 0.42}, ${x0 + G * 0.86} ${y0 + dir * G * 0.62}, ${x0 + G * 0.72} ${y0 + dir * G * 1.48}`,
      `C ${x0 + G * 0.66} ${y0 + dir * G * 1.72}, ${x0 + G * 0.44} ${y0 + dir * G * 1.92}, ${x0 + G * 0.34} ${y0 + dir * G * 1.84}`,
      `C ${x0 + G * 0.62} ${y0 + dir * G * 1.34}, ${x0 + G * 0.5} ${y0 + dir * G * 0.88}, ${x0} ${y0 + dir * G * 0.48}`,
      'Z',
    ].join(' ')
    out.push(<path key={k} className="fp-ink-fill" d={d} />)
  }
  return <>{out}</>
}

function StageBeam<T extends ScoreNoteLayout | ScoreHitLayout>({
  b,
  thick,
}: {
  b: ScoreBeamLayout<T>
  thick: number
}) {
  const G = STAGE_GAP
  const span = b.x2 - b.x1 || 1
  const yAt = (x: number) => b.y1 + ((b.y2 - b.y1) * (x - b.x1)) / span
  const inward = b.up ? 1 : -1
  return (
    <>
      {b.segments.map((seg) => {
        const a = b.items[seg.from] as T
        const z = b.items[seg.to] as T
        let xa = a.stemX
        let xb = z.stemX
        if (seg.from === seg.to) {
          const stub = G * 0.9
          if (seg.stub === 'left') xa = xb - stub
          else xb = xa + stub
        }
        const off = (seg.level - 1) * (thick + G * 0.2) * inward
        const ya = yAt(xa) + off
        const yb = yAt(xb) + off
        const t = thick * (b.up ? 1 : -1)
        return (
          <path
            key={`${seg.level}:${seg.from}:${seg.to}`}
            className="fp-ink-fill"
            d={`M${xa - 0.9} ${ya}L${xb + 0.9} ${yb}L${xb + 0.9} ${yb + t}L${xa - 0.9} ${ya + t}Z`}
          />
        )
      })}
    </>
  )
}

function StageTie({ t }: { t: ScoreTieLayout }) {
  const G = STAGE_GAP
  const dir = t.above ? -1 : 1
  const x1 = t.x1 + 2
  const x2 = t.x2 - 2
  const mid = (x1 + x2) / 2
  const h = Math.min(G * 0.85, Math.max(G * 0.42, (x2 - x1) * 0.18))
  return (
    <path
      className="fp-ink-fill"
      d={`M${x1} ${t.y}Q${mid} ${t.y + dir * h * 1.3} ${x2} ${t.y}Q${mid} ${t.y + dir * h} ${x1} ${t.y}Z`}
    />
  )
}

function formatSolfegeLabel(
  p: number,
  acc: AccidentalKind | undefined,
  mode: FullLabelMode,
): string {
  const base = noteName(p, mode)
  if (!acc) return base
  if (acc === 'sharp') return `${base}♯`
  if (acc === 'flat') return `${base}♭`
  return `${base}♮`
}

/**
 * Real engraved SVG music staff & rhythm staff stage for `Nhạc cụ` (Mode 2).
 * - Uses Ring-0 `layoutScore(score, { width, gap: 18, scrollable: true, masterColumns: 4,
 *   tapPitchRange: { min: 48, max: 84 }, hideMelody: activeSurface === 'percussion' })`.
 * - Supports click-to-place/select/erase AND pointer drag-and-drop from the note palette.
 * - Playback highlights notes/hits & moves the playhead via DOM attributes (zero React re-renders per note).
 */
export function InstrumentScoreStage({
  score,
  activeSurface,
  tool,
  eraseMode,
  selection,
  labelMode,
  emptyPrompt,
  isLiveRecording,
  onStopLiveRecording,
  dragPreview,
  svgRef,
  onLayoutChange,
  dropHandlerRef,
}: InstrumentScoreStageProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const [stageWidth, setStageWidth] = useState(780)

  useEffect(() => {
    const el = scrollRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const update = () => {
      const next = Math.max(300, Math.floor(el.clientWidth - 16))
      setStageWidth((prev) => (Math.abs(prev - next) >= 4 ? next : prev))
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const isPerc = activeSurface === 'percussion'
  // On melodic surfaces strip hidden percussion rows before layout so empty rhythm
  // tracks never reserve ~170px of phantom vertical whitespace between systems.
  const layoutInput = useMemo(() => (isPerc ? score : { ...score, rhythm: [] }), [score, isPerc])
  // Balanced engraving on Nhạc cụ:
  // - 2/4 fits all 4 default bars on 1 clean full-width line on desktop (zero orphan Bar 4!).
  // - 3/4 and 4/4 put 2 spacious bars per line (Bars 1-2 on Line 1, Bars 3-4 dead-straight below on Line 2).
  // - For 2-line percussion signatures (3/4 & 4/4), slightly wider logical canvas fits both rows 0px-clipped at 1366×768.
  const logicalWidth =
    stageWidth >= 640
      ? Math.max(stageWidth, isPerc && score.timeSig !== '2/4' ? 1180 : 1060)
      : Math.max(stageWidth, 430)
  const masterColumns = stageWidth < 640 ? 2 : score.timeSig === '2/4' ? 4 : 2
  const layout = useMemo(
    () =>
      layoutScore(layoutInput, {
        width: logicalWidth,
        gap: STAGE_GAP,
        scrollable: true,
        masterColumns,
        ...(isPerc ? { textWidth: () => 0 } : {}),
        metrics: isPerc
          ? {
              sidePad: 22,
              endPad: 24,
              clefW: STAGE_GAP * 4.4,
              sigW: STAGE_GAP * 2.15,
              barPad: STAGE_GAP * 1.1,
              minCol: STAGE_GAP * 2.15,
              rhythmRowH: STAGE_GAP * 6.2,
              rhythmStemLen: STAGE_GAP * 1.9,
              syllableFontPx: 0,
              topPad: STAGE_GAP * 1.45,
              bottomPad: STAGE_GAP * 2.25,
              systemGap: STAGE_GAP * 0.35,
            }
          : {
              sidePad: 26,
              endPad: 14,
              clefW: STAGE_GAP * 3.55,
              sigW: STAGE_GAP * 2.65,
              barPad: STAGE_GAP * 1.65,
              minCol: STAGE_GAP * 2.5,
              topPad: STAGE_GAP * 1.05,
              bottomPad: STAGE_GAP * 1.45,
              systemGap: STAGE_GAP * 0.48,
            },
        tapPitchRange: { min: MIN_WRITTEN_PITCH, max: MAX_WRITTEN_PITCH },
        hideMelody: isPerc,
      }),
    [layoutInput, logicalWidth, masterColumns, isPerc],
  )

  useEffect(() => {
    onLayoutChange?.(layout)
  }, [layout, onLayoutChange])

  const page = layout.pages[0]
  const svgW = layout.width
  const svgH = Math.max(150, (page?.height ?? 180) + (isPerc ? 8 : 0))
  const m = layout.metrics
  const hasContent = draftHasContent(score)

  const clientToSvg = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const svg = svgRef.current
      if (!svg) return null
      const rect = svg.getBoundingClientRect()
      if (rect.width <= 0 || rect.height <= 0) return null
      if (
        clientX < rect.left ||
        clientX > rect.right ||
        clientY < rect.top ||
        clientY > rect.bottom
      ) {
        return null
      }
      return {
        x: ((clientX - rect.left) / rect.width) * svgW,
        y: ((clientY - rect.top) / rect.height) * svgH,
      }
    },
    [svgRef, svgW, svgH],
  )

  const previewSound = useCallback(
    (pitch: number | null, perc?: PercId) => {
      if (perc) {
        previewPerc(perc, true)
        return
      }
      if (pitch === null) return
      const timbre = activeSurface === 'percussion' ? score.melody.instrument : activeSurface
      void audio.unlock()
      audio.noteWith(timbre, pitch, audio.now() + 0.01, 0.28, undefined, 0.8)
    },
    [activeSurface, score.melody.instrument],
  )

  // Handle pointer drop from InstrumentToolbar palette
  useEffect(() => {
    dropHandlerRef.current = (clientX: number, clientY: number, item: DraftTool) => {
      const pt = clientToSvg(clientX, clientY)
      if (!pt) return false
      const hit = hitTestScore(layout, 0, pt.x, pt.y)
      const d = draftToolTicks(item)
      if (hit.kind === 'staff-position') {
        const ok = placeDraftNoteAt(hit.bar, hit.tick, item.rest ? null : hit.pitch, d)
        if (ok && !item.rest) previewSound(hit.pitch)
        return ok
      }
      if (hit.kind === 'rhythm') {
        const ok = placeDraftHitAt(hit.row, hit.bar, hit.tick, d, item.rest)
        const row = score.rhythm.find((r) => r.id === hit.row)
        if (ok && !item.rest && row) previewSound(null, row.instrument)
        return ok
      }
      return false
    }
    return () => {
      dropHandlerRef.current = null
    }
  }, [dropHandlerRef, clientToSvg, layout, previewSound, score.rhythm])

  const ghostHover = useMemo(() => {
    if (!dragPreview) return null
    const pt = clientToSvg(dragPreview.clientX, dragPreview.clientY)
    if (!pt) return null
    const hit = hitTestScore(layout, 0, pt.x, pt.y)
    if (hit.kind === 'staff-position') {
      const sys = layout.systems[hit.system]
      if (!sys) return null
      const y = sys.staff.bottomY - hit.step * (m.gap / 2)
      return {
        kind: 'note' as const,
        x: pt.x,
        y,
        pitch: hit.pitch,
        rest: dragPreview.rest,
      }
    }
    if (hit.kind === 'rhythm') {
      const sys = layout.systems[hit.system]
      const row = sys?.rhythmRows.find((r) => r.rowId === hit.row)
      if (!row) return null
      return {
        kind: 'hit' as const,
        x: pt.x,
        y: row.headY,
        rest: dragPreview.rest,
      }
    }
    return null
  }, [dragPreview, clientToSvg, layout, m.gap])

  const handleSvgPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const pt = clientToSvg(e.clientX, e.clientY)
    if (!pt) return
    const hit = hitTestScore(layout, 0, pt.x, pt.y)
    if (hit.kind === 'note') {
      if (eraseMode) {
        deleteDraftNoteAt(hit.bar, hit.index)
        return
      }
      selectDraft({ kind: 'note', bar: hit.bar, index: hit.index })
      const note = score.melody.bars[hit.bar]?.[hit.index]
      if (note && note.p !== null) previewSound(note.p)
      return
    }
    if (hit.kind === 'staff-position') {
      if (eraseMode) return
      const d = draftToolTicks(tool)
      const ok = placeDraftNoteAt(hit.bar, hit.tick, tool.rest ? null : hit.pitch, d)
      if (ok && !tool.rest) previewSound(hit.pitch)
      return
    }
    if (hit.kind === 'rhythm') {
      if (eraseMode) {
        if (hit.index !== undefined) deleteDraftHitAt(hit.row, hit.bar, hit.tick)
        return
      }
      if (hit.index !== undefined) {
        selectDraft({ kind: 'hit', row: hit.row, bar: hit.bar, index: hit.index })
        const row = score.rhythm.find((r) => r.id === hit.row)
        if (row) {
          const hitObj = row.bars[hit.bar]?.[hit.index]
          const hitPerc = resolvePercHitId(hitObj?.syllable, row.instrument)
          previewSound(null, hitPerc)
        }
        return
      }
      const d = draftToolTicks(tool)
      const ok = placeDraftHitAt(hit.row, hit.bar, hit.tick, d, tool.rest)
      const row = score.rhythm.find((r) => r.id === hit.row)
      if (ok && !tool.rest && row) previewSound(null, row.instrument)
      return
    }
    selectDraft(null)
  }

  return (
    <div
      className="fp-score-stage-body"
      data-erase={eraseMode ? 'true' : undefined}
      data-mode-perc={isPerc ? 'true' : undefined}
    >
      {isLiveRecording && (
        <div className="fp-live-rec-banner" role="status" aria-live="polite">
          <span className="fp-live-rec-dot" aria-hidden="true" />
          <span>Đang thu theo tay — chơi phím đàn rồi bấm Dừng thu để ghi vào khuông</span>
          {onStopLiveRecording && (
            <button
              type="button"
              className="fp-live-rec-stop"
              data-live-stop="true"
              onClick={onStopLiveRecording}
            >
              Dừng thu
            </button>
          )}
        </div>
      )}

      <div
        ref={scrollRef}
        className="fp-score-scroll"
        data-empty={!hasContent && !isLiveRecording ? 'true' : undefined}
      >
        <svg
          ref={svgRef}
          className="fp-score-svg fp-staff-svg"
          data-draft-score-svg="true"
          viewBox={`0 0 ${svgW} ${svgH}`}
          width="100%"
          style={{ aspectRatio: `${svgW} / ${svgH}` }}
          role="img"
          aria-label={isPerc ? 'Khuông nhịp bộ gõ bản nháp' : 'Khuông nhạc bản nháp đàn'}
          onPointerDown={handleSvgPointerDown}
        >
          {/* Warm cream paper canvas */}
          <rect x="0" y="0" width={svgW} height={svgH} rx="12" className="fp-paper-bg" />

          {page?.systems.map((sys) => (
            <SystemGroup
              key={sys.index}
              sys={sys}
              score={score}
              layout={layout}
              selection={selection}
              labelMode={labelMode}
              isPerc={isPerc}
            />
          ))}

          {/* Live drag-drop ghost indicator */}
          {ghostHover && (
            <g className="fp-drop-ghost" pointerEvents="none">
              <circle
                cx={ghostHover.x}
                cy={ghostHover.y}
                r={m.headRx * 1.25}
                fill={
                  ghostHover.kind === 'note' && !ghostHover.rest
                    ? (noteColor(ghostHover.pitch) ?? '#10b981')
                    : '#10b981'
                }
                opacity="0.32"
              />
              <ellipse
                cx={ghostHover.x}
                cy={ghostHover.y}
                rx={m.headRx}
                ry={m.headRy}
                transform={`rotate(-22 ${ghostHover.x} ${ghostHover.y})`}
                fill={
                  ghostHover.kind === 'note' && !ghostHover.rest
                    ? (noteColor(ghostHover.pitch) ?? '#10b981')
                    : '#10b981'
                }
                opacity="0.85"
              />
            </g>
          )}

          {/* Playback playhead driven directly via DOM attributes (zero React re-renders) */}
          <line
            className="fp-playhead"
            data-playhead="true"
            x1="0"
            y1="0"
            x2="0"
            y2="0"
            opacity="0"
          />
        </svg>

        {!hasContent && !isLiveRecording && (
          <div className="fp-score-empty-hint" aria-live="polite">
            {emptyPrompt} — chạm phím đàn hoặc kéo nốt lên khuông để ghi bản nháp
          </div>
        )}
      </div>
    </div>
  )
}

function SystemGroup({
  sys,
  score,
  layout,
  selection,
  labelMode,
  isPerc,
}: {
  sys: ScoreSystemLayout
  score: Score
  layout: ScoreLayout
  selection: DraftSelection | null
  labelMode: FullLabelMode
  isPerc: boolean
}) {
  const m = layout.metrics
  const G = m.gap
  const staffLines = [0, 1, 2, 3, 4].map((i) => sys.staff.topY + i * G)
  const midStaffY = sys.staff.topY + 2 * G
  const staffLeadLeft = Math.max(6, sys.staff.left - STAGE_GAP * 0.9)

  return (
    <g className="fp-system" data-system={sys.index}>
      {/* Melodic 5-line staff with real sheet-music lead-in before Treble Clef (|══ 𝄞) */}
      {!layout.melodyHidden && (
        <>
          {staffLines.map((y) => (
            <line
              key={y}
              x1={staffLeadLeft}
              y1={y}
              x2={sys.staff.right}
              y2={y}
              className="fp-staff-line"
            />
          ))}
          <line
            x1={staffLeadLeft}
            y1={sys.staff.topY}
            x2={staffLeadLeft}
            y2={sys.staff.bottomY}
            className="fp-barline fp-barline-open"
          />
          <StageClef x={sys.header.clefX} bottomY={sys.staff.bottomY} />
          {sys.keyGlyphs.map((kg) => (
            <StageAccidental
              key={`${kg.kind}-${kg.step}-${kg.x}`}
              kind={kg.kind}
              x={kg.x}
              y={kg.y}
            />
          ))}
          {sys.timeSig && (
            <StageTimeSig
              x={sys.timeSig.x}
              bottomY={sys.staff.bottomY}
              num={sys.timeSig.num}
              den={sys.timeSig.den}
            />
          )}

          {/* Straight vertical barlines & bar numbers */}
          {sys.bars.map((bar) => {
            const xRight = bar.x + bar.width
            return (
              <g key={bar.index} data-draft-bar={bar.index}>
                <text x={bar.x + 5} y={sys.staff.topY - 8} className="fp-bar-num">
                  {bar.index + 1}
                </text>
                {bar.end === 'final' ? (
                  <>
                    <line
                      x1={xRight - 5}
                      y1={sys.staff.topY}
                      x2={xRight - 5}
                      y2={sys.staff.bottomY}
                      className="fp-barline"
                    />
                    <line
                      x1={xRight - 1}
                      y1={sys.staff.topY}
                      x2={xRight - 1}
                      y2={sys.staff.bottomY}
                      className="fp-barline-final"
                    />
                  </>
                ) : (
                  <line
                    x1={xRight}
                    y1={sys.staff.topY}
                    x2={xRight}
                    y2={sys.staff.bottomY}
                    className="fp-barline"
                  />
                )}
              </g>
            )
          })}

          {/* Ties */}
          {sys.ties.map((t) => (
            <StageTie
              key={`${t.from.bar}:${t.from.index}:${t.to.bar}:${t.to.index}:${t.open ?? ''}`}
              t={t}
            />
          ))}

          {/* Beams */}
          {sys.beams.map((b) => (
            <StageBeam key={`${b.x1}:${b.y1}:${b.x2}:${b.y2}`} b={b} thick={m.beamThickness} />
          ))}

          {/* Notes & Rests */}
          {sys.notes.map((n) => {
            const isSel =
              selection?.kind === 'note' && selection.bar === n.bar && selection.index === n.index
            const fill = n.p !== null ? (noteColor(n.p) ?? '#1e293b') : '#1e293b'
            const ink = n.p !== null ? noteInk(n.p) : '#1e293b'
            return (
              <g
                key={`${n.bar}:${n.index}`}
                className="fp-draft-note"
                data-draft-note={`${n.bar}:${n.index}`}
                data-selected={isSel ? 'true' : undefined}
              >
                {n.rest && n.restBase !== null ? (
                  <>
                    <StageRest base={n.restBase} x={n.x} midY={midStaffY} />
                    {n.dots > 0 && (
                      <circle
                        cx={n.x + G * 0.62}
                        cy={midStaffY - G * 0.25}
                        r={2.2}
                        className="fp-ink-fill"
                      />
                    )}
                  </>
                ) : (
                  <>
                    {/* Ledger lines */}
                    {n.ledgers.map((ly) => (
                      <line
                        key={ly}
                        x1={n.x - m.headRx * 1.45}
                        y1={ly}
                        x2={n.x + m.headRx * 1.45}
                        y2={ly}
                        className="fp-ledger-line"
                      />
                    ))}

                    {/* Accidental (sharp, flat, or ACC_NATURAL) */}
                    {n.accidental && n.accidentalX !== undefined && (
                      <StageAccidental kind={n.accidental} x={n.accidentalX} y={n.y} />
                    )}

                    {/* Stem */}
                    {n.stemEndY !== null && (
                      <line
                        x1={n.stemX}
                        y1={n.y}
                        x2={n.stemX}
                        y2={n.stemEndY}
                        className="fp-note-stem"
                      />
                    )}

                    {/* Flags (when unbeamed) */}
                    {!n.beamed && n.flags > 0 && <StageFlags it={n} count={n.flags} />}

                    {/* Selection / active halo */}
                    <ellipse
                      className="fp-note-halo"
                      cx={n.x}
                      cy={n.y}
                      rx={m.headRx * 1.38}
                      ry={m.headRy * 1.45}
                      transform={`rotate(-20 ${n.x} ${n.y})`}
                    />

                    {/* Notehead */}
                    <ellipse
                      className="fp-note-head"
                      cx={n.x}
                      cy={n.y}
                      rx={m.headRx}
                      ry={m.headRy}
                      transform={`rotate(-20 ${n.x} ${n.y})`}
                      fill={n.head === 'filled' ? fill : '#fffdf7'}
                      stroke={fill}
                      strokeWidth={n.head === 'filled' ? 1.4 : 2.6}
                    />

                    {/* Augmentation dot */}
                    {n.dots > 0 && (
                      <circle
                        cx={n.x + m.headRx + 4.8}
                        cy={n.y - (n.step !== null && n.step % 2 === 0 ? 3.5 : 0)}
                        r={2.3}
                        className="fp-ink-fill"
                      />
                    )}

                    {/* Pitch-colored rounded Vietnamese solfège pill */}
                    {n.p !== null &&
                      (() => {
                        const label = formatSolfegeLabel(n.p, n.accidental, labelMode)
                        const pillW = Math.max(24, label.length * 7.6 + 9)
                        const pillH = 16
                        return (
                          <g
                            className="fp-solfege-pill"
                            transform={`translate(${n.x} ${sys.staff.solfegeY - 4})`}
                          >
                            <rect
                              className="fp-solfege-pill-bg"
                              x={-pillW / 2}
                              y={-pillH / 2}
                              width={pillW}
                              height={pillH}
                              rx={pillH / 2}
                              fill={fill}
                            />
                            <text
                              x={0}
                              y={4}
                              textAnchor="middle"
                              className="fp-note-solfege"
                              fill={ink}
                            >
                              {label}
                            </text>
                          </g>
                        )
                      })()}
                  </>
                )}
              </g>
            )
          })}
        </>
      )}

      {/* Rhythm Staff rows (shown prominently when activeSurface === 'percussion') */}
      {isPerc &&
        sys.rhythmRows.map((row) => {
          const scoreRow = score.rhythm.find((r) => r.id === row.rowId)
          const distinctPercs = new Set<PercId>()
          if (scoreRow) {
            for (const bar of scoreRow.bars) {
              for (const item of bar) {
                if (!item.rest) {
                  distinctPercs.add(resolvePercHitId(item.syllable, scoreRow.instrument))
                }
              }
            }
          }
          const isMixedPercRow = distinctPercs.size > 1
          const badgePerc: PercId =
            distinctPercs.size === 1 ? ([...distinctPercs][0] ?? row.instrument) : row.instrument
          const badgeMeta = percIdToMeta(badgePerc)
          const badgeLabel = isMixedPercRow ? 'Bộ gõ' : badgeMeta.label
          const badgeW = Math.max(76, m.clefW - 6)
          const bandRightPad = 14
          const bandTop = row.top + 6
          const bandHeight = row.height - 2
          const lineStartX = sys.timeSig
            ? Math.max(sys.staff.left + badgeW + 4, sys.header.startX - m.sigW - 6)
            : sys.header.startX - 8
          return (
            <g key={row.rowId} className="fp-rhythm-row" data-draft-rrow={row.rowId}>
              <rect
                x={sys.staff.left}
                y={bandTop}
                width={sys.staff.right - sys.staff.left + bandRightPad}
                height={bandHeight}
                rx="12"
                className="fp-rrow-band"
              />
              {/* Single percussion rhythm line */}
              <line
                x1={lineStartX}
                y1={row.headY}
                x2={sys.staff.right}
                y2={row.headY}
                className="fp-rrow-line"
              />
              {/* Left percussion instrument badge (stacked vertically — zero label clipping) */}
              <foreignObject
                x={sys.staff.left + 4}
                y={bandTop + 6}
                width={badgeW}
                height={bandHeight - 12}
              >
                <div className="fp-rrow-chip">
                  <span className="fp-rrow-chip-art" aria-hidden="true">
                    <InstrumentArt id={isMixedPercRow ? 'trong' : badgePerc} size={27} />
                  </span>
                  <span className="fp-rrow-chip-label">{badgeLabel}</span>
                </div>
              </foreignObject>
              {/* Crisp Time Signature on System 0 (SGK p.28 style) */}
              {sys.timeSig && (
                <StagePercTimeSig
                  x={sys.timeSig.x}
                  centerY={row.headY}
                  num={sys.timeSig.num}
                  den={sys.timeSig.den}
                />
              )}
              {/* Barlines & bar numbers across rhythm row */}
              {sys.bars.map((bar) => {
                const xRight = bar.x + bar.width
                return (
                  <g key={bar.index} data-draft-bar={bar.index}>
                    <text x={bar.x + 8} y={bandTop + 15} className="fp-bar-num">
                      {bar.index + 1}
                    </text>
                    {bar.end === 'final' ? (
                      <>
                        <line
                          x1={xRight - 6}
                          y1={bandTop + 10}
                          x2={xRight - 6}
                          y2={bandTop + bandHeight - 10}
                          className="fp-barline"
                        />
                        <line
                          x1={xRight - 1.5}
                          y1={bandTop + 10}
                          x2={xRight - 1.5}
                          y2={bandTop + bandHeight - 10}
                          className="fp-barline-final"
                        />
                      </>
                    ) : (
                      <line
                        x1={xRight}
                        y1={bandTop + 10}
                        x2={xRight}
                        y2={bandTop + bandHeight - 10}
                        className="fp-barline"
                      />
                    )}
                  </g>
                )
              })}
            </g>
          )
        })}

      {/* Rhythm beams & hits when percussion is active */}
      {isPerc && (
        <>
          {sys.hitBeams.map((b) => (
            <StageBeam
              key={`${b.x1}:${b.y1}:${b.x2}:${b.y2}`}
              b={b}
              thick={m.beamThickness * 0.9}
            />
          ))}
          {sys.hits.map((h) => {
            const row = sys.rhythmRows.find((r) => r.rowId === h.rowId)
            const hitPerc = resolvePercHitId(h.syllable, row?.instrument ?? 'trong')
            const meta = percIdToMeta(hitPerc)
            const color = meta.accentColor
            const open = h.head === 'open' || h.head === 'whole'
            const isSel =
              selection?.kind === 'hit' &&
              selection.row === h.rowId &&
              selection.bar === h.bar &&
              selection.index === h.index
            const iconBox = 28
            return (
              <g
                key={`${h.rowId}:${h.bar}:${h.index}`}
                className="fp-draft-hit"
                data-draft-hit={`${h.rowId}:${h.bar}:${h.index}`}
                data-hit-perc={h.rest ? undefined : hitPerc}
                data-selected={isSel ? 'true' : undefined}
              >
                {!h.rest && <title>{`${meta.label} (${meta.soundWord})`}</title>}
                {h.rest && h.restBase !== null ? (
                  <>
                    <StageRest base={h.restBase} x={h.x} midY={h.y} />
                    {h.dots > 0 && (
                      <circle cx={h.x + 11} cy={h.y - 4} r={2.1} className="fp-ink-fill" />
                    )}
                  </>
                ) : (
                  <>
                    {h.stemEndY !== null && (
                      <line
                        x1={h.stemX}
                        y1={h.y - 1.5}
                        x2={h.stemX}
                        y2={h.stemEndY}
                        className="fp-note-stem"
                      />
                    )}
                    {!h.beamed && h.flags > 0 && <StageFlags it={h} count={h.flags} />}
                    <ellipse
                      className="fp-note-halo"
                      cx={h.x}
                      cy={h.y}
                      rx={m.headRx * 1.24}
                      ry={m.headRy * 1.22}
                      transform={`rotate(-22 ${h.x} ${h.y})`}
                    />
                    {/* Crisp SGK-authentic rhythm notehead (filled for đen/đơn/kép, hollow for trắng/tròn) */}
                    <ellipse
                      className="fp-hit-head"
                      cx={h.x}
                      cy={h.y}
                      rx={m.headRx * 0.9}
                      ry={m.headRy * 0.9}
                      transform={`rotate(-22 ${h.x} ${h.y})`}
                      fill={open ? '#fffdf7' : color}
                      stroke={color}
                      strokeWidth={open ? 2.6 : 1.4}
                    />
                    {h.dots > 0 && (
                      <circle
                        cx={h.x + m.headRx + 4.8}
                        cy={h.y - 3.5}
                        r={2.2}
                        className="fp-ink-fill"
                      />
                    )}
                    {/* Crisp proportional 24–25px percussion instrument medallion cleanly beneath each beat (SGK p.28) */}
                    <foreignObject
                      x={h.x - iconBox / 2}
                      y={h.y + 12.5}
                      width={iconBox}
                      height={iconBox}
                      className="fp-hit-icon-fo"
                    >
                      <div
                        className="fp-hit-icon-badge"
                        data-hit-icon={hitPerc}
                        style={{ borderColor: color }}
                      >
                        <InstrumentArt id={hitPerc} size={23} />
                      </div>
                    </foreignObject>
                  </>
                )}
              </g>
            )
          })}
        </>
      )}
    </g>
  )
}
