import {
  DEFAULT_SCORE_BPM,
  defaultScoreDecor,
  INSTRUMENT_DRAFT_KEY,
  type KeySig,
  type MelodyInstrument,
  parseStoredScore,
  type Score,
  type ScoreTimeSig,
  toStoredScore,
} from '@vonhac/contracts'
import { newScoreFromPreset, normalize, prepareScoreForInstrumentDraft } from '@vonhac/core'

export interface DraftKV {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface FreshDraftOptions {
  timeSig?: ScoreTimeSig
  key?: KeySig
  bpm?: number
  instrument?: MelodyInstrument
}

export const DEFAULT_DRAFT_TITLE = 'Bản nháp đàn'

/**
 * Create a clean 4-bar 2/4 C-major playground draft (`Score v5`, `pickupTicks: 0`,
 * 1 default `'trong'` rhythm row, empty `bookPages` and default `decor`).
 */
export function createFreshDraftScore(opts: FreshDraftOptions = {}): Score {
  const base = newScoreFromPreset('lop1', {
    title: DEFAULT_DRAFT_TITLE,
    timeSig: opts.timeSig ?? '2/4',
    key: opts.key ?? 'C',
    bars: 4,
    bpm: opts.bpm ?? DEFAULT_SCORE_BPM,
    rhythmRows: 1,
    showLyrics: false,
    showNoteNames: true,
    decorTheme: 'meadow',
  })
  return {
    ...base,
    pickupTicks: 0,
    melody: {
      ...base.melody,
      instrument: opts.instrument ?? 'piano',
    },
    decor: defaultScoreDecor('meadow'),
    bookPages: [],
  }
}

/**
 * Enforce instrument-draft invariants on any score entering the draft store:
 * - Always `pickupTicks: 0` (M5)
 * - Always empty `bookPages` and default `decor` (so draft storage never doubles quota)
 * - At least 1 bar across all tracks
 */
export function sanitizeDraftScore(score: Score): Score {
  if (
    score.pickupTicks > 0 ||
    score.bookPages.length > 0 ||
    score.decor.strokes.length > 0 ||
    score.decor.stickers.length > 0
  ) {
    return prepareScoreForInstrumentDraft(score)
  }
  if (score.melody.bars.length === 0) {
    return createFreshDraftScore({
      timeSig: score.timeSig,
      key: score.key,
      bpm: score.bpm,
      instrument: score.melody.instrument,
    })
  }
  return normalize(score)
}

export interface ReadDraftResult {
  score: Score
  /** True when an existing stored value was corrupt/unreadable and had to be replaced with a clean draft. */
  recovered: boolean
}

/**
 * Read the isolated instrument draft from `INSTRUMENT_DRAFT_KEY` (`'vonhac:dan:nhap:v1'`).
 * Never throws and never touches `SCORE_LIBRARY_KEY` or `vonhac:bai:*`.
 */
export function readInstrumentDraft(kv: DraftKV): ReadDraftResult {
  let raw: string | null = null
  try {
    raw = kv.getItem(INSTRUMENT_DRAFT_KEY)
  } catch {
    return { score: createFreshDraftScore(), recovered: false }
  }
  if (raw === null) {
    return { score: createFreshDraftScore(), recovered: false }
  }
  try {
    const parsed = parseStoredScore(JSON.parse(raw))
    if (parsed.ok) {
      return { score: sanitizeDraftScore(parsed.score), recovered: false }
    }
    return { score: createFreshDraftScore(), recovered: true }
  } catch {
    return { score: createFreshDraftScore(), recovered: true }
  }
}

/** Write the instrument draft to `INSTRUMENT_DRAFT_KEY` (`'vonhac:dan:nhap:v1'`). Never throws. */
export function writeInstrumentDraft(kv: DraftKV, score: Score): boolean {
  try {
    const safe = sanitizeDraftScore(score)
    kv.setItem(INSTRUMENT_DRAFT_KEY, JSON.stringify(toStoredScore(safe)))
    return true
  } catch {
    return false
  }
}

export function removeInstrumentDraft(kv: DraftKV): void {
  try {
    kv.removeItem(INSTRUMENT_DRAFT_KEY)
  } catch {
    /* ignore storage errors */
  }
}
