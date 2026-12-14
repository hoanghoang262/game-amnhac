import {
  BOOK_PAGE_HEIGHT,
  BOOK_PAGE_WIDTH,
  type BookShape,
  type BookShapeKind,
  type BookStroke,
  MAX_BOOK_POINTS_PER_STROKE,
  MAX_BOOK_X,
  MAX_BOOK_Y,
  MIN_BOOK_X,
  MIN_BOOK_Y,
} from '@vonhac/contracts'

export const ART_VIEWBOX = `0 0 ${BOOK_PAGE_WIDTH} ${BOOK_PAGE_HEIGHT}`

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/** Clamp and integer-round a point inside the bounded Euclidean book-page space. */
export function clampArtPoint(x: number, y: number, allowMargin = false): [number, number] {
  const minX = allowMargin ? MIN_BOOK_X : 0
  const maxX = allowMargin ? MAX_BOOK_X : BOOK_PAGE_WIDTH
  const minY = allowMargin ? MIN_BOOK_Y : 0
  const maxY = allowMargin ? MAX_BOOK_Y : BOOK_PAGE_HEIGHT
  return [Math.round(clamp(x, minX, maxX)), Math.round(clamp(y, minY, maxY))]
}

/**
 * Convert browser client coordinates into Euclidean `1200x760` SVG user-space coordinates,
 * strictly preserving `preserveAspectRatio="xMidYMid meet"` even when `getScreenCTM()` is absent.
 */
export function clientToSvgPoint(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
): [number, number] {
  const ctm = typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null
  if (ctm && typeof svg.createSVGPoint === 'function') {
    try {
      const pt = svg.createSVGPoint()
      pt.x = clientX
      pt.y = clientY
      const transformed = pt.matrixTransform(ctm.inverse())
      if (Number.isFinite(transformed.x) && Number.isFinite(transformed.y)) {
        return [transformed.x, transformed.y]
      }
    } catch {
      /* fall through to bounding-box meet projection */
    }
  }
  const rect = svg.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return [0, 0]
  const scale = Math.min(rect.width / BOOK_PAGE_WIDTH, rect.height / BOOK_PAGE_HEIGHT)
  const offsetX = rect.left + (rect.width - BOOK_PAGE_WIDTH * scale) / 2
  const offsetY = rect.top + (rect.height - BOOK_PAGE_HEIGHT * scale) / 2
  return [(clientX - offsetX) / scale, (clientY - offsetY) / scale]
}

/** Perpendicular distance from point `(px, py)` to segment `(x1, y1)-(x2, y2)`. */
export function pointToSegmentDist(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1
  const dy = y2 - y1
  const lenSq = dx * dx + dy * dy
  if (lenSq === 0) return Math.hypot(px - x1, py - y1)
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1)
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

function rdpFilter(pts: readonly [number, number][], epsilon: number): [number, number][] {
  const n = pts.length
  if (n <= 2) return pts.map(([x, y]) => [x, y])
  const keep = new Uint8Array(n)
  keep[0] = 1
  keep[n - 1] = 1
  const stack: [number, number][] = [[0, n - 1]]
  while (stack.length > 0) {
    const seg = stack.pop()
    if (!seg) break
    const [start, end] = seg
    const a = pts[start]
    const b = pts[end]
    if (!a || !b) continue
    let maxDist = -1
    let idx = start
    for (let i = start + 1; i < end; i++) {
      const p = pts[i]
      if (!p) continue
      const d = pointToSegmentDist(p[0], p[1], a[0], a[1], b[0], b[1])
      if (d > maxDist) {
        maxDist = d
        idx = i
      }
    }
    if (maxDist > epsilon && idx > start && idx < end) {
      keep[idx] = 1
      stack.push([start, idx], [idx, end])
    }
  }
  const out: [number, number][] = []
  for (let i = 0; i < n; i++) {
    const p = pts[i]
    if (keep[i] && p) out.push([p[0], p[1]])
  }
  return out
}

/**
 * Deduplicate, integer-round, and Ramer-Douglas-Peucker decimate raw pointer points so every
 * committed stroke stays smooth, compact, and strictly within `maxPoints` (default 400).
 */
export function decimatePoints(
  rawPoints: readonly [number, number][],
  epsilon = 1.8,
  maxPoints = MAX_BOOK_POINTS_PER_STROKE,
): [number, number][] {
  if (rawPoints.length === 0) return []
  const rounded: [number, number][] = []
  for (const pt of rawPoints) {
    const [rx, ry] = clampArtPoint(pt[0], pt[1], true)
    const prev = rounded[rounded.length - 1]
    if (!prev || prev[0] !== rx || prev[1] !== ry) {
      rounded.push([rx, ry])
    }
  }
  if (rounded.length <= 2) return rounded

  let eps = Math.max(0.25, epsilon)
  let reduced = rdpFilter(rounded, eps)
  let attempts = 0
  while (reduced.length > maxPoints && attempts < 10) {
    eps *= 1.6
    reduced = rdpFilter(rounded, eps)
    attempts += 1
  }
  if (reduced.length > maxPoints) {
    const stride = (reduced.length - 1) / (maxPoints - 1)
    const sampled: [number, number][] = []
    for (let i = 0; i < maxPoints; i++) {
      const p = reduced[Math.min(reduced.length - 1, Math.round(i * stride))]
      if (p) sampled.push(p)
    }
    return sampled
  }
  return reduced
}

/** Convert integer polyline points into a smooth quadratic-Bezier midpoint SVG path string. */
export function pointsToSmoothPath(points: readonly [number, number][]): string {
  const n = points.length
  if (n === 0) return ''
  const p0 = points[0]
  if (!p0) return ''
  if (n === 1) return `M ${p0[0]} ${p0[1]} L ${p0[0] + 0.1} ${p0[1]}`
  if (n === 2) {
    const p1 = points[1]
    return p1 ? `M ${p0[0]} ${p0[1]} L ${p1[0]} ${p1[1]}` : ''
  }
  const segs: string[] = [`M ${p0[0]} ${p0[1]}`]
  for (let i = 1; i < n - 1; i++) {
    const cur = points[i]
    const next = points[i + 1]
    if (!cur || !next) continue
    const mx = (cur[0] + next[0]) / 2
    const my = (cur[1] + next[1]) / 2
    segs.push(`Q ${cur[0]} ${cur[1]} ${mx} ${my}`)
  }
  const last = points[n - 1]
  if (last) segs.push(`L ${last[0]} ${last[1]}`)
  return segs.join(' ')
}

export interface MagicGlint {
  x: number
  y: number
  r: number
  rot: number
  fill: string
}

const GLINT_PALETTE = ['#ffd54f', '#ffffff', '#ff80ab', '#80d8ff', '#b9f6ca'] as const

/** Deterministic hash from vertex index & coordinates (zero Math.random). */
function deterministicHash(idx: number, x: number, y: number): number {
  let h = ((idx + 1) * 2654435761) ^ (Math.round(x) * 374761393) ^ (Math.round(y) * 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * Deterministic SVG star glints placed along a `magic` brush stroke by arc-length & vertex index.
 * Produces identical output across re-renders and PNG export with zero randomness.
 */
export function magicGlintsForStroke(
  points: readonly [number, number][],
  strokeWidth: number,
  maxGlints = 28,
): MagicGlint[] {
  if (points.length === 0) return []
  const glints: MagicGlint[] = []
  const spacing = Math.max(30, strokeWidth * 2.6)
  let acc = spacing * 0.55

  for (let i = 0; i < points.length && glints.length < maxGlints; i++) {
    const cur = points[i]
    if (!cur) continue
    if (i > 0) {
      const prev = points[i - 1]
      if (prev) acc += Math.hypot(cur[0] - prev[0], cur[1] - prev[1])
    }
    if (i === 0 || acc >= spacing) {
      acc = 0
      const h = deterministicHash(i, cur[0], cur[1])
      const angle = ((h & 255) / 255) * Math.PI * 2
      const spread = strokeWidth * 0.55 + (((h >>> 8) & 15) / 15) * (strokeWidth * 0.9 + 10)
      const ox = Math.round(Math.cos(angle) * spread)
      const oy = Math.round(Math.sin(angle) * spread)
      const r = Math.round((6 + (((h >>> 12) & 7) / 7) * (strokeWidth * 0.4 + 5)) * 10) / 10
      const rot = ((h >>> 16) % 90) - 45
      const fill = GLINT_PALETTE[(h >>> 24) % GLINT_PALETTE.length] ?? '#ffd54f'
      glints.push({
        x: cur[0] + ox,
        y: cur[1] + oy,
        r,
        rot,
        fill,
      })
    }
  }
  return glints
}

/** Crisp 4-pointed sparkle star SVG path centered at `(cx, cy)` with outer radius `r`. */
export function sparkleStarPath(cx: number, cy: number, r: number): string {
  const inner = r * 0.28
  const pts: [number, number][] = [
    [cx, cy - r],
    [cx + inner, cy - inner],
    [cx + r, cy],
    [cx + inner, cy + inner],
    [cx, cy + r],
    [cx - inner, cy + inner],
    [cx - r, cy],
    [cx - inner, cy - inner],
  ]
  return `M ${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L ')} Z`
}

/**
 * Normalize drag endpoints for a shape.
 * For `circle`, locks `|x2 - x1| === |y2 - y1|` so every circle is a true Euclidean circle.
 */
export function normalizeShapeCoords(
  kind: BookShapeKind,
  rawX1: number,
  rawY1: number,
  rawX2: number,
  rawY2: number,
): { x1: number; y1: number; x2: number; y2: number } {
  const [x1, y1] = clampArtPoint(rawX1, rawY1, false)
  let [x2, y2] = clampArtPoint(rawX2, rawY2, false)
  if (kind === 'circle') {
    const dx = x2 - x1
    const dy = y2 - y1
    const side = Math.round(Math.max(Math.abs(dx), Math.abs(dy)))
    const sx = dx < 0 ? -1 : 1
    const sy = dy < 0 ? -1 : 1
    x2 = Math.round(clamp(x1 + sx * side, MIN_BOOK_X, MAX_BOOK_X))
    y2 = Math.round(clamp(y1 + sy * side, MIN_BOOK_Y, MAX_BOOK_Y))
    const finalSide = Math.min(Math.abs(x2 - x1), Math.abs(y2 - y1))
    x2 = x1 + sx * finalSide
    y2 = y1 + sy * finalSide
  }
  return { x1, y1, x2, y2 }
}

export interface ShapeRect {
  x: number
  y: number
  width: number
  height: number
  cx: number
  cy: number
}

export function shapeBounds(shape: Pick<BookShape, 'kind' | 'x1' | 'y1' | 'x2' | 'y2'>): ShapeRect {
  const x = Math.min(shape.x1, shape.x2)
  const y = Math.min(shape.y1, shape.y2)
  const width = Math.abs(shape.x2 - shape.x1)
  const height = Math.abs(shape.y2 - shape.y1)
  return { x, y, width, height, cx: x + width / 2, cy: y + height / 2 }
}

/** Exact circle parameters for a `circle` shape in `1200x760` Euclidean space. */
export function circleGeometry(shape: Pick<BookShape, 'x1' | 'y1' | 'x2' | 'y2'>): {
  cx: number
  cy: number
  r: number
} {
  const x = Math.min(shape.x1, shape.x2)
  const y = Math.min(shape.y1, shape.y2)
  const w = Math.abs(shape.x2 - shape.x1)
  const h = Math.abs(shape.y2 - shape.y1)
  const side = Math.min(w, h)
  return { cx: x + w / 2, cy: y + h / 2, r: side / 2 }
}

/** Generate clean SVG path string for all 6 geometric shapes (`line`, `circle`, `rect`, `star`, `heart`, `cloud`). */
export function shapeToSvgPath(shape: Pick<BookShape, 'kind' | 'x1' | 'y1' | 'x2' | 'y2'>): string {
  const { x, y, width: w, height: h, cx, cy } = shapeBounds(shape)
  switch (shape.kind) {
    case 'line':
      return `M ${shape.x1} ${shape.y1} L ${shape.x2} ${shape.y2}`
    case 'rect': {
      const rx = Math.min(14, w * 0.14, h * 0.14)
      return [
        `M ${x + rx} ${y}`,
        `L ${x + w - rx} ${y}`,
        `Q ${x + w} ${y} ${x + w} ${y + rx}`,
        `L ${x + w} ${y + h - rx}`,
        `Q ${x + w} ${y + h} ${x + w - rx} ${y + h}`,
        `L ${x + rx} ${y + h}`,
        `Q ${x} ${y + h} ${x} ${y + h - rx}`,
        `L ${x} ${y + rx}`,
        `Q ${x} ${y} ${x + rx} ${y}`,
        'Z',
      ].join(' ')
    }
    case 'circle': {
      const { cx: ccx, cy: ccy, r } = circleGeometry(shape)
      const safeR = Math.max(1, r)
      return `M ${ccx - safeR} ${ccy} A ${safeR} ${safeR} 0 1 0 ${ccx + safeR} ${ccy} A ${safeR} ${safeR} 0 1 0 ${ccx - safeR} ${ccy} Z`
    }
    case 'star': {
      const rx = Math.max(2, w / 2)
      const ry = Math.max(2, h / 2)
      const pts: string[] = []
      for (let i = 0; i < 10; i++) {
        const angle = (Math.PI / 5) * i - Math.PI / 2
        const ratio = i % 2 === 0 ? 1 : 0.44
        const px = cx + Math.cos(angle) * rx * ratio
        const py = cy + Math.sin(angle) * ry * ratio
        pts.push(`${i === 0 ? 'M' : 'L'} ${px.toFixed(1)} ${py.toFixed(1)}`)
      }
      return `${pts.join(' ')} Z`
    }
    case 'heart': {
      const topY = y + h * 0.3
      const botY = y + h
      return [
        `M ${cx} ${botY}`,
        `C ${x + w * 0.06} ${y + h * 0.68} ${x} ${y + h * 0.36} ${x + w * 0.14} ${y + h * 0.16}`,
        `C ${x + w * 0.28} ${y - h * 0.02} ${x + w * 0.48} ${y + h * 0.08} ${cx} ${topY}`,
        `C ${x + w * 0.52} ${y + h * 0.08} ${x + w * 0.72} ${y - h * 0.02} ${x + w * 0.86} ${y + h * 0.16}`,
        `C ${x + w} ${y + h * 0.36} ${x + w * 0.94} ${y + h * 0.68} ${cx} ${botY}`,
        'Z',
      ].join(' ')
    }
    case 'cloud': {
      const base = y + h * 0.86
      return [
        `M ${x + w * 0.22} ${base}`,
        `C ${x + w * 0.04} ${base} ${x} ${y + h * 0.56} ${x + w * 0.14} ${y + h * 0.46}`,
        `C ${x + w * 0.16} ${y + h * 0.22} ${x + w * 0.36} ${y + h * 0.14} ${x + w * 0.46} ${y + h * 0.24}`,
        `C ${x + w * 0.56} ${y + h * 0.04} ${x + w * 0.82} ${y + h * 0.14} ${x + w * 0.82} ${y + h * 0.38}`,
        `C ${x + w * 0.98} ${y + h * 0.42} ${x + w} ${base} ${x + w * 0.78} ${base}`,
        'Z',
      ].join(' ')
    }
  }
}

/** True when `(px, py)` hits any segment of `stroke` within `stroke.width/2 + pad`. */
export function hitTestStroke(stroke: BookStroke, px: number, py: number, pad = 12): boolean {
  const tol = Math.max(pad, stroke.width / 2 + 8)
  const pts = stroke.points
  if (pts.length === 0) return false
  if (pts.length === 1) {
    const p = pts[0]
    return p ? Math.hypot(px - p[0], py - p[1]) <= tol : false
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]
    const b = pts[i + 1]
    if (!a || !b) continue
    if (pointToSegmentDist(px, py, a[0], a[1], b[0], b[1]) <= tol) return true
  }
  return false
}

/** True when `(px, py)` hits `shape` (segment proximity for lines, bounding box for closed shapes). */
export function hitTestShape(shape: BookShape, px: number, py: number, pad = 12): boolean {
  const tol = Math.max(pad, shape.width / 2 + 8)
  if (shape.kind === 'line') {
    return pointToSegmentDist(px, py, shape.x1, shape.y1, shape.x2, shape.y2) <= tol
  }
  const b = shapeBounds(shape)
  return (
    px >= b.x - tol && px <= b.x + b.width + tol && py >= b.y - tol && py <= b.y + b.height + tol
  )
}
