import {
  barCapacity,
  isScoreDuration,
  MAX_SCORE_BARS,
  type Score,
  type ScoreNote,
} from '@vonhac/contracts'
import { addBar, normalize, type ScoreResult } from './edit'
import { barCount, hasPickup, melodyTrackBars, ticksUsed } from './model'

/**
 * Musical 2-bar melody "Lego blocks" for elementary creative composition (Ring 0 pure).
 * Written as natural MIDI pitches in C4..G5 (60..79) in base 2/4 (8 sixteenths per bar);
 * `adaptMotifBar` scales/extends each bar cleanly to 2/4, 3/4, or 4/4.
 */

export type MotifId =
  | 'buoc-len'
  | 'nhay-coc'
  | 'du-dua'
  | 'chim-hot'
  | 'song-vo'
  | 'khuc-vui'
  | 'tieng-chuong'
  | 'ket-em'

export interface Motif {
  id: MotifId
  /** Vietnamese display name. */
  name: string
  /** Short Vietnamese mood/description cue. */
  mood: string
  /** Two 2/4 bars (8 sixteenths each) of natural pitches. */
  bars: readonly [readonly ScoreNote[], readonly ScoreNote[]]
}

const n = (p: number, d: number): ScoreNote => ({ p, d })

export const MOTIFS: readonly Motif[] = [
  {
    id: 'buoc-len',
    name: 'Bước lên',
    mood: 'Đi lên tươi sáng',
    bars: [
      [n(60, 2), n(62, 2), n(64, 2), n(65, 2)],
      [n(67, 4), n(67, 4)],
    ],
  },
  {
    id: 'nhay-coc',
    name: 'Nhảy cóc',
    mood: 'Tinh nghịch',
    bars: [
      [n(60, 4), n(64, 4)],
      [n(67, 2), n(64, 2), n(72, 4)],
    ],
  },
  {
    id: 'du-dua',
    name: 'Đu đưa',
    mood: 'Nhẹ nhàng',
    bars: [
      [n(64, 4), n(67, 4)],
      [n(64, 4), n(62, 4)],
    ],
  },
  {
    id: 'chim-hot',
    name: 'Chim hót',
    mood: 'Ríu rít',
    bars: [
      [n(67, 2), n(69, 2), n(67, 2), n(64, 2)],
      [n(67, 2), n(72, 2), n(69, 4)],
    ],
  },
  {
    id: 'song-vo',
    name: 'Sóng vỗ',
    mood: 'Uyển chuyển',
    bars: [
      [n(60, 2), n(64, 2), n(67, 2), n(64, 2)],
      [n(62, 2), n(65, 2), n(69, 2), n(67, 2)],
    ],
  },
  {
    id: 'khuc-vui',
    name: 'Khúc vui',
    mood: 'Rộn ràng',
    bars: [
      [n(67, 2), n(67, 2), n(69, 2), n(67, 2)],
      [n(64, 4), n(60, 4)],
    ],
  },
  {
    id: 'tieng-chuong',
    name: 'Tiếng chuông',
    mood: 'Trong trẻo',
    bars: [
      [n(72, 4), n(67, 4)],
      [n(64, 4), n(60, 4)],
    ],
  },
  {
    id: 'ket-em',
    name: 'Kết êm',
    mood: 'Dịu dàng khép câu',
    bars: [[n(65, 2), n(64, 2), n(62, 4)], [n(60, 8)]],
  },
]

export function getMotif(motifId: MotifId): Motif {
  const found = MOTIFS.find((m) => m.id === motifId)
  if (!found) throw new Error(`Unknown motif: ${motifId}`)
  return found
}

/**
 * Adapt an 8-tick base motif bar cleanly to a target bar capacity (`cap`: 8 for 2/4, 12 for 3/4,
 * 16 for 4/4). Never overflows `cap` and only emits valid `SCORE_DURATIONS`.
 */
export function adaptMotifBar(notes: readonly ScoreNote[], cap: number): ScoreNote[] {
  const base = ticksUsed(notes)
  if (cap === base) return notes.map((it) => ({ ...it }))

  // 4/4 (16 ticks): double every duration (2->4, 4->8, 8->16) to keep rhythmic feel exact.
  if (cap === base * 2 && notes.every((it) => isScoreDuration(it.d * 2))) {
    return notes.map((it) => ({ ...it, d: it.d * 2 }))
  }

  // 3/4 (12 ticks) or other larger capacity: musically sustain the ending note or add a beat.
  if (cap > base) {
    const out = notes.map((it) => ({ ...it }))
    let rem = cap - base
    const last = out[out.length - 1]
    if (last && isScoreDuration(last.d + rem)) {
      last.d += rem
      return out
    }
    const padPitch = last?.p ?? 60
    while (rem > 0) {
      const d = [16, 12, 8, 6, 4, 3, 2, 1].find((x) => x <= rem) as number
      out.push({ p: padPitch, d })
      rem -= d
    }
    return out
  }

  // Smaller capacity fallback: keep as many notes as fit without overflowing.
  const out: ScoreNote[] = []
  let used = 0
  for (const it of notes) {
    if (used + it.d <= cap) {
      out.push({ ...it })
      used += it.d
    } else {
      const rem = cap - used
      const d = [16, 12, 8, 6, 4, 3, 2, 1].find((x) => x <= rem)
      if (d) out.push({ p: it.p, d })
      break
    }
  }
  return out
}

const normalBarCount = (s: Score) => barCount(s) - (hasPickup(s) ? 1 : 0)

/** Find the best target bar index for a 2-bar motif on `trackId` when `startBar` is not given. */
function findMotifSlot(s: Score, trackId: 'melody' | string = 'melody'): number {
  const first = hasPickup(s) ? 1 : 0
  const total = barCount(s)
  const trackBars = melodyTrackBars(s, trackId) ?? s.melody.bars
  // Prefer the first pair of consecutive empty bars.
  for (let b = first; b + 1 < total; b++) {
    if ((trackBars[b]?.length ?? 0) === 0 && (trackBars[b + 1]?.length ?? 0) === 0) {
      return b
    }
  }
  // Only reuse a single empty bar if it is the trailing bar (pairs with 1 appended bar without overwriting).
  if (total - 1 >= first && (trackBars[total - 1]?.length ?? 0) === 0) {
    return total - 1
  }
  // Otherwise append 2 fresh bars at the end so existing notes are never overwritten.
  return total
}

/**
 * Insert a 2-bar melody motif into the score on `trackId` (default `'melody'`) at `startBar`
 * (or the first empty bar pair if omitted). Automatically appends bars (up to `MAX_SCORE_BARS`)
 * when placing at the end of the score. Pure; returns `ScoreResult`.
 */
export function insertMotif(
  score: Score,
  motifId: MotifId,
  startBar?: number,
  trackId: 'melody' | string = 'melody',
): ScoreResult {
  const motif = MOTIFS.find((m) => m.id === motifId)
  if (!motif) return { ok: false, reason: 'invalid' }
  if (!melodyTrackBars(score, trackId)) return { ok: false, reason: 'not-found' }

  const minBar = hasPickup(score) ? 1 : 0
  const target = startBar ?? findMotifSlot(score, trackId)

  if (startBar !== undefined) {
    if (!Number.isInteger(startBar) || startBar < minBar) return { ok: false, reason: 'invalid' }
    if (startBar >= barCount(score)) return { ok: false, reason: 'not-found' }
  }

  let cur = score
  const needed = target + 2 - barCount(cur)
  if (needed > 0) {
    if (normalBarCount(cur) + needed > MAX_SCORE_BARS) return { ok: false, reason: 'limit' }
    for (let i = 0; i < needed; i++) {
      const added = addBar(cur)
      if (!added.ok) return added
      cur = added.score
    }
  }

  const cap = barCapacity(cur.timeSig)
  const barA = adaptMotifBar(motif.bars[0], cap)
  const barB = adaptMotifBar(motif.bars[1], cap)
  if (trackId === 'melody') {
    const bars = cur.melody.bars.map((b, i) => (i === target ? barA : i === target + 1 ? barB : b))
    return {
      ok: true,
      score: normalize({
        ...cur,
        melody: { ...cur.melody, bars },
      }),
    }
  }
  return {
    ok: true,
    score: normalize({
      ...cur,
      extraMelodies: cur.extraMelodies.map((m) =>
        m.id === trackId
          ? {
              ...m,
              bars: m.bars.map((b, i) => (i === target ? barA : i === target + 1 ? barB : b)),
            }
          : m,
      ),
    }),
  }
}
