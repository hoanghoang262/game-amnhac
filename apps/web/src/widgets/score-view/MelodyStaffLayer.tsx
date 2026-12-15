import {
  type ExtraMelodySystemLayout,
  noteName,
  type ScoreNoteLayout,
  type ScoreSystemLayout,
} from '@vonhac/core'
import type { getEditor, SheetAssembly } from '@/entities/score'
import { type Fit, G } from './fit'
import { Accidental, Beam, Clef, Flags, Rest, Tie, TimeSig } from './Glyphs'
import { LaneDropOverlay } from './ScoreGhostLayer'
import { KodalyHandGlyph } from './ScoreIllustrations'
import { SOLFEGE_BG, SOLFEGE_INK, staffDrawStart, v8PitchColor } from './scoreGeometry'

/** Classical engraved notes with plump -24° rainbow heads, glossy sheen, tall stems & solfège pills! */
export function MelodyNotesLayer({
  notes,
  trackId,
  bottomY,
  solfegeY,
  metrics: m,
  selection,
  dragging,
  showNoteNames,
  showHandSigns,
  magnetBeacon,
}: {
  notes: readonly ScoreNoteLayout[]
  trackId: string
  bottomY: number
  solfegeY: number
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  showNoteNames: boolean
  showHandSigns: boolean
  magnetBeacon?: 'modifier' | 'accidental' | null
}) {
  const midY = bottomY - 2 * G
  // Keep >= 9v crisp air below Middle C (Đô, y = bottomY + G) so the notehead NEVER touches the Đô pill!
  const pillY = Math.max(solfegeY + 4, bottomY + G * 2.52)
  const handY = showNoteNames ? pillY + G * 1.88 : bottomY + G * 2.25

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
        const pillW = Math.max(G * 1.62, label.length * 8.6 + 13)
        const pillH = G * 1.12
        const showMagnet =
          magnetBeacon === 'modifier' || (magnetBeacon === 'accidental' && n.p !== null)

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
            {showMagnet && (
              <circle
                className="sv-note-magnet-beacon"
                cx={n.x}
                cy={n.rest ? midY : n.y}
                r={G * 0.96}
              />
            )}
            {n.ledgers.map((ly) => (
              <line
                key={ly}
                className="ledger"
                x1={n.x - m.headRx * 1.48}
                x2={n.x + m.headRx * 1.48}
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
                {n.accidental && n.accidentalX !== undefined && (
                  <Accidental kind={n.accidental} x={n.accidentalX} y={n.y} />
                )}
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
                        rx={m.headRx * 1.14 + 1.5}
                        ry={m.headRy * 1.14 + 1.5}
                        transform={`rotate(-24 ${n.x} ${n.y})`}
                      />
                      <ellipse
                        className="head"
                        data-open="true"
                        cx={n.x}
                        cy={n.y}
                        rx={m.headRx * 1.1}
                        ry={m.headRy * 1.1}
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
                        rx={m.headRx * 1.08}
                        ry={m.headRy * 1.08}
                        transform={`rotate(-24 ${n.x} ${n.y})`}
                        style={{ fill: color }}
                      />
                      <ellipse
                        className="head-gloss"
                        cx={n.x - m.headRx * 0.24}
                        cy={n.y - m.headRy * 0.28}
                        rx={m.headRx * 0.44}
                        ry={m.headRy * 0.24}
                        transform={`rotate(-24 ${n.x - m.headRx * 0.24} ${n.y - m.headRy * 0.28})`}
                      />
                    </>
                  )}
                </g>

                {/* Pitch-colored rounded solfège pill cleanly below the staff */}
                {showNoteNames && n.p !== null && (
                  <g className="solfege-pill-g" transform={`translate(${n.x} ${pillY})`}>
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

                {/* Official SGK Kodály / Curwen Solfège Hand Sign below pitched notes */}
                {showHandSigns && n.p !== null && <KodalyHandGlyph midi={n.p} x={n.x} y={handY} />}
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
export function ExtraMelodyLane({
  em,
  sys,
  metrics: m,
  selection,
  dragging,
  isActive,
  showNoteNames,
  showHandSigns,
  magnetBeacon,
  assembly,
  laneLeft,
  laneW,
  dropHot,
  dropBeacon,
  dropLabel,
  paginated,
}: {
  em: ExtraMelodySystemLayout
  sys: ScoreSystemLayout
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  isActive: boolean
  showNoteNames: boolean
  showHandSigns: boolean
  magnetBeacon?: 'modifier' | 'accidental' | null
  assembly: SheetAssembly
  laneLeft: number
  laneW: number
  dropHot: boolean
  dropBeacon: boolean
  dropLabel?: string
  paginated: boolean
}) {
  const bottomY = em.staff.bottomY
  const topY = em.staff.topY
  const lines = [0, 1, 2, 3, 4].map((k) => bottomY - k * G)
  const staffLeftDraw = staffDrawStart(em.staff.left, paginated)
  const bandTop = topY - G * 2.0
  const bandBottom = Math.max(bottomY + G * 1.25, em.staff.zoneBottom + G * 0.2)
  const bandH = Math.max(4 * G + G * 2, bandBottom - bandTop)

  return (
    <g
      className="extra-melody-lane"
      data-track-lane={em.id}
      data-lane-inst={em.instrument}
      data-active={isActive ? 'true' : undefined}
      data-inactive={!isActive ? 'true' : undefined}
    >
      {lines.map((y) => (
        <line key={y} className="staff-line" x1={staffLeftDraw} x2={em.staff.right} y1={y} y2={y} />
      ))}
      <line
        className="barline staff-open-barline"
        x1={staffLeftDraw}
        x2={staffLeftDraw}
        y1={topY}
        y2={bottomY}
      />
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
        showHandSigns={showHandSigns}
        magnetBeacon={magnetBeacon}
      />

      {(dropBeacon || dropHot) && (
        <LaneDropOverlay
          x={laneLeft}
          y={bandTop}
          w={laneW}
          h={bandH}
          hot={dropHot}
          label={dropLabel}
        />
      )}
    </g>
  )
}
