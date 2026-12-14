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
  // Authentic SMuFL / Bravura-inspired calligraphic engraving in a 40×48 box:
  // - Whole note: horizontal broad oval with diagonal (+30°) calligraphic inner hollow
  // - Half note: counter-clockwise (-22°) outer oval with steeper (-30°) inner hollow (thick shoulders, crisp ends)
  // - Quarter / 8th / 16th: smooth -22° calligraphic head + crisp tangent stem + tapered S-curve filled flags
  if (base >= 16) {
    return (
      <path
        fill={color}
        fillRule="evenodd"
        d="M20 20.5c6.5 0 11.6 3.4 11.6 7.5s-5.1 7.5-11.6 7.5S8.4 32.1 8.4 28s5.1-7.5 11.6-7.5zm0 2c-2.6 0-4.3 2.3-3.5 5.5.8 3.2 3.1 5.5 5.8 5.5 2.6 0 4.3-2.3 3.5-5.5-.8-3.2-3.1-5.5-5.8-5.5z"
      />
    )
  }

  const head =
    base >= 8 ? (
      <g transform="translate(15.6 35.8) rotate(-22)">
        <path
          fill={color}
          fillRule="evenodd"
          d="M0-5.7c4.4 0 8 2.55 8 5.7s-3.6 5.7-8 5.7-8-2.55-8-5.7 3.6-5.7 8-5.7zm.2 2.4c-3.1.4-5.7 1.85-5.8 3.35-.1 1.45 2.3 2.4 5.4 2.05 3.1-.4 5.7-1.85 5.8-3.35.1-1.45-2.3-2.4-5.4-2.05z"
        />
      </g>
    ) : (
      <ellipse
        cx={15.6}
        cy={35.8}
        rx={7.7}
        ry={5.35}
        transform="rotate(-22 15.6 35.8)"
        fill={color}
      />
    )

  const stem = <path d="M22.3 34.4V5.4" stroke={color} strokeWidth={2.35} strokeLinecap="round" />

  // Calligraphic tapered filled S-curve flags (Bravura style, thick arch tapering to fine tip)
  const flag1 = (
    <path
      fill={color}
      d="M21.25 4.8c.65 4.2 4.7 6.1 8.05 9 3.1 2.75 3.65 6.6 1.55 10.25-.3.58-1.1.28-.9-.36 1.05-3.25.25-5.85-2.55-7.8-2.25-1.55-4.3-2.15-6.15-2.35z"
    />
  )
  const flag2 = (
    <path
      fill={color}
      d="M21.25 12.1c.65 3.95 4.55 5.65 7.75 8.4 2.85 2.45 3.35 5.95 1.4 9.25-.3.56-1.08.28-.88-.34 1-2.95.22-5.3-2.45-7.15-2.15-1.45-4.1-1.95-5.82-2.15z"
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

function RestGlyph({ base, color }: { base: number; color: string }) {
  if (base >= 8) {
    // Classical 2-line staff space cue: whole rest hangs cleanly BELOW upper line, half rest sits cleanly ON lower line
    const isWhole = base >= 16
    return (
      <>
        <path
          d="M5.5 16.5h29"
          stroke={color}
          strokeWidth={isWhole ? 2.1 : 1.4}
          strokeLinecap="round"
          opacity={isWhole ? 0.78 : 0.34}
        />
        <path
          d="M5.5 31.5h29"
          stroke={color}
          strokeWidth={isWhole ? 1.4 : 2.1}
          strokeLinecap="round"
          opacity={isWhole ? 0.34 : 0.78}
        />
        <rect x={11.5} y={isWhole ? 16.5 : 24.1} width={17} height={7.4} rx={1.2} fill={color} />
      </>
    )
  }
  if (base <= 1) {
    // True single-stem calligraphic 16th rest (two curved bulbs sharing one slanted engraved stem)
    return (
      <g fill={color}>
        <circle cx={15.6} cy={13.5} r={3.25} />
        <circle cx={12.8} cy={22.8} r={3.25} />
        <path d="M16.1 16.3c3.3 0 6.2-1.45 8.6-4.2.62-.72 1.72-.12 1.42.82L18.7 40.2c-.32 1.02-1.62 1.22-2.34.72-.6-.42-.72-1.12-.5-1.92l4.15-14.1c-2.05 1.22-4.48 1.82-6.92 1.52-1-.12-1.22-1.42-.22-1.72 3.05-.82 5.6-2.12 7.72-4.25l1.62-5.45c-1.82 1.22-3.95 1.82-6.11 1.3z" />
      </g>
    )
  }
  if (base >= 4) {
    // Genuine Bravura SMuFL quarter rest (y: -373..375, x: 1..270) scaled cleanly inside 40×48
    const s = 0.048
    return <path d={REST_QUARTER} fill={color} transform={`translate(13.5 24) scale(${s})`} />
  }
  // Genuine Bravura SMuFL eighth rest (y: -174..251, x: 0..247) optically centered inside 40×48
  const s = 0.072
  return <path d={REST_EIGHTH} fill={color} transform={`translate(11.1 21.2) scale(${s})`} />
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
