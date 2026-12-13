import { type DecorStroke, MAX_DECOR_POINTS_PER_STROKE } from '@vonhac/contracts'

/** Clamp a single coordinate into normalized `[0, 1]` bounds with 4-decimal precision. */
export function clampUnit(v: number): number {
  if (!Number.isFinite(v)) return 0
  const clamped = Math.max(0, Math.min(1, v))
  return Math.round(clamped * 10000) / 10000
}

/** Clamp an `[x, y]` coordinate pair into `[0, 1] x [0, 1]`. */
export function clampPoint(pt: readonly [number, number]): [number, number] {
  return [clampUnit(pt[0]), clampUnit(pt[1])]
}

/**
 * Simplify and clamp raw pointer samples into normalized `[0, 1]` coordinates:
 * 1. Every point is clamped into `[0, 1]`.
 * 2. Consecutive points closer than `minDist` are dropped (always preserving first & last).
 * 3. If the result still exceeds `maxPoints` (`MAX_DECOR_POINTS_PER_STROKE`), uniformly
 *    resamples down to `maxPoints` while preserving endpoints.
 */
export function simplifyStrokePoints(
  raw: readonly [number, number][],
  minDist = 0.004,
  maxPoints = MAX_DECOR_POINTS_PER_STROKE,
): [number, number][] {
  const rawFirst = raw[0]
  if (!rawFirst) return []
  const cap = Math.max(1, Math.min(maxPoints, MAX_DECOR_POINTS_PER_STROKE))
  const first = clampPoint(rawFirst)
  if (raw.length === 1) return [first]

  const minSq = Math.max(0, minDist) ** 2
  const filtered: [number, number][] = [first]
  let lastKept = first

  for (let i = 1; i < raw.length - 1; i++) {
    const sample = raw[i]
    if (!sample) continue
    const pt = clampPoint(sample)
    const dx = pt[0] - lastKept[0]
    const dy = pt[1] - lastKept[1]
    if (dx * dx + dy * dy >= minSq) {
      filtered.push(pt)
      lastKept = pt
    }
  }

  const rawEnd = raw[raw.length - 1]
  if (rawEnd) {
    const end = clampPoint(rawEnd)
    const endDx = end[0] - lastKept[0]
    const endDy = end[1] - lastKept[1]
    if (endDx * endDx + endDy * endDy > 0) {
      filtered.push(end)
    }
  }

  if (filtered.length <= cap) return filtered
  const head = filtered[0]
  if (cap === 1) return head ? [head] : []

  const resampled: [number, number][] = []
  const lastIdx = filtered.length - 1
  for (let i = 0; i < cap; i++) {
    const srcIdx = Math.round((i * lastIdx) / (cap - 1))
    const picked = filtered[srcIdx]
    if (picked) resampled.push(picked)
  }
  return resampled
}

/**
 * Convert normalized `[0, 1]` stroke points into a smooth SVG path `d` string in
 * `viewWidth x viewHeight` coordinates (quadratic midpoint smoothing for fluid brushstrokes).
 */
export function strokePointsToPath(
  points: readonly [number, number][],
  viewWidth = 1000,
  viewHeight = 1000,
): string {
  const p0 = points[0]
  if (!p0) return ''
  const fmt = (n: number) => Math.round(n * 10) / 10
  const sx = (p: readonly [number, number]) => fmt(p[0] * viewWidth)
  const sy = (p: readonly [number, number]) => fmt(p[1] * viewHeight)

  if (points.length === 1) {
    const x = sx(p0)
    const y = sy(p0)
    return `M ${x} ${y} L ${x} ${y}`
  }
  if (points.length === 2) {
    const p1 = points[1]
    if (!p1) return ''
    return `M ${sx(p0)} ${sy(p0)} L ${sx(p1)} ${sy(p1)}`
  }

  let d = `M ${sx(p0)} ${sy(p0)}`
  for (let i = 1; i < points.length - 1; i++) {
    const cur = points[i]
    const next = points[i + 1]
    if (!cur || !next) continue
    const mx = fmt(((cur[0] + next[0]) / 2) * viewWidth)
    const my = fmt(((cur[1] + next[1]) / 2) * viewHeight)
    d += ` Q ${sx(cur)} ${sy(cur)} ${mx} ${my}`
  }
  const last = points[points.length - 1]
  if (last) d += ` L ${sx(last)} ${sy(last)}`
  return d
}

/** Shortest Euclidean distance from point `(px, py)` to line segment `(ax, ay)-(bx, by)`. */
function distToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const vx = bx - ax
  const vy = by - ay
  const lenSq = vx * vx + vy * vy
  if (lenSq === 0) return Math.hypot(px - ax, py - ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq))
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy))
}

/** Hit-test a normalized `[0, 1]` pointer coordinate against a `DecorStroke` for erasing. */
export function hitTestStroke(
  stroke: DecorStroke,
  x: number,
  y: number,
  baseThreshold = 0.024,
): boolean {
  const pts = stroke.points
  const p0 = pts[0]
  if (!p0) return false
  const tol = Math.max(baseThreshold, stroke.width / 800)
  if (pts.length === 1) {
    return Math.hypot(x - p0[0], y - p0[1]) <= tol
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    if (a && b && distToSegment(x, y, a[0], a[1], b[0], b[1]) <= tol) return true
  }
  return false
}

let idCounter = 0

/** Create a contract-valid decor ID (`^[a-zA-Z0-9_-]{1,32}$`) unique against `existingIds`. */
export function makeDecorId(prefix: 'st' | 'sk', existingIds: readonly string[]): string {
  const used = new Set(existingIds)
  for (let tries = 0; tries < 1000; tries++) {
    idCounter += 1
    const candidate = `${prefix}_${idCounter}`
    if (!used.has(candidate)) return candidate
  }
  return `${prefix}_${Date.now().toString(36)}`
}
