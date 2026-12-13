import type { MelodyInstrument, PercId, Score } from '@vonhac/contracts'
import type { IconName } from '@/shared/ui'

/** Friendly Vietnamese metadata for the band's melodic & percussion instruments (zero DAW jargon). */

export interface MelodyMeta {
  id: MelodyInstrument
  name: string
  shortName: string
  icon: IconName
  /** Instrument family color accent for the lane's left pill. */
  accent: string
}

export interface PercMeta {
  id: PercId
  name: string
  shortName: string
  icon: IconName
}

export const MELODY_INSTRUMENTS: readonly MelodyMeta[] = [
  { id: 'piano', name: 'Đàn piano', shortName: 'Piano', icon: 'dan', accent: '#e0961e' },
  { id: 'sao', name: 'Sáo trúc', shortName: 'Sáo', icon: 'sao-truc', accent: '#2e8b57' },
  { id: 'xylophone', name: 'Mộc cầm', shortName: 'Mộc cầm', icon: 'moc-cam', accent: '#0097a7' },
  { id: 'dan-bau', name: 'Đàn bầu', shortName: 'Đàn bầu', icon: 'dan-bau', accent: '#d45b3e' },
]

export const PERC_INSTRUMENTS: readonly PercMeta[] = [
  { id: 'trong', name: 'Trống', shortName: 'Trống', icon: 'trong' },
  { id: 'thanh-phach', name: 'Thanh phách', shortName: 'Phách', icon: 'thanh-phach' },
  { id: 'song-loan', name: 'Song loan', shortName: 'Song loan', icon: 'song-loan' },
  { id: 'triangle', name: 'Tam giác', shortName: 'Tam giác', icon: 'triangle' },
  { id: 'tambourine', name: 'Trống lắc', shortName: 'Trống lắc', icon: 'tambourine' },
  { id: 'vo-tay', name: 'Vỗ tay', shortName: 'Vỗ tay', icon: 'vo-tay' },
  { id: 'giam-chan', name: 'Giậm chân', shortName: 'Giậm chân', icon: 'giam-chan' },
]

const MELODY_BY_ID = new Map(MELODY_INSTRUMENTS.map((m) => [m.id, m]))
const PERC_BY_ID = new Map(PERC_INSTRUMENTS.map((p) => [p.id, p]))

export function melodyMeta(id: MelodyInstrument): MelodyMeta {
  return MELODY_BY_ID.get(id) ?? (MELODY_INSTRUMENTS[0] as MelodyMeta)
}

export function percMeta(id: PercId): PercMeta {
  return PERC_BY_ID.get(id) ?? (PERC_INSTRUMENTS[0] as PercMeta)
}

export function trackMelodyInstrument(score: Score, trackId: string): MelodyInstrument {
  if (trackId === 'melody') return score.melody.instrument
  return score.extraMelodies.find((m) => m.id === trackId)?.instrument ?? score.melody.instrument
}

export const KEY_LABELS: Record<Score['key'], string> = {
  C: 'Đô trưởng',
  G: 'Son trưởng',
  F: 'Pha trưởng',
  D: 'Rê trưởng',
}
