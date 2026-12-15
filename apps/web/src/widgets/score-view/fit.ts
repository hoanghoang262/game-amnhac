import type { Score } from '@vonhac/contracts'
import { layoutScore, type ScoreLayout, type ScoreMetrics } from '@vonhac/core'

/**
 * How the score fills its area. The layout is always computed at a virtual staff gap of 20 and the
 * SVG is scaled by `s`, so on a bigger screen everything (heads, lyrics, pictures) grows together.
 * Supports both paginated presentation mode (`fitScore`) and continuous vertical scrollable studio
 * mode (`fitScrollableScore`) showing 2–3 full systems immediately on 1280x720 and 1366x768.
 */

export const G = 20

/** Legibility floor on a 720 px tall screen (scaled with the viewport height). */
export const MIN_LYRIC_PX = 18
export const MIN_GAP_PX = 14
/** Two systems per page are kept this close under the floor. */
export const FLOOR_TOLERANCE = 0.03
/** How far past the usual size cap a lone system may grow. */
export const ONE_SYSTEM_GROWTH = 1.3

/** Metrics for paginated presentation mode (preserves classroom legibility contract). */
export const METRICS: Partial<ScoreMetrics> = {
  rhythmRowH: G * 5.6,
  lyricLaneH: G * 1.6,
  lyricFontPx: G * 1.15,
  syllableFontPx: G * 0.85,
  systemGap: G * 1.1,
  topPad: G * 2.1,
  bottomPad: G * 2.4,
}

/** Clean textbook proportions for scrollable notebook mode (balanced airy bars, crisp gap below Đô + 62×48 Kodály hands, 40px shaded percussion icons below beats). */
export const SCROLL_METRICS: Partial<ScoreMetrics> = {
  sidePad: G * 3.08,
  clefW: G * 3.55,
  sigW: G * 2.5,
  barPad: G * 1.78,
  minCol: G * 2.0,
  topPad: G * 3.35,
  bottomPad: G * 4.05,
  lyricLaneH: G * 1.45,
  lyricFontPx: G * 1.05,
  rhythmRowH: G * 9.8,
  rhythmStemLen: G * 2.6,
  syllableFontPx: G * 0.78,
  systemGap: G * 1.85,
}

export type ZoomPreset = 'fit' | 'medium' | 'large'

/** Height (virtual px) of one system with this many verses, extra melodic staves, and rhythm rows (mirrors layoutScore). */
export function systemHeight(
  verses: number,
  rows: number,
  hidden = false,
  extraStaves = 0,
): number {
  const m = METRICS as Required<
    Pick<ScoreMetrics, 'topPad' | 'bottomPad' | 'lyricLaneH' | 'rhythmRowH' | 'systemGap'>
  >
  if (hidden) return G * 1.2 + G * 0.4 + rows * m.rhythmRowH + m.systemGap
  const staffZoneH = m.topPad + G * 4 + m.bottomPad
  return (
    staffZoneH +
    verses * m.lyricLaneH +
    extraStaves * staffZoneH +
    (rows > 0 ? G * 0.4 : 0) +
    rows * m.rhythmRowH +
    m.systemGap
  )
}

export interface Fit {
  layout: ScoreLayout
  /** CSS px per virtual px. */
  s: number
  perPage: number
  /** Virtual size of one page (or full scrollable sheet). */
  pageW: number
  pageH: number
}

let canvas: HTMLCanvasElement | null = null
const cache = new Map<string, number>()

/** Real text widths for the lyric spacing (falls back to an estimate outside the browser). */
export function measureText(text: string, fontPx: number): number {
  const key = `${fontPx}|${text}`
  const hit = cache.get(key)
  if (hit !== undefined) return hit
  if (!canvas && typeof document !== 'undefined') canvas = document.createElement('canvas')
  const ctx = canvas?.getContext('2d')
  let w = text.length * 0.6 * fontPx
  if (ctx) {
    ctx.font = `600 ${fontPx}px "Be Vietnam Pro", system-ui, sans-serif`
    w = ctx.measureText(text).width
  }
  if (cache.size > 4000) cache.clear()
  cache.set(key, w)
  return w
}

export function clearTextCache(): void {
  cache.clear()
}

/** The smallest scale that keeps the legibility floor for this score on a `vh` px tall screen. */
export function minScale(score: Score, vh: number, hidden = false): number {
  const unit = vh / 720
  const gap = (MIN_GAP_PX * unit) / G
  return score.verses > 0 && !hidden
    ? Math.max(gap, (MIN_LYRIC_PX * unit) / (METRICS.lyricFontPx as number))
    : gap
}

/**
 * Fit the score into `w` x `h` CSS px in paginated mode (used by Stage/TV presentation and fit tests).
 */
export function fitScore(
  score: Score,
  w: number,
  h: number,
  vh: number,
  big = false,
  hideMelody = false,
  focusTrackId?: string,
): Fit {
  const sMax = (34 * vh) / 1080 / G
  const hidden = hideMelody && score.rhythm.length > 0
  const sMin = minScale(score, vh, hidden)
  const extraStaves = hidden || focusTrackId ? 0 : score.extraMelodies.length
  const sys = systemHeight(
    score.showLyrics ? score.verses : 0,
    score.rhythm.length,
    hidden,
    extraStaves,
  )
  let perPage = 2
  let s0 = Math.min(h / (2 * sys), sMax)
  if (big || s0 < sMin * (1 - FLOOR_TOLERANCE)) {
    perPage = 1
    s0 = Math.min(h / sys, sMax * ONE_SYSTEM_GROWTH)
  }
  s0 = Math.max(0.2, s0)
  const cols = score.columnGrid ?? 4
  const runWith = (s: number, masterCols: 3 | 4 | undefined) =>
    layoutScore(score, {
      width: w / s,
      gap: G,
      barsPerSystem: masterCols ?? cols,
      ...(masterCols !== undefined ? { masterColumns: masterCols } : {}),
      systemsPerPage: perPage,
      metrics: METRICS,
      textWidth: measureText,
      hideMelody,
      ...(focusTrackId ? { focusTrackId } : {}),
    })

  // Prefer the score's Master Column Grid (4 -> 3 -> flexible) while preserving the classroom legibility floor.
  const candidates: (3 | 4 | undefined)[] = cols === 4 ? [4, 3, undefined] : [3, undefined]
  let chosen: { layout: ScoreLayout; s: number } | null = null
  for (const mc of candidates) {
    const targetCols = mc ?? cols
    const full = (l: ScoreLayout) =>
      l.systems.slice(0, -1).every((sy) => sy.bars.filter((b) => !b.isPickup).length >= targetCols)
    let best: { layout: ScoreLayout; s: number } | null = null
    for (const k of [1, 0.93, 0.86, 0.8]) {
      const sTry = s0 * k
      if (best && sTry < sMin * (1 - FLOOR_TOLERANCE)) break
      const lTry = runWith(sTry, mc)
      if (!best || lTry.systems.length < best.layout.systems.length)
        best = { layout: lTry, s: sTry }
      if (full(lTry) && lTry.width * sTry <= w + 0.5) break
    }
    let { layout: lCur, s: sCur } = best as { layout: ScoreLayout; s: number }
    const maxHScale = h / Math.max(1, perPage * lCur.systemHeight)
    if (sCur > maxHScale) {
      sCur = Math.max(0.2, maxHScale)
      lCur = runWith(sCur, mc)
    }
    if (lCur.width * sCur > w + 0.5) {
      const fitS = w / lCur.width
      if (mc !== undefined && fitS < sMin * (1 - FLOOR_TOLERANCE)) {
        // Dense bars would break the classroom legibility floor at this column count: step down cleanly.
        continue
      }
      sCur = Math.max(0.1, Math.min(sCur, fitS))
    }
    chosen = { layout: lCur, s: sCur }
    break
  }
  const { layout, s } = chosen as { layout: ScoreLayout; s: number }
  return { layout, s, perPage, pageW: layout.width, pageH: perPage * layout.systemHeight }
}

/**
 * Fit the score into `w` CSS px as ONE continuous scrollable vertical notebook sheet.
 * Shows 2–3 full systems (8–12 bars) cleanly at default `medium` scale on 1280x720 and 1366x768.
 */
export function fitScrollableScore(
  score: Score,
  w: number,
  zoom: ZoomPreset = 'medium',
  opts: { hideMelody?: boolean; focusTrackId?: string; viewportH?: number } = {},
): Fit {
  const isEnsemble = !opts.focusTrackId && score.extraMelodies.length > 0
  const xwide = w >= 1320
  const wide = w >= 1120
  const medium = w >= 940
  let targetScale =
    zoom === 'fit'
      ? 0.72
      : zoom === 'large'
        ? 1.08
        : isEnsemble
          ? xwide
            ? 0.9
            : wide
              ? 0.84
              : medium
                ? 0.78
                : 0.67
          : xwide
            ? 0.94
            : wide
              ? 0.88
              : medium
                ? 0.8
                : 0.67

  const cols = score.columnGrid ?? 4
  const customLines = score.lineBars && score.lineBars.length > 0 ? score.lineBars : null

  // Laptop vertical density optimization: on compact laptop heights (<= 820px), gently scale
  // multi-phrase scores (>= 2 phrases) so 2 full phrases (Câu 1 + Câu 2) fit comfortably together!
  const hasMultiplePhrases =
    (customLines && customLines.length >= 2) || score.melody.bars.length > cols
  if (
    zoom === 'medium' &&
    hasMultiplePhrases &&
    opts.viewportH !== undefined &&
    opts.viewportH <= 820
  ) {
    const estSysH = systemHeight(
      score.showLyrics ? score.verses : 0,
      score.rhythm.length,
      Boolean(opts.hideMelody && score.rhythm.length > 0),
      opts.focusTrackId ? 0 : score.extraMelodies.length,
    )
    const availH = Math.max(360, opts.viewportH - 164)
    const twoPhraseScale = availH / Math.max(1, 2 * estSysH)
    targetScale = Math.min(targetScale, Math.max(0.68, twoPhraseScale))
  }

  // Fixed-pixel HTML phrase pill (22px tall at +7px) needs >= 36px/s virtual clearance
  // above the highest upward eighth-note beams (topY - 47) so even dense shrunk rows never collide.
  const baseBottomPad = score.showNoteNames ? G * 2.85 : G * 2.05
  const metricsFor = (scale: number): Partial<ScoreMetrics> => ({
    ...SCROLL_METRICS,
    topPad: Math.max(G * 3.35, 47 + 36 / Math.max(0.45, scale)),
    bottomPad: score.showHandSigns ? baseBottomPad + G * 2.35 : baseBottomPad,
  })

  const run = (s: number) =>
    layoutScore(score, {
      width: Math.max(520, w / s),
      gap: G,
      barsPerSystem: cols,
      masterColumns: cols,
      scrollable: true,
      metrics: metricsFor(s),
      textWidth: measureText,
      hideMelody: opts.hideMelody,
      ...(opts.focusTrackId ? { focusTrackId: opts.focusTrackId } : {}),
    })

  let s = targetScale
  let layout = run(s)

  const isFullLine = (l: ScoreLayout) => {
    if (customLines) {
      return l.systems.every(
        (sy, idx) => sy.bars.filter((b) => !b.isPickup).length >= (customLines[idx] ?? 1),
      )
    }
    return (
      l.systems.length <= 1 ||
      l.systems.slice(0, -1).every((sy) => sy.bars.filter((b) => !b.isPickup).length >= cols)
    )
  }

  if (!isFullLine(layout)) {
    for (const k of [0.92, 0.84, 0.76, 0.68]) {
      const tryS = Math.max(0.56, targetScale * k)
      const tryL = run(tryS)
      if (isFullLine(tryL) || tryL.systems.length < layout.systems.length) {
        s = tryS
        layout = tryL
        if (isFullLine(layout)) break
      }
    }
  }

  // A4 Horizontal Overflow Guard: never allow dense-bar fallback to exceed available width `w`.
  if (layout.width * s > w + 0.5) {
    s = Math.max(0.1, Math.min(s, w / layout.width))
    const reLayout = run(s)
    layout = reLayout
    if (layout.width * s > w + 0.5) {
      s = Math.max(0.1, Math.min(s, w / layout.width))
      layout = run(s)
    }
  }

  const pageH = Math.max(layout.systemHeight, layout.pages[0]?.height ?? layout.systemHeight)
  return { layout, s, perPage: layout.systems.length, pageW: layout.width, pageH }
}
