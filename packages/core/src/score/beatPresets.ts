import {
  DEFAULT_VOLUME,
  type PercId,
  type RhythmHit,
  type RhythmRow,
  type Score,
  type ScoreTimeSig,
} from '@vonhac/contracts'
import { barCount, hasPickup } from './model'

/**
 * Curated 1-tap rhythm accompaniment presets for elementary creative studio (Ring 0 pure).
 * Each preset provides musical patterns adapted to every supported time signature (2/4, 3/4, 4/4).
 */

export type BeatPresetId =
  | 'vui-tuoi'
  | 'hanh-khuc'
  | 'vo-tay'
  | 'dieu-nhay-34'
  | 'dan-ca-44'
  | 'trong-hoi'

export interface BeatPresetRowSpec {
  instrument: PercId
  /** One-bar pattern per time signature (each fills the bar exactly). */
  patterns: Record<ScoreTimeSig, readonly RhythmHit[]>
}

export interface BeatPreset {
  id: BeatPresetId
  /** Vietnamese display name for kids & teachers. */
  name: string
  /** Short Vietnamese subtitle describing the feel. */
  subtitle: string
  /** Primary percussion icon to represent this beat preset. */
  icon: PercId
  /** Natural/recommended time signature for this groove. */
  timeSig: ScoreTimeSig
  /** Suggested BPM for this groove. */
  recommendedBpm: number
  rows: readonly BeatPresetRowSpec[]
}

const hit = (d: number): RhythmHit => ({ d })
const rest = (d: number): RhythmHit => ({ d, rest: true })

export const BEAT_PRESETS: readonly BeatPreset[] = [
  {
    id: 'vui-tuoi',
    name: 'Vui tươi',
    subtitle: 'Trống + thanh phách rộn ràng',
    icon: 'trong',
    timeSig: '2/4',
    recommendedBpm: 100,
    rows: [
      {
        instrument: 'trong',
        patterns: {
          '2/4': [hit(4), rest(4)],
          '3/4': [hit(4), rest(4), rest(4)],
          '4/4': [hit(4), rest(4), hit(4), rest(4)],
        },
      },
      {
        instrument: 'thanh-phach',
        patterns: {
          '2/4': [rest(4), hit(2), hit(2)],
          '3/4': [rest(4), hit(4), hit(4)],
          '4/4': [rest(4), hit(4), rest(4), hit(2), hit(2)],
        },
      },
    ],
  },
  {
    id: 'hanh-khuc',
    name: 'Hành khúc',
    subtitle: 'Nhịp bước đều khoẻ khoắn',
    icon: 'trong',
    timeSig: '2/4',
    recommendedBpm: 108,
    rows: [
      {
        instrument: 'trong',
        patterns: {
          '2/4': [hit(4), hit(4)],
          '3/4': [hit(4), hit(4), hit(4)],
          '4/4': [hit(4), hit(4), hit(4), hit(4)],
        },
      },
      {
        instrument: 'tambourine',
        patterns: {
          '2/4': [hit(2), hit(2), hit(4)],
          '3/4': [hit(4), hit(2), hit(2), hit(4)],
          '4/4': [hit(4), hit(2), hit(2), hit(4), hit(4)],
        },
      },
    ],
  },
  {
    id: 'vo-tay',
    name: 'Vỗ tay lớp học',
    subtitle: 'Giậm chân – vỗ tay vui nhộn',
    icon: 'vo-tay',
    timeSig: '2/4',
    recommendedBpm: 96,
    rows: [
      {
        instrument: 'giam-chan',
        patterns: {
          '2/4': [hit(4), rest(4)],
          '3/4': [hit(4), rest(4), rest(4)],
          '4/4': [hit(4), rest(4), hit(4), rest(4)],
        },
      },
      {
        instrument: 'vo-tay',
        patterns: {
          '2/4': [rest(4), hit(4)],
          '3/4': [rest(4), hit(4), hit(4)],
          '4/4': [rest(4), hit(4), rest(4), hit(4)],
        },
      },
    ],
  },
  {
    id: 'dieu-nhay-34',
    name: 'Điệu nhảy 3/4',
    subtitle: 'Nhịp van uyển chuyển với tam giác',
    icon: 'triangle',
    timeSig: '3/4',
    recommendedBpm: 104,
    rows: [
      {
        instrument: 'trong',
        patterns: {
          '2/4': [hit(4), rest(4)],
          '3/4': [hit(4), rest(4), rest(4)],
          '4/4': [hit(4), rest(4), rest(4), rest(4)],
        },
      },
      {
        instrument: 'triangle',
        patterns: {
          '2/4': [rest(4), hit(4)],
          '3/4': [rest(4), hit(4), hit(4)],
          '4/4': [rest(4), hit(4), hit(4), hit(4)],
        },
      },
    ],
  },
  {
    id: 'dan-ca-44',
    name: 'Dân ca 4/4',
    subtitle: 'Song loan + thanh phách êm ái',
    icon: 'song-loan',
    timeSig: '4/4',
    recommendedBpm: 88,
    rows: [
      {
        instrument: 'song-loan',
        patterns: {
          '2/4': [hit(4), rest(4)],
          '3/4': [hit(4), rest(4), hit(4)],
          '4/4': [hit(4), rest(4), hit(4), rest(4)],
        },
      },
      {
        instrument: 'thanh-phach',
        patterns: {
          '2/4': [hit(2), hit(2), hit(4)],
          '3/4': [rest(4), hit(2), hit(2), hit(4)],
          '4/4': [rest(4), hit(2), hit(2), rest(4), hit(4)],
        },
      },
    ],
  },
  {
    id: 'trong-hoi',
    name: 'Trống hội',
    subtitle: 'Tam tấu trống – song loan – trống lắc',
    icon: 'trong',
    timeSig: '2/4',
    recommendedBpm: 112,
    rows: [
      {
        instrument: 'trong',
        patterns: {
          '2/4': [hit(2), hit(2), hit(4)],
          '3/4': [hit(2), hit(2), hit(4), hit(4)],
          '4/4': [hit(2), hit(2), hit(4), hit(2), hit(2), hit(4)],
        },
      },
      {
        instrument: 'song-loan',
        patterns: {
          '2/4': [rest(4), hit(4)],
          '3/4': [rest(4), hit(4), rest(4)],
          '4/4': [rest(4), hit(4), rest(4), hit(4)],
        },
      },
      {
        instrument: 'tambourine',
        patterns: {
          '2/4': [hit(4), hit(2), hit(2)],
          '3/4': [hit(4), hit(4), hit(2), hit(2)],
          '4/4': [hit(4), hit(2), hit(2), hit(4), hit(2), hit(2)],
        },
      },
    ],
  },
]

export function getBeatPreset(presetId: BeatPresetId): BeatPreset {
  const found = BEAT_PRESETS.find((p) => p.id === presetId)
  if (!found) throw new Error(`Unknown beat preset: ${presetId}`)
  return found
}

/**
 * Apply a 1-tap rhythm accompaniment preset to a score, replacing its rhythm rows with patterns
 * matching the score's `barCount` and `timeSig`. Any pickup bar (bar 0) is left empty so it never
 * overflows `pickupTicks`. Pure.
 */
export function applyBeatPreset(score: Score, presetId: BeatPresetId): Score {
  const preset = getBeatPreset(presetId)
  const total = barCount(score)
  const pickup = hasPickup(score)
  const rows: Record<string, number> = {}
  const usedIds = new Set<string>()
  for (const m of score.extraMelodies) {
    usedIds.add(m.id)
    rows[m.id] = score.volumes.rows[m.id] ?? DEFAULT_VOLUME
  }
  let nextNum = 1
  const rhythm: RhythmRow[] = preset.rows.map((spec) => {
    while (usedIds.has(`r${nextNum}`)) nextNum++
    const id = `r${nextNum++}`
    usedIds.add(id)
    const pattern = spec.patterns[score.timeSig]
    rows[id] = score.volumes.rows[id] ?? DEFAULT_VOLUME
    const bars: RhythmHit[][] = Array.from({ length: total }, (_, b) =>
      pickup && b === 0 ? [] : pattern.map((h) => ({ ...h })),
    )
    return { id, instrument: spec.instrument, bars }
  })
  return {
    ...score,
    rhythm,
    volumes: { ...score.volumes, rows },
  }
}
