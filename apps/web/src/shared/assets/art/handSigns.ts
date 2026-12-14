/**
 * Official 7 Vietnamese Elementary Music Textbook (CT GDPT 2018) Kodály / Curwen Solfège Hand Signs:
 * Đô (fist) · Rê (45° upward palm) · Mi (flat horizontal palm down) · Pha (thumb pointing down) ·
 * Son (open palm facing inward) · La (curved hanging hand) · Si (index finger pointing diagonally up).
 *
 * Pure vector paths & self-contained inline SVG data URIs (0 KB external assets, crisp at any zoom).
 */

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
  /** Inner SVG markup inside `viewBox="0 0 48 40"`. */
  svgInner: string
}

const SKIN = '#fbd3b4'
const SKIN_SHADE = '#f3b78c'
const INK = '#4a2c18'

export const KODALY_HAND_SPECS: readonly KodalyHandSpec[] = [
  {
    step: 0,
    stickerKind: 'hand-do',
    name: 'Đô',
    accent: '#e53935',
    softFill: '#fee2e2',
    // Đô: Firm horizontal closed fist, thumb resting horizontally across curled fingers
    svgInner: `
      <path d="M5 17h7v10H5a2.5 2.5 0 0 1-2.5-2.5v-5A2.5 2.5 0 0 1 5 17z" fill="#e53935"/>
      <path d="M11 15.5c2-2.2 6-3 12-3 6.5 0 12.5 1.8 14.5 5.2 1.7 2.9 1.2 7.5-1.6 9.8-2.4 2-6.8 2.8-12.4 2.8-6.2 0-10.5-1.5-12.5-3.8V15.5z" fill="${SKIN}" stroke="${INK}" stroke-width="1.65" stroke-linejoin="round"/>
      <path d="M16 20.5c4.5-.8 11.5-.6 16.5 1.2c1.8.6 2.6 2.1 1.8 3.4-.8 1.2-3 1.6-5.8 1.2-4.2-.6-8.5-.8-12.5-.6" fill="${SKIN_SHADE}" stroke="${INK}" stroke-width="1.45" stroke-linecap="round"/>
      <path d="M21 13.2v5.5M26.5 13.4v5.8M32 14.5v5.5" stroke="${INK}" stroke-width="1.3" stroke-linecap="round" opacity="0.72"/>
    `,
  },
  {
    step: 1,
    stickerKind: 'hand-re',
    name: 'Rê',
    accent: '#ea580c',
    softFill: '#ffedd5',
    // Rê: Straight flat hand angled upward ~42° toward upper-right
    svgInner: `
      <path d="M6 27.5l5.2-4.2 5.4 6.6-5.2 4.2a2.4 2.4 0 0 1-3.4-.4l-2.4-2.9a2.4 2.4 0 0 1 .4-3.3z" fill="#ea580c"/>
      <path d="M10.8 23.6L33.5 6.8c1.9-1.4 4.4-.9 5.3.9.8 1.6.1 3.7-1.7 5.1L19.6 27.4c-2.2 1.8-5.1 2.5-7.4 1.6l-1.4-5.4z" fill="${SKIN}" stroke="${INK}" stroke-width="1.65" stroke-linejoin="round"/>
      <path d="M17.5 21.5l13.2-10.2M20.5 24.2l14.5-11.2" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>
      <path d="M15.8 19.6l7.8-4.5c1.5-.8 3 .1 2.8 1.6-.2 1.2-1.3 2.2-3 3.2l-5.8 3.4" fill="${SKIN_SHADE}" stroke="${INK}" stroke-width="1.35" stroke-linecap="round"/>
    `,
  },
  {
    step: 2,
    stickerKind: 'hand-mi',
    name: 'Mi',
    accent: '#d97706',
    softFill: '#fef3c7',
    // Mi: Flat level horizontal hand, palm facing down
    svgInner: `
      <path d="M4.5 17h6.8v9H4.5A2.2 2.2 0 0 1 2.3 23.8v-4.6A2.2 2.2 0 0 1 4.5 17z" fill="#f59e0b"/>
      <path d="M10.8 16.8c4.5-1.2 10.5-1.5 25.5-1.1 3 .1 5.2 1.5 5.2 3.3 0 1.9-2.2 3.3-5.4 3.6l-17.8.8c-2.8.2-5.4.9-7.5 1.8v-8.4z" fill="${SKIN}" stroke="${INK}" stroke-width="1.65" stroke-linejoin="round"/>
      <path d="M15.5 23.6c3.8.2 9.2.2 13.8-.4 1.9-.2 3.2.7 3 2-.2 1.2-1.8 2-4.2 2.1-5.4.2-10.4-.3-14.6-1.5" fill="${SKIN_SHADE}" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M23 18.8h14.5" stroke="${INK}" stroke-width="1.15" stroke-linecap="round" opacity="0.58"/>
    `,
  },
  {
    step: 3,
    stickerKind: 'hand-pha',
    name: 'Pha',
    accent: '#16a34a',
    softFill: '#dcfce7',
    // Pha: Closed fist with thumb pointing straight DOWNWARD
    svgInner: `
      <path d="M5 11.5h6.8v9.5H5a2.3 2.3 0 0 1-2.3-2.3v-4.9A2.3 2.3 0 0 1 5 11.5z" fill="#16a34a"/>
      <path d="M11.2 10.8c3-1.8 8.2-2.4 14.2-1.8 6.4.6 10.8 3.2 11.4 7.4.6 4-2.2 7.5-7.4 8.4-3.8.7-7.2.4-9.8-.4l-1.6 9.2c-.4 2.2-2.1 3.5-3.8 3.1-1.7-.4-2.6-2.2-2.3-4.6l.9-8.8c-.8-.6-1.3-1.3-1.6-2.1V10.8z" fill="${SKIN}" stroke="${INK}" stroke-width="1.65" stroke-linejoin="round"/>
      <path d="M23.5 17.5c3.5.4 7.2.1 9.8-1.2M24.5 21.2c3 .3 6.2 0 8.5-1.1" stroke="${INK}" stroke-width="1.25" stroke-linecap="round" opacity="0.68"/>
    `,
  },
  {
    step: 4,
    stickerKind: 'hand-son',
    name: 'Son',
    accent: '#0891b2',
    softFill: '#cffafe',
    // Son: Flat vertical open hand, fingers together horizontal, palm facing inward
    svgInner: `
      <path d="M4.5 15.5h6.5v11.5H4.5a2.3 2.3 0 0 1-2.3-2.3v-6.9a2.3 2.3 0 0 1 2.3-2.3z" fill="#0891b2"/>
      <path d="M10.8 15.2l7.2-5.2c1.6-1.2 3.5-.8 4.1.6.5 1.2-.2 2.7-1.8 3.9l-2.1 1.5h17.4c2.4 0 4.2 1.1 4.2 2.5 0 .9-.6 1.6-1.6 2 1.4.4 2.2 1.2 2.2 2.2 0 1.1-.9 2-2.3 2.3.9.4 1.5 1.1 1.5 2 0 1.2-1.2 2.2-3.1 2.3-.3 1.2-1.6 2-3.5 2H16.2c-2.6 0-4.4-.8-5.4-2.3V15.2z" fill="${SKIN}" stroke="${INK}" stroke-width="1.55" stroke-linejoin="round"/>
      <path d="M23.5 19.6h13.8M23.5 23.6h14.2M23.2 27.4h12.2" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" opacity="0.68"/>
      <path d="M17.2 18.8c1.6 2.2 1.8 5.4.6 8.2" stroke="${SKIN_SHADE}" stroke-width="1.6" stroke-linecap="round"/>
    `,
  },
  {
    step: 5,
    stickerKind: 'hand-la',
    name: 'La',
    accent: '#2563eb',
    softFill: '#dbeafe',
    // La: Arched wrist with relaxed curved fingers hanging downward like a bell
    svgInner: `
      <path d="M4.5 12h6.8v9H4.5a2.2 2.2 0 0 1-2.2-2.2v-4.6A2.2 2.2 0 0 1 4.5 12z" fill="#2563eb"/>
      <path d="M11 11.8c5.5-2.6 13.5-2.8 19.8-.2 5.2 2.1 8.4 6.6 8.8 12.8.3 3.8-1.4 6.4-3.4 6.2-1.8-.2-2.7-2.2-3.1-5.6-.4-3.4-2-5.4-4.8-5.8-1.8-.3-3.4.5-4.4 2.5l-2.2 4.8c-1 2.1-2.6 3-4.1 2.3-1.4-.6-1.8-2.4-.9-4.7l1.6-3.8c-2.6-.3-5.1-.1-7.3.8v-9.3z" fill="${SKIN}" stroke="${INK}" stroke-width="1.65" stroke-linejoin="round"/>
      <path d="M31.5 18.2c1.8 2.4 2.6 5.8 2.6 9.5M27.2 17.5c1.6 2.4 2.2 5.4 2 8.8" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>
    `,
  },
  {
    step: 6,
    stickerKind: 'hand-si',
    name: 'Si',
    accent: '#7c3aed',
    softFill: '#ede9fe',
    // Si: Closed fist with index finger pointing diagonally UPWARD (~55°)
    svgInner: `
      <path d="M5.5 24.5h6.8v9.5H5.5a2.3 2.3 0 0 1-2.3-2.3v-4.9a2.3 2.3 0 0 1 2.3-2.3z" fill="#7c3aed"/>
      <path d="M11.8 24.2c1.6-2.4 4.8-4.4 8.6-5.2L30.8 5.2c1.2-1.6 3.2-2 4.5-.9 1.3 1 1.5 3 .3 4.7l-7.6 10.6c4.2 1.4 6.6 4.5 6 8.4-.6 4.2-4.4 6.8-10.4 7-5.6.2-9.6-1-11.8-3V24.2z" fill="${SKIN}" stroke="${INK}" stroke-width="1.65" stroke-linejoin="round"/>
      <path d="M19.5 23.5c3.5-.4 7.5.6 9.5 2.6-.6 2.1-3.2 3.1-6.8 2.8-2.8-.2-4.8-1-5.8-2.2" fill="${SKIN_SHADE}" stroke="${INK}" stroke-width="1.35" stroke-linecap="round"/>
      <path d="M23.5 28.8c3.2.2 6.5-.2 8.8-1.4" stroke="${INK}" stroke-width="1.2" stroke-linecap="round" opacity="0.65"/>
    `,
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

function buildHandStickerDataUri(spec: KodalyHandSpec): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 88 88" width="88" height="88">
    <rect x="6" y="6" width="76" height="76" rx="22" fill="${spec.softFill}" stroke="${spec.accent}" stroke-width="3"/>
    <g transform="translate(14 11) scale(1.25)">${spec.svgInner.replace(/\s+/g, ' ').trim()}</g>
    <rect x="20" y="59" width="48" height="19" rx="9.5" fill="${spec.accent}"/>
    <text x="44" y="72.5" text-anchor="middle" fill="#ffffff" font-family="system-ui,sans-serif" font-weight="800" font-size="12.5">${spec.name}</text>
  </svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

export const HAND_SIGN_STICKER_URIS: Readonly<Record<HandSignStickerKind, string>> = {
  'hand-do': buildHandStickerDataUri(KODALY_HAND_SPECS[0] as KodalyHandSpec),
  'hand-re': buildHandStickerDataUri(KODALY_HAND_SPECS[1] as KodalyHandSpec),
  'hand-mi': buildHandStickerDataUri(KODALY_HAND_SPECS[2] as KodalyHandSpec),
  'hand-pha': buildHandStickerDataUri(KODALY_HAND_SPECS[3] as KodalyHandSpec),
  'hand-son': buildHandStickerDataUri(KODALY_HAND_SPECS[4] as KodalyHandSpec),
  'hand-la': buildHandStickerDataUri(KODALY_HAND_SPECS[5] as KodalyHandSpec),
  'hand-si': buildHandStickerDataUri(KODALY_HAND_SPECS[6] as KodalyHandSpec),
}
