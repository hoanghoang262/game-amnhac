/** Deterministic fake QR picture for the prototype (not scannable). */
export function QrPlaceholder({ seed, size = 120 }: { seed: string; size?: number }) {
  const n = 21
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const cells: string[] = []
  const finder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9)
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (finder(x, y)) continue
      h = Math.imul(h ^ (x * 31 + y), 16777619)
      if ((h >>> 7) & 1) cells.push(`M${x} ${y}h1v1h-1z`)
    }
  }
  const eye = (x: number, y: number) =>
    `M${x} ${y}h7v7h-7z M${x + 1} ${y + 1}v5h5v-5z M${x + 2} ${y + 2}h3v3h-3z`
  return (
    <svg
      width={size}
      height={size}
      viewBox={`-1 -1 ${n + 2} ${n + 2}`}
      role="img"
      aria-label="Mã QR mẫu"
      shapeRendering="crispEdges"
    >
      <rect x="-1" y="-1" width={n + 2} height={n + 2} fill="#fff" />
      <path d={cells.join('')} fill="#2b2118" />
      <path
        d={`${eye(0, 0)} ${eye(n - 7, 0)} ${eye(0, n - 7)}`}
        fill="#2b2118"
        fillRule="evenodd"
      />
    </svg>
  )
}
