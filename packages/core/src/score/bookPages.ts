import {
  type BookBackdropId,
  type BookPage,
  type BookShape,
  type BookSticker,
  type BookStroke,
  DEFAULT_VOLUME,
  isBookBackdropId,
  isBookBrushKind,
  isBookShapeKind,
  isBookX,
  isBookY,
  isDecorColor,
  isDecorId,
  isDecorStickerKind,
  MAX_BOOK_PAGES,
  MAX_BOOK_POINTS_PER_STROKE,
  MAX_BOOK_POINTS_TOTAL,
  MAX_BOOK_SHAPES_PER_PAGE,
  MAX_BOOK_STICKERS_PER_PAGE,
  MAX_BOOK_STROKES_PER_PAGE,
  MAX_BOOK_TITLE_LENGTH,
  MAX_DECOR_STICKER_ROT,
  MAX_DECOR_STICKER_SCALE,
  MAX_DECOR_STROKE_WIDTH,
  MAX_MUSIC_PAGES,
  MIN_DECOR_STICKER_ROT,
  MIN_DECOR_STICKER_SCALE,
  MIN_DECOR_STROKE_WIDTH,
  type MusicBookPage,
  type Score,
} from '@vonhac/contracts'
import { clearCurrentMusicPage, normalize, type ScoreRefusal, type ScoreResult } from './edit'

const ok = (score: Score): ScoreResult => ({ ok: true, score })
const refuse = (reason: ScoreRefusal): ScoreResult => ({ ok: false, reason })
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const round2 = (v: number) => Math.round(v * 100) / 100

/** Total stroke polyline points across all book pages of a score (M3 quota counter). */
export function totalBookPoints(pages: readonly BookPage[]): number {
  let sum = 0
  for (const p of pages) {
    for (const s of p.strokes) sum += s.points.length
  }
  return sum
}

const mapPage = (s: Score, pageId: string, f: (p: BookPage) => BookPage): Score => ({
  ...s,
  bookPages: s.bookPages.map((p) => (p.id === pageId ? f(p) : p)),
})

export interface AddBookPageOptions {
  id?: string
  title?: string
  backdrop?: BookBackdropId
}

/** Add a new art page to `score.bookPages` up to `MAX_BOOK_PAGES`. */
export function addBookPage(s: Score, opts: AddBookPageOptions = {}): ScoreResult {
  if (s.bookPages.length >= MAX_BOOK_PAGES) return refuse('limit')
  const backdrop = opts.backdrop ?? 'cream'
  if (!isBookBackdropId(backdrop)) return refuse('invalid')

  let id = opts.id
  if (id === undefined) {
    let n = s.bookPages.length + 1
    while (s.bookPages.some((p) => p.id === `art-${n}`)) n++
    id = `art-${n}`
  }
  if (!isDecorId(id) || s.bookPages.some((p) => p.id === id)) return refuse('invalid')

  const title = (opts.title ?? `Trang vẽ ${s.bookPages.length + 1}`).slice(0, MAX_BOOK_TITLE_LENGTH)
  const page: BookPage = {
    id,
    kind: 'art',
    title,
    backdrop,
    strokes: [],
    shapes: [],
    stickers: [],
  }
  return ok({ ...s, bookPages: [...s.bookPages, page] })
}

export function removeBookPage(s: Score, pageId: string): ScoreResult {
  if (!s.bookPages.some((p) => p.id === pageId)) return refuse('not-found')
  return ok({ ...s, bookPages: s.bookPages.filter((p) => p.id !== pageId) })
}

export function renameBookPage(s: Score, pageId: string, title: string): ScoreResult {
  if (!s.bookPages.some((p) => p.id === pageId)) return refuse('not-found')
  return ok(
    mapPage(s, pageId, (p) => ({
      ...p,
      title: title.slice(0, MAX_BOOK_TITLE_LENGTH),
    })),
  )
}

export function setBookPageBackdrop(
  s: Score,
  pageId: string,
  backdrop: BookBackdropId,
): ScoreResult {
  if (!s.bookPages.some((p) => p.id === pageId)) return refuse('not-found')
  if (!isBookBackdropId(backdrop)) return refuse('invalid')
  return ok(mapPage(s, pageId, (p) => ({ ...p, backdrop })))
}

/**
 * Commit a stroke onto a book page, rounding every coordinate to an integer and enforcing both
 * per-page (`MAX_BOOK_STROKES_PER_PAGE`, `MAX_BOOK_POINTS_PER_STROKE`) and whole-book
 * (`MAX_BOOK_POINTS_TOTAL`) quota caps (M3).
 */
export function addBookStroke(s: Score, pageId: string, stroke: BookStroke): ScoreResult {
  const page = s.bookPages.find((p) => p.id === pageId)
  if (!page) return refuse('not-found')
  if (page.strokes.length >= MAX_BOOK_STROKES_PER_PAGE) return refuse('limit')
  if (
    !isDecorId(stroke.id) ||
    page.strokes.some((x) => x.id === stroke.id) ||
    !isBookBrushKind(stroke.brush) ||
    !isDecorColor(stroke.color) ||
    !Number.isFinite(stroke.width) ||
    stroke.width < MIN_DECOR_STROKE_WIDTH ||
    stroke.width > MAX_DECOR_STROKE_WIDTH ||
    !Array.isArray(stroke.points) ||
    stroke.points.length < 1
  ) {
    return refuse('invalid')
  }
  if (stroke.points.length > MAX_BOOK_POINTS_PER_STROKE) return refuse('limit')
  if (totalBookPoints(s.bookPages) + stroke.points.length > MAX_BOOK_POINTS_TOTAL) {
    return refuse('limit')
  }

  const points: [number, number][] = []
  for (const pt of stroke.points) {
    if (!Array.isArray(pt) || pt.length !== 2 || !isBookX(pt[0]) || !isBookY(pt[1])) {
      return refuse('invalid')
    }
    const rx = Math.round(pt[0])
    const ry = Math.round(pt[1])
    if (!isBookX(rx) || !isBookY(ry)) return refuse('invalid')
    points.push([rx, ry])
  }

  const cloned: BookStroke = {
    id: stroke.id,
    brush: stroke.brush,
    color: stroke.color,
    width: stroke.width,
    points,
  }
  return ok(mapPage(s, pageId, (p) => ({ ...p, strokes: [...p.strokes, cloned] })))
}

export function removeBookStroke(s: Score, pageId: string, strokeId: string): ScoreResult {
  const page = s.bookPages.find((p) => p.id === pageId)
  if (!page?.strokes.some((x) => x.id === strokeId)) return refuse('not-found')
  return ok(
    mapPage(s, pageId, (p) => ({
      ...p,
      strokes: p.strokes.filter((x) => x.id !== strokeId),
    })),
  )
}

export function addBookShape(s: Score, pageId: string, shape: BookShape): ScoreResult {
  const page = s.bookPages.find((p) => p.id === pageId)
  if (!page) return refuse('not-found')
  if (page.shapes.length >= MAX_BOOK_SHAPES_PER_PAGE) return refuse('limit')
  if (
    !isDecorId(shape.id) ||
    page.shapes.some((x) => x.id === shape.id) ||
    !isBookShapeKind(shape.kind) ||
    !isBookX(shape.x1) ||
    !isBookY(shape.y1) ||
    !isBookX(shape.x2) ||
    !isBookY(shape.y2) ||
    !isDecorColor(shape.color) ||
    (shape.fill !== undefined && !isDecorColor(shape.fill)) ||
    !Number.isFinite(shape.width) ||
    shape.width < MIN_DECOR_STROKE_WIDTH ||
    shape.width > MAX_DECOR_STROKE_WIDTH
  ) {
    return refuse('invalid')
  }
  const x1 = Math.round(shape.x1)
  const y1 = Math.round(shape.y1)
  const x2 = Math.round(shape.x2)
  const y2 = Math.round(shape.y2)
  if (!isBookX(x1) || !isBookY(y1) || !isBookX(x2) || !isBookY(y2)) return refuse('invalid')

  const cloned: BookShape = {
    id: shape.id,
    kind: shape.kind,
    x1,
    y1,
    x2,
    y2,
    color: shape.color,
    width: shape.width,
  }
  if (shape.fill !== undefined) cloned.fill = shape.fill
  return ok(mapPage(s, pageId, (p) => ({ ...p, shapes: [...p.shapes, cloned] })))
}

export function removeBookShape(s: Score, pageId: string, shapeId: string): ScoreResult {
  const page = s.bookPages.find((p) => p.id === pageId)
  if (!page?.shapes.some((x) => x.id === shapeId)) return refuse('not-found')
  return ok(
    mapPage(s, pageId, (p) => ({
      ...p,
      shapes: p.shapes.filter((x) => x.id !== shapeId),
    })),
  )
}

export function addBookSticker(s: Score, pageId: string, sticker: BookSticker): ScoreResult {
  const page = s.bookPages.find((p) => p.id === pageId)
  if (!page) return refuse('not-found')
  if (page.stickers.length >= MAX_BOOK_STICKERS_PER_PAGE) return refuse('limit')
  if (
    !isDecorId(sticker.id) ||
    page.stickers.some((x) => x.id === sticker.id) ||
    !isDecorStickerKind(sticker.kind) ||
    !isBookX(sticker.x) ||
    !isBookY(sticker.y) ||
    !Number.isFinite(sticker.scale) ||
    sticker.scale < MIN_DECOR_STICKER_SCALE ||
    sticker.scale > MAX_DECOR_STICKER_SCALE ||
    !Number.isFinite(sticker.rot) ||
    sticker.rot < MIN_DECOR_STICKER_ROT ||
    sticker.rot > MAX_DECOR_STICKER_ROT
  ) {
    return refuse('invalid')
  }
  const x = Math.round(sticker.x)
  const y = Math.round(sticker.y)
  if (!isBookX(x) || !isBookY(y)) return refuse('invalid')

  const cloned: BookSticker = {
    id: sticker.id,
    kind: sticker.kind,
    x,
    y,
    scale: round2(sticker.scale),
    rot: round2(sticker.rot),
  }
  if (sticker.flipX === true) cloned.flipX = true
  return ok(mapPage(s, pageId, (p) => ({ ...p, stickers: [...p.stickers, cloned] })))
}

export type BookStickerPatch = Partial<
  Pick<BookSticker, 'kind' | 'x' | 'y' | 'scale' | 'rot' | 'flipX'>
>

export function updateBookSticker(
  s: Score,
  pageId: string,
  stickerId: string,
  patch: BookStickerPatch,
): ScoreResult {
  const page = s.bookPages.find((p) => p.id === pageId)
  const existing = page?.stickers.find((x) => x.id === stickerId)
  if (!page || !existing) return refuse('not-found')
  if (patch.kind !== undefined && !isDecorStickerKind(patch.kind)) return refuse('invalid')
  if (patch.x !== undefined && !isBookX(patch.x)) return refuse('invalid')
  if (patch.y !== undefined && !isBookY(patch.y)) return refuse('invalid')
  if (patch.scale !== undefined && !Number.isFinite(patch.scale)) return refuse('invalid')
  if (patch.rot !== undefined && !Number.isFinite(patch.rot)) return refuse('invalid')

  const nextX = patch.x !== undefined ? Math.round(patch.x) : existing.x
  const nextY = patch.y !== undefined ? Math.round(patch.y) : existing.y
  if (!isBookX(nextX) || !isBookY(nextY)) return refuse('invalid')

  const next: BookSticker = {
    id: existing.id,
    kind: patch.kind ?? existing.kind,
    x: nextX,
    y: nextY,
    scale:
      patch.scale !== undefined
        ? round2(clamp(patch.scale, MIN_DECOR_STICKER_SCALE, MAX_DECOR_STICKER_SCALE))
        : existing.scale,
    rot:
      patch.rot !== undefined
        ? round2(clamp(patch.rot, MIN_DECOR_STICKER_ROT, MAX_DECOR_STICKER_ROT))
        : existing.rot,
  }
  const flipX = patch.flipX !== undefined ? patch.flipX : existing.flipX
  if (flipX === true) next.flipX = true

  return ok(
    mapPage(s, pageId, (p) => ({
      ...p,
      stickers: p.stickers.map((x) => (x.id === stickerId ? next : x)),
    })),
  )
}

export function removeBookSticker(s: Score, pageId: string, stickerId: string): ScoreResult {
  const page = s.bookPages.find((p) => p.id === pageId)
  if (!page?.stickers.some((x) => x.id === stickerId)) return refuse('not-found')
  return ok(
    mapPage(s, pageId, (p) => ({
      ...p,
      stickers: p.stickers.filter((x) => x.id !== stickerId),
    })),
  )
}

export function clearBookPage(s: Score, pageId: string): ScoreResult {
  if (!s.bookPages.some((p) => p.id === pageId)) return refuse('not-found')
  return ok(mapPage(s, pageId, (p) => ({ ...p, strokes: [], shapes: [], stickers: [] })))
}

// ---- Multi-Music-Page Workbook CRUD (`Trang nhạc 1..N`) ----

function cloneMusicSnapshotFromScore(s: Score, id: string, title: string): MusicBookPage {
  const snap: MusicBookPage = {
    id,
    title: title.slice(0, MAX_BOOK_TITLE_LENGTH),
    timeSig: s.timeSig,
    key: s.key,
    bpm: s.bpm,
    pickupTicks: s.pickupTicks,
    verses: s.verses,
    melody: {
      instrument: s.melody.instrument,
      bars: s.melody.bars.map((b) =>
        b.map((n) => ({
          p: n.p,
          d: n.d,
          ...(n.acc ? { acc: n.acc } : {}),
          ...(n.tie ? { tie: true as const } : {}),
          ...(n.lyric ? { lyric: [...n.lyric] } : {}),
        })),
      ),
    },
    extraMelodies: s.extraMelodies.map((m) => ({
      id: m.id,
      instrument: m.instrument,
      bars: m.bars.map((b) =>
        b.map((n) => ({
          p: n.p,
          d: n.d,
          ...(n.acc ? { acc: n.acc } : {}),
          ...(n.tie ? { tie: true as const } : {}),
          ...(n.lyric ? { lyric: [...n.lyric] } : {}),
        })),
      ),
    })),
    rhythm: s.rhythm.map((r) => ({
      id: r.id,
      instrument: r.instrument,
      bars: r.bars.map((b) => b.map((h) => ({ ...h }))),
    })),
    transpose: s.transpose,
    volumes: { melody: s.volumes.melody, rows: { ...s.volumes.rows } },
    showLyrics: s.showLyrics,
    showNoteNames: s.showNoteNames,
  }
  if (s.tempoWord !== undefined) snap.tempoWord = s.tempoWord
  if (s.showHandSigns !== undefined) snap.showHandSigns = s.showHandSigns
  if (s.showPercIcons !== undefined) snap.showPercIcons = s.showPercIcons
  if (s.hideMelodyBadge !== undefined) snap.hideMelodyBadge = s.hideMelodyBadge
  if (s.lineBars !== undefined) snap.lineBars = [...s.lineBars]
  if (s.lineInstruments !== undefined) snap.lineInstruments = [...s.lineInstruments]
  if (s.columnGrid !== undefined) snap.columnGrid = s.columnGrid
  return snap
}

function applyMusicPageSnapshotToScore(s: Score, page: MusicBookPage): Score {
  const next: Score = {
    ...s,
    timeSig: page.timeSig,
    key: page.key,
    bpm: page.bpm,
    pickupTicks: page.pickupTicks,
    verses: page.verses,
    melody: {
      instrument: page.melody.instrument,
      bars: page.melody.bars.map((b) =>
        b.map((n) => ({
          p: n.p,
          d: n.d,
          ...(n.acc ? { acc: n.acc } : {}),
          ...(n.tie ? { tie: true as const } : {}),
          ...(n.lyric ? { lyric: [...n.lyric] } : {}),
        })),
      ),
    },
    extraMelodies: page.extraMelodies.map((m) => ({
      id: m.id,
      instrument: m.instrument,
      bars: m.bars.map((b) =>
        b.map((n) => ({
          p: n.p,
          d: n.d,
          ...(n.acc ? { acc: n.acc } : {}),
          ...(n.tie ? { tie: true as const } : {}),
          ...(n.lyric ? { lyric: [...n.lyric] } : {}),
        })),
      ),
    })),
    rhythm: page.rhythm.map((r) => ({
      id: r.id,
      instrument: r.instrument,
      bars: r.bars.map((b) => b.map((h) => ({ ...h }))),
    })),
    transpose: page.transpose,
    volumes: { melody: page.volumes.melody, rows: { ...page.volumes.rows } },
    showLyrics: page.showLyrics,
    showNoteNames: page.showNoteNames,
  }
  if (page.tempoWord !== undefined) next.tempoWord = page.tempoWord
  else delete next.tempoWord
  if (page.showHandSigns !== undefined) next.showHandSigns = page.showHandSigns
  else delete next.showHandSigns
  if (page.showPercIcons !== undefined) next.showPercIcons = page.showPercIcons
  else delete next.showPercIcons
  if (page.hideMelodyBadge !== undefined) next.hideMelodyBadge = page.hideMelodyBadge
  else delete next.hideMelodyBadge
  if (page.lineBars !== undefined) next.lineBars = [...page.lineBars]
  else delete next.lineBars
  if (page.lineInstruments !== undefined) next.lineInstruments = [...page.lineInstruments]
  else delete next.lineInstruments
  if (page.columnGrid !== undefined) next.columnGrid = page.columnGrid
  else delete next.columnGrid
  return normalize(next)
}

/**
 * Return the ordered list of all music pages in the workbook (always >= 1), syncing the live
 * top-level musical fields of `s` into the active music page entry.
 */
export function listMusicPages(s: Score): MusicBookPage[] {
  if (!s.musicPages || s.musicPages.length === 0) {
    return [cloneMusicSnapshotFromScore(s, 'music-1', 'Trang nhạc 1')]
  }
  const activeId =
    s.activeMusicPageId && s.musicPages.some((p) => p.id === s.activeMusicPageId)
      ? s.activeMusicPageId
      : (s.musicPages[0]?.id ?? 'music-1')
  return s.musicPages.map((p) =>
    p.id === activeId ? cloneMusicSnapshotFromScore(s, p.id, p.title) : p,
  )
}

export function activeMusicPageIdOf(s: Score): string {
  if (!s.musicPages || s.musicPages.length === 0) return 'music-1'
  if (s.activeMusicPageId && s.musicPages.some((p) => p.id === s.activeMusicPageId)) {
    return s.activeMusicPageId
  }
  return s.musicPages[0]?.id ?? 'music-1'
}

/** Add a fresh blank music page (`Trang nhạc K`) to the workbook and switch to it. */
export function addMusicPage(s: Score, opts: { id?: string; title?: string } = {}): ScoreResult {
  const pages = listMusicPages(s)
  if (pages.length >= MAX_MUSIC_PAGES) return refuse('limit')
  const taken = new Set<string>([...pages.map((p) => p.id), ...s.bookPages.map((p) => p.id)])
  let id = opts.id
  if (id === undefined) {
    let n = pages.length + 1
    while (taken.has(`music-${n}`)) n++
    id = `music-${n}`
  }
  if (!isDecorId(id) || taken.has(id)) return refuse('invalid')
  const title = (opts.title ?? `Trang nhạc ${pages.length + 1}`).slice(0, MAX_BOOK_TITLE_LENGTH)
  const fresh: MusicBookPage = {
    id,
    title,
    timeSig: s.timeSig,
    key: 'C',
    bpm: s.bpm,
    pickupTicks: 0,
    verses: 1,
    melody: { instrument: 'piano', bars: [[], [], [], []] },
    extraMelodies: [],
    rhythm: [],
    transpose: 0,
    volumes: { melody: DEFAULT_VOLUME, rows: {} },
    showLyrics: false,
    showNoteNames: s.showNoteNames,
    ...(s.showHandSigns ? { showHandSigns: true } : {}),
    hideMelodyBadge: true,
  }
  const nextPages = [...pages, fresh]
  const loaded = applyMusicPageSnapshotToScore(s, fresh)
  return ok({
    ...loaded,
    musicPages: nextPages,
    activeMusicPageId: id,
  })
}

/** Switch the active music page in the workbook, saving live edits on the outgoing page. */
export function switchMusicPage(s: Score, targetId: string): ScoreResult {
  const pages = listMusicPages(s)
  const target = pages.find((p) => p.id === targetId)
  if (!target) return refuse('not-found')
  const curId = activeMusicPageIdOf(s)
  if (curId === targetId && (!s.musicPages || s.activeMusicPageId === targetId)) {
    return ok(s)
  }
  const loaded = applyMusicPageSnapshotToScore(s, target)
  return ok({
    ...loaded,
    ...(s.musicPages && s.musicPages.length > 0
      ? { musicPages: pages, activeMusicPageId: targetId }
      : {}),
  })
}

/** Rename a music page tab in the workbook. */
export function renameMusicPage(s: Score, pageId: string, title: string): ScoreResult {
  const pages = listMusicPages(s)
  if (!pages.some((p) => p.id === pageId)) return refuse('not-found')
  const trimmed = title.trim().slice(0, MAX_BOOK_TITLE_LENGTH)
  if (!trimmed) return refuse('invalid')
  const nextPages = pages.map((p) => (p.id === pageId ? { ...p, title: trimmed } : p))
  return ok({
    ...s,
    musicPages: nextPages,
    activeMusicPageId: activeMusicPageIdOf(s),
  })
}

/**
 * Remove a music page from the workbook. When only 1 music page exists, resets that single music
 * page cleanly to a blank sheet instead of leaving the workbook with 0 music pages.
 */
export function removeMusicPage(s: Score, pageId: string): ScoreResult {
  const pages = listMusicPages(s)
  const idx = pages.findIndex((p) => p.id === pageId)
  if (idx < 0) return refuse('not-found')
  if (pages.length <= 1) {
    const cleared = clearCurrentMusicPage(s)
    delete cleared.musicPages
    delete cleared.activeMusicPageId
    return ok(cleared)
  }
  const remaining = pages.filter((p) => p.id !== pageId)
  const curActive = activeMusicPageIdOf(s)
  const nextActivePage =
    curActive === pageId
      ? (remaining[Math.min(idx, remaining.length - 1)] as MusicBookPage)
      : (remaining.find((p) => p.id === curActive) ?? (remaining[0] as MusicBookPage))
  const loaded = applyMusicPageSnapshotToScore(s, nextActivePage)
  if (remaining.length === 1 && remaining[0]?.title === 'Trang nhạc 1') {
    delete loaded.musicPages
    delete loaded.activeMusicPageId
    return ok(loaded)
  }
  return ok({
    ...loaded,
    musicPages: remaining,
    activeMusicPageId: nextActivePage.id,
  })
}

function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true
  return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * Pure "undo reveals" surface detector (M7): determines which surface changed between `prev` and `next`:
 * - Returns `null` if nothing changed.
 * - Returns `'music'` if any musical/sheet field changed.
 * - Otherwise returns the added/modified `BookPage.id`, or for a removed page the nearest remaining
 *   `BookPage.id` (falling back to `'music'` when no art pages remain).
 */
export function changedSurface(prev: Score, next: Score): 'music' | string | null {
  if (prev === next) return null

  const musicChanged =
    prev.title !== next.title ||
    prev.preset !== next.preset ||
    prev.timeSig !== next.timeSig ||
    prev.key !== next.key ||
    prev.tempoWord !== next.tempoWord ||
    prev.bpm !== next.bpm ||
    prev.pickupTicks !== next.pickupTicks ||
    prev.verses !== next.verses ||
    prev.transpose !== next.transpose ||
    prev.showLyrics !== next.showLyrics ||
    prev.showNoteNames !== next.showNoteNames ||
    prev.showHandSigns !== next.showHandSigns ||
    prev.showPercIcons !== next.showPercIcons ||
    prev.hideMelodyBadge !== next.hideMelodyBadge ||
    prev.activeMusicPageId !== next.activeMusicPageId ||
    prev.columnGrid !== next.columnGrid ||
    !sameValue(prev.lineBars, next.lineBars) ||
    !sameValue(prev.lineInstruments, next.lineInstruments) ||
    !sameValue(prev.musicPages, next.musicPages) ||
    !sameValue(prev.melody, next.melody) ||
    !sameValue(prev.extraMelodies, next.extraMelodies) ||
    !sameValue(prev.rhythm, next.rhythm) ||
    !sameValue(prev.volumes, next.volumes) ||
    !sameValue(prev.decor, next.decor)

  if (musicChanged) return 'music'

  const prevById = new Map<string, BookPage>()
  for (const p of prev.bookPages) prevById.set(p.id, p)
  const nextById = new Map<string, BookPage>()
  for (const p of next.bookPages) nextById.set(p.id, p)

  // Added page (or restored page on undo)
  for (const np of next.bookPages) {
    if (!prevById.has(np.id)) return np.id
  }

  // Modified page
  for (const np of next.bookPages) {
    const pp = prevById.get(np.id)
    if (pp && !sameValue(pp, np)) return np.id
  }

  // Removed page -> nearest remaining art page or 'music'
  for (let i = 0; i < prev.bookPages.length; i++) {
    const pp = prev.bookPages[i] as BookPage
    if (!nextById.has(pp.id)) {
      if (next.bookPages.length === 0) return 'music'
      const nearest = next.bookPages[Math.min(i, next.bookPages.length - 1)]
      return nearest ? nearest.id : 'music'
    }
  }

  // Reordered pages (fallback)
  for (let i = 0; i < next.bookPages.length; i++) {
    if (prev.bookPages[i]?.id !== next.bookPages[i]?.id) {
      return (next.bookPages[i] as BookPage).id
    }
  }

  return null
}
