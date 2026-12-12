import {
  G_CLEF,
  GAP,
  HEAD_RX,
  HEAD_RY,
  ledgerSteps,
  REST_EIGHTH,
  REST_HALF,
  REST_QUARTER,
  STEM_LEN,
  TIME_2,
  TIME_3,
  TIME_4,
} from '@vonhac/core'

export const INK = '#1f2421'
export const PAPER = '#fffdf8'
/** Bravura outlines are 1000 units per em and one em is four staff spaces. */
export const FONT_SCALE = (GAP * 4) / 1000

interface HeadProps {
  cx: number
  cy: number
  ticks: number
  /** Fill colour for the notehead (null = plain ink). */
  color?: string | null
  ink?: string
}

/** Notehead only: filled for quarters/eighths, hollow for half notes. */
export function Head({ cx, cy, ticks, color, ink = INK }: HeadProps) {
  const hollow = ticks >= 4
  const fill = hollow
    ? color
      ? `color-mix(in srgb, ${color} 28%, ${PAPER})`
      : PAPER
    : (color ?? ink)
  return (
    <ellipse
      cx={cx}
      cy={cy}
      rx={HEAD_RX}
      ry={HEAD_RY}
      transform={`rotate(-20 ${cx} ${cy})`}
      fill={fill}
      stroke={ink}
      strokeWidth={hollow ? 3 : color ? 2 : 1.2}
    />
  )
}

/** x of the stem for a head at cx. */
export function stemX(cx: number, up: boolean): number {
  return up ? cx + HEAD_RX - 1.4 : cx - HEAD_RX + 1.4
}

/** Ledger lines needed by a note at `step`, drawn behind the head. */
export function Ledgers({
  cx,
  step,
  bottomY,
  ink = INK,
}: {
  cx: number
  step: number
  bottomY: number
  ink?: string
}) {
  return (
    <>
      {ledgerSteps(step).map((s) => (
        <line
          key={s}
          x1={cx - HEAD_RX - 7}
          x2={cx + HEAD_RX + 7}
          y1={bottomY - (s * GAP) / 2}
          y2={bottomY - (s * GAP) / 2}
          stroke={ink}
          strokeWidth={1.8}
        />
      ))}
    </>
  )
}

interface NoteProps extends HeadProps {
  up: boolean
  /** Draw the stem (all but whole notes). */
  stem?: boolean
  /** Draw a flag on an eighth note (off when beamed). */
  flag?: boolean
}

/** A note: head + stem + (optional) flag. Used on the staff and in the palette. */
export function NoteDrawing({
  cx,
  cy,
  ticks,
  color,
  ink = INK,
  up,
  stem = true,
  flag = true,
}: NoteProps) {
  const sx = stemX(cx, up)
  const tip = up ? cy - STEM_LEN : cy + STEM_LEN
  const line = color ?? ink
  return (
    <g>
      {stem && (
        <line
          x1={sx}
          x2={sx}
          y1={cy}
          y2={tip}
          stroke={line}
          strokeWidth={2.4}
          strokeLinecap="round"
        />
      )}
      {stem && flag && ticks === 1 && <Flag x={sx} tipY={tip} up={up} ink={line} />}
      <Head cx={cx} cy={cy} ticks={ticks} color={color} ink={ink} />
    </g>
  )
}

/** Single-eighth flag hanging off the stem tip. */
export function Flag({
  x,
  tipY,
  up,
  ink = INK,
}: {
  x: number
  tipY: number
  up: boolean
  ink?: string
}) {
  const d = `M ${x - 1} ${tipY} C ${x + 3} ${tipY + 15} ${x + 20} ${tipY + 22} ${x + 14} ${tipY + 46} C ${x + 17} ${tipY + 28} ${x + 6} ${tipY + 24} ${x - 1} ${tipY + 24} Z`
  return (
    <path d={d} fill={ink} transform={up ? undefined : `translate(0 ${2 * tipY}) scale(1 -1)`} />
  )
}

/** Beam joining a pair of stems (flat, at the outer stem tip). */
export function BeamShape({
  xa,
  xb,
  tipY,
  up,
  ink = INK,
  colorA,
  colorB,
}: {
  xa: number
  xb: number
  tipY: number
  up: boolean
  ink?: string
  /** Colours of the first and second note: one colour, or a gradient when they differ. */
  colorA?: string | null
  colorB?: string | null
}) {
  const t = 8
  const y = up ? tipY : tipY - t
  const gid = `beam-${Math.round(xa)}-${Math.round(tipY)}`
  const two = colorA && colorB && colorA !== colorB
  return (
    <>
      {two && (
        <defs>
          <linearGradient id={gid} gradientUnits="userSpaceOnUse" x1={xa} x2={xb} y1="0" y2="0">
            <stop offset="0" stopColor={colorA} />
            <stop offset="1" stopColor={colorB} />
          </linearGradient>
        </defs>
      )}
      <rect
        x={Math.min(xa, xb) - 1.2}
        y={y}
        width={Math.abs(xb - xa) + 2.4}
        height={t}
        fill={two ? `url(#${gid})` : (colorA ?? ink)}
        rx={1}
      />
    </>
  )
}

/** Rest glyph centred on the middle line at (cx, middleY). */
export function RestShape({
  cx,
  middleY,
  ticks,
  ink = INK,
}: {
  cx: number
  middleY: number
  ticks: number
  ink?: string
}) {
  const d = ticks === 1 ? REST_EIGHTH : ticks >= 4 ? REST_HALF : REST_QUARTER
  // glyph origin is the middle line; centre horizontally (quarter rest is ~270 units wide)
  const w = ticks === 1 ? 247 : ticks >= 4 ? 282 : 270
  return (
    <path
      d={d}
      fill={ink}
      transform={`translate(${cx - (w * FONT_SCALE) / 2} ${middleY}) scale(${FONT_SCALE})`}
    />
  )
}

export function Clef({ x, gLineY, ink = INK }: { x: number; gLineY: number; ink?: string }) {
  return <path d={G_CLEF} fill={ink} transform={`translate(${x} ${gLineY}) scale(${FONT_SCALE})`} />
}

const DIGITS: Record<string, string> = { '2': TIME_2, '3': TIME_3, '4': TIME_4 }

/** Time signature digits stacked on the staff (numerator in the upper half). */
export function TimeSigShape({
  x,
  bottomY,
  sig,
  ink = INK,
}: {
  x: number
  bottomY: number
  sig: string
  ink?: string
}) {
  const [top, bottom] = sig.split('/') as [string, string]
  const place = (digit: string, step: number) => (
    <path
      key={step}
      d={DIGITS[digit]}
      fill={ink}
      transform={`translate(${x} ${bottomY - (step * GAP) / 2}) scale(${FONT_SCALE})`}
    />
  )
  return (
    <>
      {place(top, 6)}
      {place(bottom, 2)}
    </>
  )
}
