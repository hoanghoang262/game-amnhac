import { describe, expect, it } from 'vitest'
import {
  ANIMAL_IDS,
  ANIMAL_LABELS,
  type AvatarSpec,
  allocateAvatars,
  avatarAt,
  COLOR_IDS,
  COLOR_LABELS,
  MAX_CLASS_SIZE,
  nextAvatar,
} from './catalogue'
import { planRoster, splitRosterText } from './roster'
import { rng } from './testing'

const key = (a: AvatarSpec) => `${a.animal}/${a.color}`

describe('catalogue', () => {
  it('has Vietnamese labels for every id', () => {
    for (const a of ANIMAL_IDS) expect(ANIMAL_LABELS[a].length).toBeGreaterThan(0)
    for (const c of COLOR_IDS) expect(COLOR_LABELS[c].length).toBeGreaterThan(0)
  })
})

describe('avatar allocator', () => {
  it('sequence visits all 42 pairs exactly once', () => {
    const all = Array.from({ length: MAX_CLASS_SIZE }, (_, k) => key(avatarAt(k)))
    expect(new Set(all).size).toBe(MAX_CLASS_SIZE)
    expect(MAX_CLASS_SIZE).toBe(42)
  })

  it('first avatar of an empty class is fixed (deterministic)', () => {
    expect(nextAvatar([])).toEqual({ animal: 'meo', color: 'cam' })
    expect(nextAvatar([])).toEqual(nextAvatar([]))
  })

  it('never repeats a taken pair, for any taken subset (property)', () => {
    const r = rng(7)
    const universe = Array.from({ length: MAX_CLASS_SIZE }, (_, k) => avatarAt(k))
    for (let t = 0; t < 300; t++) {
      const taken = universe.filter(() => r() < 0.5)
      const next = nextAvatar(taken)
      if (taken.length === MAX_CLASS_SIZE) expect(next).toBeNull()
      else {
        expect(next).not.toBeNull()
        expect(taken.map(key)).not.toContain(key(next as AvatarSpec))
      }
    }
  })

  it('is independent of the order of taken', () => {
    const r = rng(3)
    const taken = Array.from({ length: 20 }, (_, k) => avatarAt((k * 2) % 42))
    const shuffled = [...taken].sort(() => r() - 0.5)
    expect(nextAvatar(shuffled)).toEqual(nextAvatar(taken))
  })

  it('allocates a full class uniquely and then stops', () => {
    const got = allocateAvatars([], 60)
    expect(got).toHaveLength(42)
    expect(new Set(got.map(key)).size).toBe(42)
    expect(nextAvatar(got)).toBeNull()
  })

  it('fills holes left by removed students first', () => {
    const all = allocateAvatars([], 10)
    const hole = all[3] as AvatarSpec
    expect(nextAvatar(all.filter((_, i) => i !== 3))).toEqual(hole)
  })
})

describe('roster helpers', () => {
  it('splits lines, strips numbering and blanks', () => {
    const text =
      '1. Nguyễn Minh Anh\n2) Trần  Gia Bảo\n\n  - Lê Khánh Chi  \r\nPhạm Đức Duy; Hoàng Thảo Nguyên'
    expect(splitRosterText(text)).toEqual([
      'Nguyễn Minh Anh',
      'Trần Gia Bảo',
      'Lê Khánh Chi',
      'Phạm Đức Duy',
      'Hoàng Thảo Nguyên',
    ])
    expect(splitRosterText('  \n \n')).toEqual([])
  })

  it('plans creates and skips duplicates (existing and within the paste)', () => {
    const plan = planRoster(['Minh Anh'], ['minh  anh', 'Gia Bảo', 'Gia Bảo', 'Chi'])
    expect(plan.toCreate).toEqual(['Gia Bảo', 'Chi'])
    expect(plan.skipped).toEqual(['minh anh', 'Gia Bảo'])
  })
})
