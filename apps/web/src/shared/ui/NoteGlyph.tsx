import { REST_EIGHTH, REST_QUARTER } from '@vonhac/core'

/**
 * A single note or rest value as a small picture (dock chips, the note handle, help). `d` is in
 * sixteenths (1 16th, 2 8th, 4 quarter, 8 half, 16 whole; 3/6/12 dotted). Drawn in a 40x48 box.
 */
export function NoteGlyph({
  d,
  rest = false,
  size = 40,
  color = 'currentColor',
}: {
  d: number
  rest?: boolean
  size?: number
  color?: string
}) {
  const dotted = d === 3 || d === 6 || d === 12
  const base = dotted ? (d * 2) / 3 : d
  const dot = dotted ? (
    <circle cx={rest ? 31 : 29} cy={rest ? 22 : 35} r={2.6} fill={color} />
  ) : null
  return (
    <svg
      viewBox="0 0 40 48"
      width={size}
      height={size * 1.2}
      aria-hidden="true"
      focusable="false"
      className="note-glyph"
    >
      {rest ? <RestGlyph base={base} color={color} /> : <NoteShape base={base} color={color} />}
      {dot}
    </svg>
  )
}

function NoteShape({ base, color }: { base: number; color: string }) {
  const open = base >= 8
  const head = (
    <ellipse
      cx={16}
      cy={36}
      rx={7.4}
      ry={5.4}
      transform="rotate(-22 16 36)"
      fill={open ? 'none' : color}
      stroke={color}
      strokeWidth={open ? 3 : 0}
    />
  )
  if (base >= 16) return head
  const stem = <path d="M22.6 34V7" stroke={color} strokeWidth={2.6} strokeLinecap="round" />
  const flag1 = (
    <path
      d="M22.6 7c1 6 9 8 8.6 16"
      fill="none"
      stroke={color}
      strokeWidth={2.6}
      strokeLinecap="round"
    />
  )
  const flag2 = (
    <path
      d="M22.6 14c1 6 9 7 8.6 14"
      fill="none"
      stroke={color}
      strokeWidth={2.6}
      strokeLinecap="round"
    />
  )
  return (
    <>
      {head}
      {stem}
      {base <= 2 && flag1}
      {base <= 1 && flag2}
    </>
  )
}

const FS = 0.085

function RestGlyph({ base, color }: { base: number; color: string }) {
  if (base >= 8) {
    // half rest sits on a line, whole rest hangs under it
    return (
      <>
        <path d="M8 24h24" stroke={color} strokeWidth={2} strokeLinecap="round" opacity={0.5} />
        <rect x={12} y={base >= 16 ? 24 : 18} width={16} height={6} rx={1} fill={color} />
      </>
    )
  }
  const d = base >= 4 ? REST_QUARTER : REST_EIGHTH
  const w = base >= 4 ? 270 : 247
  if (base <= 1) {
    return (
      <>
        <path
          d={d}
          fill={color}
          transform={`translate(${20 - (w * FS) / 2 + 2} 20) scale(${FS})`}
        />
        <path
          d={d}
          fill={color}
          transform={`translate(${20 - (w * FS) / 2 - 1} 30) scale(${FS})`}
        />
      </>
    )
  }
  return (
    <path
      d={d}
      fill={color}
      transform={`translate(${20 - (w * FS) / 2} ${base >= 4 ? 13 : 24}) scale(${FS})`}
    />
  )
}

const NOTE_NAMES: Record<number, string> = {
  1: 'Móc kép',
  2: 'Móc đơn',
  4: 'Nốt đen',
  8: 'Nốt trắng',
  16: 'Nốt tròn',
}
const REST_NAMES: Record<number, string> = {
  1: 'Lặng kép',
  2: 'Lặng đơn',
  4: 'Lặng đen',
  8: 'Lặng trắng',
  16: 'Lặng tròn',
}

/** Vietnamese name of a value: "Nốt đen", "Móc đơn chấm", "Lặng đen"... */
export function valueName(d: number, rest = false): string {
  const dotted = d === 3 || d === 6 || d === 12
  const base = dotted ? (d * 2) / 3 : d
  const name = (rest ? REST_NAMES : NOTE_NAMES)[base] ?? `${d}`
  return dotted ? `${name} chấm` : name
}
