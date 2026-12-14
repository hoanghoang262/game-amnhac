import type { MelodyInstrument } from '@vonhac/contracts'
import type { ScorePageLayout, ScoreSystemLayout } from '@vonhac/core'
import { memo, useMemo } from 'react'
import { type getEditor, type SheetAssembly, useEditor } from '@/entities/score'
import type { DragKind } from '@/features/place-note'
import { type Fit, G } from './fit'
import { Accidental, Beam, Clef, Tie, TimeSig } from './Glyphs'
import { ExtraMelodyLane, MelodyNotesLayer } from './MelodyStaffLayer'
import { RhythmFrame, RhythmRowLayer } from './RhythmRowLayer'
import { LaneDropOverlay } from './ScoreGhostLayer'
import {
  computeTrackBounds,
  type DragDropZone,
  laneGeometry,
  matchesNoteSolfege,
  staffDrawStart,
} from './scoreGeometry'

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
  showHandSigns,
  showPercIcons,
  isEmptyScore,
  assembly,
  dragZone,
  activeDragKind,
  paginated,
}: {
  sys: ScoreSystemLayout
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  hidden: boolean
  activeMelodyId: string
  focusedTrackId: string | null
  showNoteNames: boolean
  showHandSigns: boolean
  showPercIcons: boolean
  isEmptyScore: boolean
  assembly: SheetAssembly
  dragZone: DragDropZone
  activeDragKind: DragKind | null
  paginated: boolean
}) {
  const score = useEditor((s) => s.score)
  const bottomY = sys.staff.bottomY
  const topY = sys.staff.topY
  const lines = [0, 1, 2, 3, 4].map((k) => bottomY - k * G)
  const last = sys.bars[sys.bars.length - 1]
  const staffLeftDraw = staffDrawStart(sys.staff.left, paginated)

  const primaryTrackId = focusedTrackId && focusedTrackId !== 'melody' ? focusedTrackId : 'melody'
  const primaryInst: MelodyInstrument =
    primaryTrackId === 'melody'
      ? score.melody.instrument
      : (score.extraMelodies.find((em) => em.id === primaryTrackId)?.instrument ??
        score.melody.instrument)
  void isEmptyScore

  const multiMelodies = sys.extraMelodies.length > 0
  const isPrimaryActive = multiMelodies && activeMelodyId === primaryTrackId
  const isPrimaryInactive = multiMelodies && activeMelodyId !== primaryTrackId
  const totalLanes = (hidden ? 0 : 1) + sys.extraMelodies.length + sys.rhythmRows.length

  const lastRhythm = sys.rhythmRows[sys.rhythmRows.length - 1]
  const lastExtra = sys.extraMelodies[sys.extraMelodies.length - 1]
  const ensembleTopY = hidden && sys.rhythmRows[0] ? sys.rhythmRows[0].top + G * 0.2 : topY
  const ensembleBottomY = lastRhythm
    ? lastRhythm.top + lastRhythm.height - G * 0.2
    : lastExtra
      ? lastExtra.staff.bottomY
      : bottomY

  // Shared horizontal lane alignment for drop overlays & rhythm bars
  const staffRightEdge = last ? last.x + last.width : sys.staff.right
  const fallbackGeom = laneGeometry(sys.staff.left)
  const laneLeft = !paginated && !hidden ? 0 : fallbackGeom.laneLeft
  const laneRight = staffRightEdge + 12
  const laneW = Math.max(0, laneRight - laneLeft)
  const bracketInner = fallbackGeom.laneLeft - 2
  const bracketOuter = Math.max(fallbackGeom.cardX + 2, fallbackGeom.laneLeft - 8)

  const bounds = computeTrackBounds(sys, m, score.showLyrics, hidden)
  const primBandTop = bounds.primary ? bounds.primary.top : topY - G * 1.65
  const primBandBottom = bounds.primary ? bounds.primary.bottom : bottomY + G * 1.25
  const primBandH = Math.max(4 * G + G * 2.2, primBandBottom - primBandTop)
  const barHiTop = hidden ? sys.y + G * 0.5 : primBandTop

  const melodyBeacon = activeDragKind?.kind === 'melody'
  const percBeacon = activeDragKind?.kind === 'perc'
  const magnetBeacon =
    activeDragKind?.kind === 'modifier'
      ? 'modifier'
      : activeDragKind?.kind === 'accidental'
        ? 'accidental'
        : null
  const primaryDropHot =
    dragZone?.kind === 'melody-lane' &&
    dragZone.trackId === primaryTrackId &&
    (score.extraMelodies.length > 0 || dragZone.sysIndex === sys.index)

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
          y={barHiTop}
          width={b.width - 4}
          height={Math.max(0, bounds.lastRowBottom - barHiTop)}
        />
      ))}

      {/* Curved walnut-gold Ensemble Bracket in paginated Stage/TV mode */}
      {paginated && totalLanes >= 2 && (
        <path
          className="ensemble-bracket"
          d={`M ${bracketInner} ${ensembleTopY - 4} Q ${bracketOuter} ${ensembleTopY - 4} ${bracketOuter} ${ensembleTopY + 6} L ${bracketOuter} ${ensembleBottomY - 6} Q ${bracketOuter} ${ensembleBottomY + 4} ${bracketInner} ${ensembleBottomY + 4}`}
        />
      )}

      {/* Primary melodic staff with real sheet-music lead-in before Treble Clef (|══ 𝄞) */}
      {!hidden && (
        <g
          className="primary-melody-lane"
          data-track-lane={primaryTrackId}
          data-lane-inst={primaryInst}
          data-active={isPrimaryActive ? 'true' : undefined}
          data-inactive={isPrimaryInactive ? 'true' : undefined}
        >
          {lines.map((y) => (
            <line
              key={y}
              className="staff-line"
              x1={staffLeftDraw}
              x2={sys.staff.right}
              y1={y}
              y2={y}
            />
          ))}
          <line
            className="barline staff-open-barline"
            x1={staffLeftDraw}
            x2={staffLeftDraw}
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

          {/* Highlight right edge when dragging Ô nhịp | onto this system */}
          {dragZone?.kind === 'barline-edge' && dragZone.sysIndex === sys.index && last && (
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
        showHandSigns={showHandSigns}
        magnetBeacon={magnetBeacon}
      />

      {/* Primary lane drop beacon & hover pill when dragging melodic instrument */}
      {!hidden && (melodyBeacon || primaryDropHot) && (
        <LaneDropOverlay
          x={laneLeft}
          y={primBandTop}
          w={laneW}
          h={primBandH}
          hot={primaryDropHot}
          label={primaryDropHot ? dragZone.label : undefined}
        />
      )}

      {/* Clean Textbook Karaoke Lyrics (ZERO box clutter; DOM data-on highlight during playback) */}
      {visibleLyrics.map((l) => (
        <text
          key={`${l.verse}:${l.bar}:${l.index}`}
          className="lyric"
          data-lyric={`${l.bar}:${l.index}`}
          data-verse={l.verse}
          x={l.x}
          y={l.y + m.lyricFontPx * 0.36}
          fontSize={m.lyricFontPx}
        >
          {l.text}
        </text>
      ))}

      {/* Extra simultaneous melodic lanes */}
      {!hidden &&
        sys.extraMelodies.map((em) => {
          const dropHot = dragZone?.kind === 'melody-lane' && dragZone.trackId === em.id
          return (
            <ExtraMelodyLane
              key={em.id}
              em={em}
              sys={sys}
              metrics={m}
              selection={selection}
              dragging={dragging}
              isActive={activeMelodyId === em.id}
              showNoteNames={showNoteNames}
              showHandSigns={showHandSigns}
              magnetBeacon={magnetBeacon}
              assembly={assembly}
              laneLeft={laneLeft}
              laneW={laneW}
              dropHot={dropHot}
              dropBeacon={melodyBeacon}
              dropLabel={dropHot ? dragZone.label : undefined}
              paginated={paginated}
            />
          )
        })}

      {/* Clean 1-Line Textbook Percussion Notation + Shaded InstrumentArt Beat Icons */}
      <RhythmRowLayer
        sys={sys}
        score={score}
        metrics={m}
        bounds={bounds}
        hidden={hidden}
        staffLeftDraw={staffLeftDraw}
        staffRightEdge={staffRightEdge}
        laneLeft={laneLeft}
        laneW={laneW}
        showPercIcons={showPercIcons}
        percBeacon={percBeacon}
        dragZone={dragZone}
      />
    </g>
  )
}

export const PageView = memo(function PageView({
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
  showHandSigns,
  showPercIcons,
  isEmptyScore,
  assembly,
  dragZone,
  activeDragKind,
  paginated = false,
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
  showHandSigns: boolean
  showPercIcons: boolean
  isEmptyScore: boolean
  assembly: SheetAssembly
  dragZone: DragDropZone
  activeDragKind: DragKind | null
  paginated?: boolean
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
            showHandSigns={showHandSigns}
            showPercIcons={showPercIcons}
            isEmptyScore={isEmptyScore}
            assembly={assembly}
            dragZone={dragZone}
            activeDragKind={activeDragKind}
            paginated={paginated}
          />
        ))}
      </svg>
    </div>
  )
})
