import { NOTE_COLORS } from '@vonhac/core'

/** One wavy staff: five parallel sine-like lines, built once as a path string. */
function wavePath(y: number, amp: number, len: number, periods: number): string {
  let d = `M0 ${y}`
  const seg = len / periods
  for (let i = 0; i < periods; i++) {
    const x = i * seg
    d += ` C ${x + seg * 0.25} ${y - amp}, ${x + seg * 0.25} ${y - amp}, ${x + seg * 0.5} ${y} S ${x + seg * 0.75} ${y + amp}, ${x + seg} ${y}`
  }
  return d
}

const LINES = [0, 1, 2, 3, 4]
const DRIFT = Array.from({ length: 14 }, (_, i) => ({
  glyph: ['♪', '♫', '♩', '♬'][i % 4] as string,
  color: NOTE_COLORS[i % 7] as string,
  left: `${(i * 37 + 6) % 96}%`,
  size: 22 + ((i * 13) % 22),
  dur: 22 + ((i * 7) % 16),
  delay: -((i * 5) % 30),
}))

/** Soft sky, waving rainbow staff lines and slowly drifting notes. Pure CSS transforms (cheap). */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <div className="sun" />
      <svg
        className="wave wave-a"
        viewBox="0 0 2400 240"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {LINES.map((i) => (
          <path key={i} d={wavePath(70 + i * 16, 26, 2400, 8)} stroke={NOTE_COLORS[i] as string} />
        ))}
      </svg>
      <svg
        className="wave wave-b"
        viewBox="0 0 2400 240"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {LINES.map((i) => (
          <path
            key={i}
            d={wavePath(70 + i * 16, 22, 2400, 6)}
            stroke={NOTE_COLORS[(i + 2) % 7] as string}
          />
        ))}
      </svg>
      {DRIFT.map((n, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: static decoration
          key={i}
          className="drift"
          style={{
            left: n.left,
            fontSize: n.size,
            color: n.color,
            animationDuration: `${n.dur}s`,
            animationDelay: `${n.delay}s`,
          }}
        >
          {n.glyph}
        </span>
      ))}
    </div>
  )
}
