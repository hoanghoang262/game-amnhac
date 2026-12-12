import type { Score } from '@vonhac/contracts'
import { layoutScore, type ScoreLayout, type ScoreMetrics } from '@vonhac/core'

/**
 * How the score fills its area. The layout is always computed at a virtual staff gap of 20 and the
 * SVG is scaled by `s`, so on a bigger screen everything (heads, lyrics, pictures) grows together.
 * Legibility wins over density: two systems per page only while lyrics stay at least
 * MIN_LYRIC_PX and the staff gap MIN_GAP_PX (at 1280x720, scaled with the viewport height);
 * otherwise one system per page, and page turns follow playback.
 */

export const G = 20

/** Legibility floor on a 720 px tall screen (scaled with the viewport height). */
export const MIN_LYRIC_PX = 18
export const MIN_GAP_PX = 14
/** Two systems per page are kept this close under the floor. */
export const FLOOR_TOLERANCE = 0.03
/** How far past the usual size cap a lone system may grow. */
export const ONE_SYSTEM_GROWTH = 1.3

/** Extra room the classroom drawing needs: taller rhythm rows (picture + syllable), roomier lyrics. */
export const METRICS: Partial<ScoreMetrics> = {
  rhythmRowH: G * 4.6,
  lyricLaneH: G * 1.6,
  lyricFontPx: G * 1.15,
  syllableFontPx: G * 0.85,
  systemGap: G * 1.1,
  topPad: G * 2.1,
  bottomPad: G * 2.4,
}

/** Height (virtual px) of one system with this many verses and rhythm rows (mirrors layoutScore). */
export function systemHeight(verses: number, rows: number, hidden = false): number {
  const m = METRICS as Required<
    Pick<ScoreMetrics, 'topPad' | 'bottomPad' | 'lyricLaneH' | 'rhythmRowH' | 'systemGap'>
  >
  if (hidden) return G * 1.2 + G * 0.4 + rows * m.rhythmRowH + m.systemGap
  return (
    m.topPad +
    G * 4 +
    m.bottomPad +
    verses * m.lyricLaneH +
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
  /** Virtual size of one page. */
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
 * Fit the score into `w` x `h` CSS px. `vh` is the viewport height (the legibility floor scales
 * with it). `big` forces one system per page (the "Nốt to" view). Bars are packed greedily, so a
 * slightly smaller scale is tried when it saves systems (4 bars per line instead of 3), but never
 * below the legibility floor.
 */
export function fitScore(
  score: Score,
  w: number,
  h: number,
  vh: number,
  big = false,
  hideMelody = false,
): Fit {
  const sMax = (34 * vh) / 1080 / G
  const hidden = hideMelody && score.rhythm.length > 0
  const sMin = minScale(score, vh, hidden)
  const sys = systemHeight(score.verses, score.rhythm.length, hidden)
  let perPage = 2
  let s0 = Math.min(h / (2 * sys), sMax)
  // 3 % below the floor is kept for two systems (a near miss would otherwise halve the music
  // on screen); a single system may grow past the usual cap so the paper is not half empty
  if (big || s0 < sMin * (1 - FLOOR_TOLERANCE)) {
    perPage = 1
    s0 = Math.min(h / sys, sMax * ONE_SYSTEM_GROWTH)
  }
  s0 = Math.max(0.2, s0)
  const run = (s: number) =>
    layoutScore(score, {
      width: w / s,
      gap: G,
      barsPerSystem: 4,
      systemsPerPage: perPage,
      metrics: METRICS,
      textWidth: measureText,
      hideMelody,
    })
  // every system but the last holds 4 normal bars?
  const full = (l: ScoreLayout) =>
    l.systems.slice(0, -1).every((sy) => sy.bars.filter((b) => !b.isPickup).length >= 4)
  let best: { layout: ScoreLayout; s: number } | null = null
  for (const k of [1, 0.93, 0.86, 0.8]) {
    const s = s0 * k
    if (best && s < sMin * (1 - FLOOR_TOLERANCE)) break
    const layout = run(s)
    if (!best || layout.systems.length < best.layout.systems.length) best = { layout, s }
    if (full(layout)) break
  }
  let { layout, s } = best as { layout: ScoreLayout; s: number }
  if (layout.width > w / s + 0.5) {
    // a single bar wider than the page: shrink to fit the width
    s = w / layout.width
    layout = run(s)
  }
  return { layout, s, perPage, pageW: layout.width, pageH: perPage * layout.systemHeight }
}
