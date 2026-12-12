/** Animal and colour catalogue of the class roster, and the deterministic avatar allocator. */

export const ANIMAL_IDS = ['meo', 'ca', 'ong', 'oc', 'chim', 'buom'] as const
export type AnimalId = (typeof ANIMAL_IDS)[number]

export const ANIMAL_LABELS: Record<AnimalId, string> = {
  meo: 'Mèo',
  ca: 'Cá',
  ong: 'Ong',
  oc: 'Ốc sên',
  chim: 'Chim',
  buom: 'Bướm',
}

/** Ring colours, index-aligned with the `--avatar-ring-N` tokens of the web app. */
export const COLOR_IDS = ['cam', 'luc', 'ngoc', 'duong', 'tim', 'hong', 'tram'] as const
export type ColorId = (typeof COLOR_IDS)[number]

export const COLOR_LABELS: Record<ColorId, string> = {
  cam: 'Cam',
  luc: 'Xanh lá',
  ngoc: 'Xanh ngọc',
  duong: 'Xanh dương',
  tim: 'Tím',
  hong: 'Hồng',
  tram: 'Chàm',
}

export interface AvatarSpec {
  animal: AnimalId
  color: ColorId
}

export const isAnimalId = (v: unknown): v is AnimalId =>
  (ANIMAL_IDS as readonly unknown[]).includes(v)
export const isColorId = (v: unknown): v is ColorId => (COLOR_IDS as readonly unknown[]).includes(v)

/** Number of distinct animal + colour pairs (6 x 7 = 42): the most students one class can hold. */
export const MAX_CLASS_SIZE = ANIMAL_IDS.length * COLOR_IDS.length

/**
 * The k-th avatar of the fixed sequence. Because 6 and 7 are coprime, `(k % 6, k % 7)` visits all
 * 42 pairs exactly once, and neighbours differ in both animal and colour.
 */
export function avatarAt(k: number): AvatarSpec {
  return {
    animal: ANIMAL_IDS[k % ANIMAL_IDS.length] as AnimalId,
    color: COLOR_IDS[k % COLOR_IDS.length] as ColorId,
  }
}

/**
 * Next unique animal + colour for a class: the first avatar of the fixed sequence that is not in
 * `taken`. Deterministic (no randomness), so the same roster always yields the same result.
 * Returns null when the class is full (42 students).
 */
export function nextAvatar(taken: readonly AvatarSpec[]): AvatarSpec | null {
  const used = new Set(taken.map((t) => `${t.animal}/${t.color}`))
  for (let k = 0; k < MAX_CLASS_SIZE; k++) {
    const a = avatarAt(k)
    if (!used.has(`${a.animal}/${a.color}`)) return a
  }
  return null
}

/** Allocate `count` avatars after `taken`; stops early (shorter result) when the class is full. */
export function allocateAvatars(taken: readonly AvatarSpec[], count: number): AvatarSpec[] {
  const all = [...taken]
  const out: AvatarSpec[] = []
  for (let i = 0; i < count; i++) {
    const a = nextAvatar(all)
    if (!a) break
    all.push(a)
    out.push(a)
  }
  return out
}

/** Stickers a teacher can give with a grade (shown as pictures on the student side). */
export const STICKER_IDS = [
  'ngoi-sao',
  'bong-hoa',
  'chim-non',
  'not-nhac',
  'cau-vong',
  'trai-tim',
] as const
export type StickerId = (typeof STICKER_IDS)[number]

export const STICKER_LABELS: Record<StickerId, string> = {
  'ngoi-sao': 'Ngôi sao',
  'bong-hoa': 'Bông hoa',
  'chim-non': 'Chim non',
  'not-nhac': 'Nốt nhạc',
  'cau-vong': 'Cầu vồng',
  'trai-tim': 'Trái tim',
}

export const isStickerId = (v: unknown): v is StickerId =>
  (STICKER_IDS as readonly unknown[]).includes(v)
