import type { AccidentalKind } from '@vonhac/contracts'
import {
  ACC_NATURAL,
  G_CLEF,
  REST_EIGHTH,
  REST_HALF,
  REST_QUARTER,
  type ScoreBeamLayout,
  type ScoreHitLayout,
  type ScoreNoteLayout,
  type ScoreTieLayout,
  TIME_2,
  TIME_3,
  TIME_4,
} from '@vonhac/core'
import { G } from './fit'

/** Music drawing pieces in virtual units (gap = G). Colours come from CSS classes. */

const FS = (G * 4) / 1000

export function Clef({ x, bottomY }: { x: number; bottomY: number }) {
  return (
    <path
      className="ink-fill clef"
      d={G_CLEF}
      transform={`translate(${x + 4} ${bottomY - G}) scale(${FS})`}
    />
  )
}

const DIGITS: Record<number, string> = { 2: TIME_2, 3: TIME_3, 4: TIME_4 }

export function TimeSig({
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
    <g className="time-sig">
      <path
        className="ink-fill"
        d={DIGITS[num]}
        transform={`translate(${x - w / 2} ${bottomY - 3 * G}) scale(${FS})`}
      />
      <path
        className="ink-fill"
        d={DIGITS[den]}
        transform={`translate(${x - w / 2} ${bottomY - G}) scale(${FS})`}
      />
    </g>
  )
}

export function Accidental({ kind, x, y }: { kind: AccidentalKind; x: number; y: number }) {
  if (kind === 'natural') {
    return (
      <path
        className="ink-fill"
        data-acc="natural"
        d={ACC_NATURAL}
        transform={`translate(${x - 85 * FS} ${y}) scale(${FS})`}
      />
    )
  }
  if (kind === 'flat') {
    return (
      <g transform={`translate(${x} ${y})`} data-acc="flat">
        <path
          className="ink-stroke"
          d={`M-4 ${-G * 1.6}V${G * 0.45}`}
          strokeWidth={2}
          fill="none"
        />
        <path
          className="ink-fill"
          d={`M-4 ${G * 0.45}C4 ${G * 0.05} 9 ${-G * 0.3} 6 ${-G * 0.5}C3 ${-G * 0.7} -1 ${-G * 0.5} -4 ${-G * 0.15}V${-G * 0.02}C-1 ${-G * 0.3} 2 ${-G * 0.38} 3 ${-G * 0.25}C4 ${-G * 0.05} 1 ${G * 0.2} -4 ${G * 0.38}Z`}
        />
      </g>
    )
  }
  return (
    <g
      transform={`translate(${x} ${y})`}
      data-acc="sharp"
      className="ink-stroke"
      fill="none"
      strokeLinecap="round"
    >
      <path d={`M-2.5 ${-G * 1.05}V${G * 1.05}M2.5 ${-G * 1.2}V${G * 0.9}`} strokeWidth={1.6} />
      <path d={`M-6 ${-G * 0.2}L6 ${-G * 0.5}M-6 ${G * 0.5}L6 ${G * 0.2}`} strokeWidth={3.2} />
    </g>
  )
}

/** Rest glyph centred on (x, midY): midY is the middle staff line (or the row centre). */
export function Rest({
  base,
  x,
  midY,
  scale = 1,
}: {
  base: number
  x: number
  midY: number
  scale?: number
}) {
  const fs = FS * scale
  if (base >= 16) {
    // whole rest hangs under the 4th line
    return (
      <path
        className="ink-fill"
        d={REST_HALF}
        transform={`translate(${x - 141 * fs} ${midY - G * scale + 144 * fs}) scale(${fs})`}
      />
    )
  }
  if (base >= 8) {
    return (
      <path
        className="ink-fill"
        d={REST_HALF}
        transform={`translate(${x - 141 * fs} ${midY}) scale(${fs})`}
      />
    )
  }
  if (base >= 4) {
    return (
      <path
        className="ink-fill"
        d={REST_QUARTER}
        transform={`translate(${x - 135 * fs} ${midY}) scale(${fs})`}
      />
    )
  }
  const one = (dy: number, dx: number) => (
    <path
      className="ink-fill"
      d={REST_EIGHTH}
      transform={`translate(${x - 124 * fs + dx * scale} ${midY + dy * scale}) scale(${fs})`}
    />
  )
  return base >= 2 ? (
    one(0, 0)
  ) : (
    <>
      {one(-G * 0.5, 2)}
      {one(G * 0.5, -1.5)}
    </>
  )
}

export function Flags({
  it,
  count,
}: {
  it: { stemX: number; stemUp: boolean; stemEndY: number | null }
  count: number
}) {
  if (it.stemEndY === null || count === 0) return null
  const dir = it.stemUp ? 1 : -1
  const out = []
  for (let k = 0; k < count; k++) {
    const y0 = it.stemEndY + dir * k * G * 0.58
    const x0 = it.stemX - 0.9
    // Graceful classical calligraphic filled SVG flag path (Bravura-inspired taper for up & down stems)
    const d = [
      `M ${x0} ${y0}`,
      `C ${x0 + G * 0.08} ${y0 + dir * G * 0.42}, ${x0 + G * 0.86} ${y0 + dir * G * 0.62}, ${x0 + G * 0.72} ${y0 + dir * G * 1.48}`,
      `C ${x0 + G * 0.66} ${y0 + dir * G * 1.72}, ${x0 + G * 0.44} ${y0 + dir * G * 1.92}, ${x0 + G * 0.34} ${y0 + dir * G * 1.84}`,
      `C ${x0 + G * 0.62} ${y0 + dir * G * 1.34}, ${x0 + G * 0.5} ${y0 + dir * G * 0.88}, ${x0} ${y0 + dir * G * 0.48}`,
      'Z',
    ].join(' ')
    out.push(<path key={k} className="ink-fill" d={d} />)
  }
  return <>{out}</>
}

export function Beam<T extends ScoreNoteLayout | ScoreHitLayout>({
  b,
  thick,
}: {
  b: ScoreBeamLayout<T>
  thick: number
}) {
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
            className="ink-fill beam"
            d={`M${xa - 1} ${ya}L${xb + 1} ${yb}L${xb + 1} ${yb + t}L${xa - 1} ${ya + t}Z`}
          />
        )
      })}
    </>
  )
}

export function Tie({ t }: { t: ScoreTieLayout }) {
  const dir = t.above ? -1 : 1
  const x1 = t.x1 + 2
  const x2 = t.x2 - 2
  const mid = (x1 + x2) / 2
  const h = Math.min(G * 0.9, Math.max(G * 0.45, (x2 - x1) * 0.18))
  return (
    <path
      className="ink-fill"
      d={`M${x1} ${t.y}Q${mid} ${t.y + dir * h * 1.3} ${x2} ${t.y}Q${mid} ${t.y + dir * h} ${x1} ${t.y}Z`}
    />
  )
}
