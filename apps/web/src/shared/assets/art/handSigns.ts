/**
 * Official 7 Vietnamese Elementary Music Textbook (CT GDPT 2018, SGK p.22) Kodály / Curwen Hand Signs:
 * Đô (fist) · Rê (42° upward palm) · Mi (flat horizontal palm down) · Pha (thumb pointing down) ·
 * Son (open palm facing inward) · La (arched drooping hand) · Si (index finger pointing diagonally up).
 *
 * Illustrated warm-skin transparent WebP assets (~21 KB total, 100% offline-inlined by Vite).
 */
import handDoUrl from './hands/hand-do.webp'
import handLaUrl from './hands/hand-la.webp'
import handMiUrl from './hands/hand-mi.webp'
import handPhaUrl from './hands/hand-pha.webp'
import handReUrl from './hands/hand-re.webp'
import handSiUrl from './hands/hand-si.webp'
import handSonUrl from './hands/hand-son.webp'

export type SolfegeStepIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6
export type HandSignStickerKind =
  | 'hand-do'
  | 'hand-re'
  | 'hand-mi'
  | 'hand-pha'
  | 'hand-son'
  | 'hand-la'
  | 'hand-si'

export interface KodalyHandSpec {
  step: SolfegeStepIndex
  stickerKind: HandSignStickerKind
  name: 'Đô' | 'Rê' | 'Mi' | 'Pha' | 'Son' | 'La' | 'Si'
  accent: string
  softFill: string
  /** Retina transparent WebP illustration (144x112, 100% offline-bundled). */
  imgUrl: string
}

export const KODALY_HAND_SPECS: readonly KodalyHandSpec[] = [
  {
    step: 0,
    stickerKind: 'hand-do',
    name: 'Đô',
    accent: '#e53935',
    softFill: '#fee2e2',
    imgUrl: handDoUrl,
  },
  {
    step: 1,
    stickerKind: 'hand-re',
    name: 'Rê',
    accent: '#ea580c',
    softFill: '#ffedd5',
    imgUrl: handReUrl,
  },
  {
    step: 2,
    stickerKind: 'hand-mi',
    name: 'Mi',
    accent: '#d97706',
    softFill: '#fef3c7',
    imgUrl: handMiUrl,
  },
  {
    step: 3,
    stickerKind: 'hand-pha',
    name: 'Pha',
    accent: '#16a34a',
    softFill: '#dcfce7',
    imgUrl: handPhaUrl,
  },
  {
    step: 4,
    stickerKind: 'hand-son',
    name: 'Son',
    accent: '#0891b2',
    softFill: '#cffafe',
    imgUrl: handSonUrl,
  },
  {
    step: 5,
    stickerKind: 'hand-la',
    name: 'La',
    accent: '#2563eb',
    softFill: '#dbeafe',
    imgUrl: handLaUrl,
  },
  {
    step: 6,
    stickerKind: 'hand-si',
    name: 'Si',
    accent: '#7c3aed',
    softFill: '#ede9fe',
    imgUrl: handSiUrl,
  },
]

const PITCH_CLASS_TO_STEP: Readonly<Record<number, SolfegeStepIndex>> = {
  0: 0, // C -> Đô
  1: 0,
  2: 1, // D -> Rê
  3: 1,
  4: 2, // E -> Mi
  5: 3, // F -> Pha
  6: 3,
  7: 4, // G -> Son
  8: 4,
  9: 5, // A -> La
  10: 5,
  11: 6, // B -> Si
}

/** Map a written MIDI pitch (e.g. 60 = C4) to its Kodály Solfège hand sign specification. */
export function kodalyHandForMidi(midi: number): KodalyHandSpec {
  const pc = ((Math.round(midi) % 12) + 12) % 12
  const step = PITCH_CLASS_TO_STEP[pc] ?? 0
  return KODALY_HAND_SPECS[step] as KodalyHandSpec
}

export const HAND_SIGN_STICKER_URIS: Readonly<Record<HandSignStickerKind, string>> = {
  'hand-do': handDoUrl,
  'hand-re': handReUrl,
  'hand-mi': handMiUrl,
  'hand-pha': handPhaUrl,
  'hand-son': handSonUrl,
  'hand-la': handLaUrl,
  'hand-si': handSiUrl,
}
