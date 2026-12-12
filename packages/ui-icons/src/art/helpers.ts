const f = (n: number) => String(Math.round(n * 10) / 10)

/** Five-point star with a slightly uneven hand (deterministic wobble), as a closed path. */
export function star(
  cx: number,
  cy: number,
  outer: number,
  inner = outer * 0.46,
  seed = 0,
): string {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const r = (i % 2 === 0 ? outer : inner) * (1 + 0.035 * Math.sin(i * 2.1 + seed))
    const a = -Math.PI / 2 + (i * Math.PI) / 5 + 0.02 * Math.cos(i * 1.7 + seed)
    pts.push(`${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`)
  }
  return `M${pts.join('L')}z`
}

/** Eight-tooth gear outline with a slightly irregular hand. */
export function gear(cx: number, cy: number, rIn: number, rOut: number): string {
  const pts: string[] = []
  const at = (deg: number, r: number, i: number) => {
    const rr = r * (1 + 0.018 * Math.sin(i * 2.3))
    const a = (deg * Math.PI) / 180
    return `${f(cx + rr * Math.cos(a))} ${f(cy + rr * Math.sin(a))}`
  }
  for (let i = 0; i < 8; i++) {
    const c = i * 45 - 90
    pts.push(at(c - 17, rIn, i), at(c - 9, rOut, i), at(c + 9, rOut, i + 1), at(c + 17, rIn, i + 1))
  }
  return `M${pts.join('L')}z`
}

/** Round-ish blob (ellipse with a tiny wobble) from four cubic curves, absolute coordinates. */
export function blob(cx: number, cy: number, rx: number, ry = rx): string {
  const k = 0.5523
  const p = (x: number, y: number) => `${f(x)} ${f(y)}`
  return (
    `M${p(cx - 0.05, cy - ry)}` +
    `C${p(cx + rx * k, cy - ry)} ${p(cx + rx, cy - ry * k + 0.08)} ${p(cx + rx, cy)}` +
    `C${p(cx + rx, cy + ry * k)} ${p(cx + rx * k, cy + ry - 0.06)} ${p(cx + 0.04, cy + ry)}` +
    `C${p(cx - rx * k, cy + ry)} ${p(cx - rx, cy + ry * k - 0.08)} ${p(cx - rx, cy)}` +
    `C${p(cx - rx, cy - ry * k)} ${p(cx - rx * k, cy - ry + 0.06)} ${p(cx - 0.05, cy - ry)}z`
  )
}
