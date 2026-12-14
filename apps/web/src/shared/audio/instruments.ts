import type { InstrumentId } from '@vonhac/contracts'
import type { TimbreId } from './engine'
import type { PercId } from './percussion'

/** Instruments the child can pick: picker icon and spoken label. */
export const INSTRUMENTS: { value: InstrumentId; icon: string; label: string }[] = [
  { value: 'piano', icon: '🎹', label: 'Đàn piano' },
  { value: 'musicbox', icon: '🎁', label: 'Hộp nhạc' },
  { value: 'xylophone', icon: '🥁', label: 'Đàn gõ' },
  { value: 'flute', icon: '🪈', label: 'Sáo' },
]

/** Melody timbres of the classroom band (playback only). */
export const MELODY_TIMBRES: { value: TimbreId; icon: string; label: string }[] = [
  { value: 'piano', icon: '🎹', label: 'Đàn piano' },
  { value: 'sao', icon: '🪈', label: 'Sáo' },
  { value: 'xylophone', icon: '🎼', label: 'Mộc cầm' },
  { value: 'dan-bau', icon: '🎸', label: 'Đàn bầu' },
]

/** Percussion instruments of the classroom band. */
export const PERCUSSION: { value: PercId; icon: string; label: string }[] = [
  { value: 'trong', icon: '🥁', label: 'Trống nhỏ' },
  { value: 'thanh-phach', icon: '🪵', label: 'Thanh phách' },
  { value: 'song-loan', icon: '🔔', label: 'Song loan' },
  { value: 'triangle', icon: '🔺', label: 'Trai-en-gô' },
  { value: 'tambourine', icon: '🪘', label: 'Tem-bơ-rin' },
  { value: 'maracas', icon: '🪇', label: 'Ma-ra-cát' },
  { value: 'vo-tay', icon: '👏', label: 'Vỗ tay' },
  { value: 'giam-chan', icon: '👣', label: 'Giậm chân' },
]
