import { NOTE_COLORS } from '@vonhac/core'

/** Original SVG flowers and leaves ("hoa lá cành"), built from circles and bezier paths only. */

interface FlowerProps {
  x: number
  y: number
  r?: number
  petal?: string
  centre?: string
  rot?: number
}

export function Blossom({
  x,
  y,
  r = 9,
  petal = '#f29aa8',
  centre = '#ffd54f',
  rot = 0,
}: FlowerProps) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rot})`}>
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse
          key={a}
          cx={0}
          cy={-r * 0.62}
          rx={r * 0.46}
          ry={r * 0.62}
          fill={petal}
          transform={`rotate(${a})`}
          opacity={0.95}
        />
      ))}
      <circle r={r * 0.34} fill={centre} />
    </g>
  )
}

export function Leaf({
  x,
  y,
  len = 22,
  rot = 0,
  fill = '#7cc576',
}: {
  x: number
  y: number
  len?: number
  rot?: number
  fill?: string
}) {
  const w = len * 0.42
  return (
    <path
      d={`M0 0 C ${w} ${-len * 0.3}, ${w} ${-len * 0.8}, 0 ${-len} C ${-w} ${-len * 0.8}, ${-w} ${-len * 0.3}, 0 0 Z`}
      fill={fill}
      transform={`translate(${x} ${y}) rotate(${rot})`}
      opacity={0.92}
    />
  )
}

const PETALS = ['#f29aa8', '#ffcf6b', '#9ad3f5', '#c8a2e8', '#ff9f7a']

/** A curving vine with leaves and a few blossoms. Drawn in a 200 x 200 box, pointing along +x. */
export function VineArt({ seed = 0 }: { seed?: number }) {
  const leaves = [
    [30, 112, 26, -55],
    [58, 96, 22, 40],
    [84, 92, 26, -50],
    [112, 80, 22, 45],
    [142, 70, 26, -45],
    [170, 56, 20, 35],
  ] as const
  const flowers = [
    [44, 100, 8],
    [98, 86, 10],
    [156, 64, 9],
    [186, 46, 7],
  ] as const
  return (
    <svg viewBox="0 0 200 140" aria-hidden="true" focusable="false">
      <path
        d="M2 128 C 40 120, 70 100, 100 92 S 160 70, 196 40"
        fill="none"
        stroke="#6bb36a"
        strokeWidth={3.2}
        strokeLinecap="round"
      />
      {leaves.map(([x, y, l, r], i) => (
        <Leaf key={`l${x}`} x={x} y={y} len={l} rot={r} fill={i % 2 ? '#8fd18a' : '#6fbf6a'} />
      ))}
      {flowers.map(([x, y, r], i) => (
        <Blossom
          key={`f${x}`}
          x={x}
          y={y}
          r={r}
          petal={PETALS[(i + seed) % PETALS.length]}
          rot={i * 20}
        />
      ))}
    </svg>
  )
}

/** Soft vines hugging the corners of the notebook. Decoration only: never takes pointer events. */
export function CornerVines() {
  return (
    <div className="vines" aria-hidden="true">
      <div className="vine vine-tl">
        <VineArt seed={0} />
      </div>
      <div className="vine vine-br">
        <VineArt seed={2} />
      </div>
      <div className="vine vine-tr">
        <VineArt seed={4} />
      </div>
    </div>
  )
}

/** A butterfly that drifts across the backdrop now and then. */
export function Butterfly({
  color = NOTE_COLORS[5] as string,
  className = '',
}: {
  color?: string
  className?: string
}) {
  return (
    <svg
      className={`butterfly ${className}`}
      viewBox="-20 -14 40 28"
      width="40"
      height="28"
      aria-hidden="true"
    >
      <g className="wing wing-l">
        <ellipse cx={-8} cy={-4} rx={9} ry={7} fill={color} opacity={0.85} />
        <ellipse cx={-6} cy={6} rx={6} ry={5} fill={color} opacity={0.65} />
      </g>
      <g className="wing wing-r">
        <ellipse cx={8} cy={-4} rx={9} ry={7} fill={color} opacity={0.85} />
        <ellipse cx={6} cy={6} rx={6} ry={5} fill={color} opacity={0.65} />
      </g>
      <rect x={-1} y={-8} width={2} height={16} rx={1} fill="#4a3b36" />
    </svg>
  )
}
