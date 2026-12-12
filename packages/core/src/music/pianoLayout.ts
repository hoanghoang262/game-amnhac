import { isBlackKey, PIANO_MAX, PIANO_MIN } from './pitch'

export interface PianoKey {
  midi: number
  black: boolean
  /** For white keys: index among white keys (0..21). For black keys: index of the white key to its left. */
  whiteIndex: number
}

export const WHITE_KEY_COUNT = 22

/** The 37 keys C3..C6 in ascending order. */
export function pianoKeys(): PianoKey[] {
  const keys: PianoKey[] = []
  let white = -1
  for (let m = PIANO_MIN; m <= PIANO_MAX; m++) {
    const black = isBlackKey(m)
    if (!black) white += 1
    keys.push({ midi: m, black, whiteIndex: white })
  }
  return keys
}
