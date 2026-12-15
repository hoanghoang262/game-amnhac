import type { Score } from '@vonhac/contracts'
import { barTickX, type ScoreBarLayout, type ScoreSystemLayout, startTicks } from '@vonhac/core'
import { percMeta } from '@/shared/lib/bandMeta'
import { type Fit, G } from './fit'
import { Beam, Flags, Rest, TimeSig } from './Glyphs'
import { LaneDropOverlay } from './ScoreGhostLayer'
import { PercBeatIcon } from './ScoreIllustrations'
import type { DragDropZone, TrackRowBounds } from './scoreGeometry'

/** Faint dots on the beats of a rhythm row that nothing covers yet (where a tap will land). */
export function BeatSlots({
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

/** Rhythm-only view: short barlines through the rows, and the time signature beside them. */
export function RhythmFrame({ sys }: { sys: ScoreSystemLayout }) {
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

/**
 * Clean 1-Line Textbook Percussion Notation + Shaded `<InstrumentArt />` Beat Icons (SGK p.22/28).
 * Positions the percussion icon cleanly `>= 8px` BELOW the rhythm notehead bottom so drumsticks
 * and rims NEVER pierce the notehead, while keeping any syllables strictly inside `.rrow-band`.
 */
export function RhythmRowLayer({
  sys,
  score,
  metrics: m,
  bounds,
  hidden,
  staffLeftDraw,
  staffRightEdge,
  laneLeft,
  laneW,
  showPercIcons,
  percBeacon,
  dragZone,
}: {
  sys: ScoreSystemLayout
  score: Score
  metrics: Fit['layout']['metrics']
  bounds: TrackRowBounds
  hidden: boolean
  staffLeftDraw: number
  staffRightEdge: number
  laneLeft: number
  laneW: number
  showPercIcons: boolean
  percBeacon: boolean
  dragZone: DragDropZone
}) {
  return (
    <>
      {sys.rhythmRows.map((rl) => {
        const row = score.rhythm.find((r) => r.id === rl.rowId)
        if (!row) return null
        const accent = percMeta(row.instrument).accent
        const head = rl.headY
        const hits = sys.hits.filter((h) => h.rowId === rl.rowId)
        const hasSyllables = hits.some((h) => Boolean(h.syllable))
        const isTallScrollRow = rl.height >= G * 7.5

        // Tilted notehead bottom sits ~10.8v below `head`; keep crisp breathing clearance and bold 40v classroom-readable drums.
        const iconSize = isTallScrollRow ? (hasSyllables ? 33 : 40) : 28
        const iconTopY = isTallScrollRow
          ? head + (hasSyllables ? 15 : 16.5)
          : head + (hasSyllables ? 11.5 : 13.5)
        const renderBeatIcon = showPercIcons && (isTallScrollRow || !hasSyllables)
        const sylY = isTallScrollRow ? head + 59 : rl.top + rl.height * 0.91

        const restMidY = head - m.rhythmStemLen * 0.42
        const lineLeft = hidden ? sys.header.startX - G * 0.4 : staffLeftDraw
        const bandX = hidden ? sys.header.startX - G * 0.4 : laneLeft
        const bandW = hidden ? Math.max(0, staffRightEdge - bandX) : laneW
        const rBounds = bounds.rhythms.find((rb) => rb.rowId === rl.rowId)
        const bandTop = rBounds ? rBounds.top : rl.top + G * 0.72
        const bandBottom = rBounds ? rBounds.bottom : rl.top + rl.height
        const bandH = bandBottom - bandTop
        const rBarTop = Math.max(bandTop + G * 0.45, head - m.rhythmStemLen - G * 0.35)
        const rBarBottom = head + G * 0.55
        const percDropHot = dragZone?.kind === 'perc-lane' && dragZone.rowId === rl.rowId

        return (
          <g key={rl.rowId} className="rrow" data-row={rl.rowId}>
            <line
              className="rrow-line"
              x1={lineLeft}
              x2={Math.max(lineLeft, staffRightEdge)}
              y1={head}
              y2={head}
            />
            {!hidden && (
              <line
                className="rrow-barline"
                x1={lineLeft}
                x2={lineLeft}
                y1={rBarTop}
                y2={rBarBottom}
              />
            )}
            {sys.bars.map((b) => (
              <line
                key={`rb${b.index}`}
                className="rrow-barline"
                x1={b.end === 'final' ? b.x + b.width - 2.5 : b.x + b.width}
                x2={b.end === 'final' ? b.x + b.width - 2.5 : b.x + b.width}
                y1={rBarTop}
                y2={rBarBottom}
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
                    <g className="pop" data-rest-glyph="true">
                      <Rest base={h.restBase ?? 4} x={h.x} midY={restMidY} scale={0.74} />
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
                          rx={m.headRx * 1.05}
                          ry={m.headRy * 1.05}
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
                      {renderBeatIcon && (
                        <PercBeatIcon id={row.instrument} x={h.x} topY={iconTopY} size={iconSize} />
                      )}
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

            {(percBeacon || percDropHot) && (
              <LaneDropOverlay
                x={bandX}
                y={bandTop}
                w={bandW}
                h={bandH}
                hot={percDropHot}
                label={percDropHot ? dragZone.label : undefined}
              />
            )}
          </g>
        )
      })}
    </>
  )
}
