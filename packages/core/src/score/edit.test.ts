import {
  barCapacity,
  MAX_PITCH,
  MIN_PITCH,
  parseStoredScore,
  type Score,
  toStoredScore,
} from '@vonhac/contracts'
import { describe, expect, it } from 'vitest'
import * as E from './edit'
import { barCount, capacityOf, ticksUsed } from './model'
import { newScoreFromPreset } from './presets'
import { must, rng, songScore } from './testing'

const blank = (preset: 'lop1' | 'lop2' | 'lop3' = 'lop3', bars = 4) =>
  newScoreFromPreset(preset, { bars })

function invariants(s: Score) {
  const n = barCount(s)
  expect(n).toBeGreaterThanOrEqual(1)
  for (let b = 0; b < n; b++) {
    const cap = capacityOf(s, b)
    expect(ticksUsed(s.melody.bars[b] ?? [])).toBeLessThanOrEqual(cap)
    for (const r of s.rhythm) {
      expect(r.bars.length).toBe(n)
      expect(ticksUsed(r.bars[b] ?? [])).toBeLessThanOrEqual(cap)
    }
  }
  expect(s.rhythm.length).toBeLessThanOrEqual(3)
  s.melody.bars.forEach((bar, b) => {
    bar.forEach((note, i) => {
      if (note.p === null) expect(note.tie || note.lyric).toBeFalsy()
      else {
        expect(note.p).toBeGreaterThanOrEqual(MIN_PITCH)
        expect(note.p).toBeLessThanOrEqual(MAX_PITCH)
      }
      if (note.tie) {
        const next = bar[i + 1] ?? s.melody.bars.slice(b + 1).find((x) => x.length)?.[0]
        expect(next?.p).toBe(note.p)
      }
    })
  })
  expect(Object.keys(s.volumes.rows).sort()).toEqual(s.rhythm.map((r) => r.id).sort())
  // every state stays a valid stored score
  expect(parseStoredScore(toStoredScore(s)).ok).toBe(true)
}

describe('presets', () => {
  it('new scores', () => {
    const a = newScoreFromPreset('lop1')
    expect(a.timeSig).toBe('2/4')
    expect(a.rhythm).toHaveLength(1)
    expect(newScoreFromPreset('lop3', { timeSig: '4/4' }).timeSig).toBe('4/4')
    expect(newScoreFromPreset('lop1', { timeSig: '4/4' }).timeSig).toBe('2/4')
  })
  it('lop1 refuses values it does not teach, lop3 accepts them', () => {
    const s1 = blank('lop1')
    expect(E.insertScoreNote(s1, 0, 0, { p: 60, d: 1 })).toEqual({
      ok: false,
      reason: 'not-allowed',
    })
    expect(E.insertScoreNote(s1, 0, 0, { p: 60, d: 12 })).toEqual({
      ok: false,
      reason: 'not-allowed',
    })
    expect(E.insertScoreNote(s1, 0, 0, { p: null, d: 2 })).toEqual({
      ok: false,
      reason: 'not-allowed',
    })
    expect(E.insertScoreNote(blank('lop2'), 0, 0, { p: null, d: 2 }).ok).toBe(true)
    expect(E.insertScoreNote(blank('lop3'), 0, 0, { p: 60, d: 1 }).ok).toBe(true)
  })
})

describe('melody edits', () => {
  it('fills a bar, then refuses overflow', () => {
    let s = blank()
    s = must(E.insertScoreNote(s, 0, 0, { p: 60, d: 4 }))
    s = must(E.insertScoreNote(s, 0, 1, { p: 62, d: 4 }))
    expect(E.insertScoreNote(s, 0, 2, { p: 64, d: 1 })).toEqual({ ok: false, reason: 'full' })
    expect(E.insertScoreNote(s, 9, 0, { p: 64, d: 1 })).toEqual({ ok: false, reason: 'not-found' })
    expect(E.insertScoreNote(s, 1, 0, { p: 70, d: 4 })).toEqual({ ok: false, reason: 'invalid' })
    expect(E.insertScoreNote(s, 1, 0, { p: 81, d: 4 })).toEqual({ ok: false, reason: 'range' })
    expect(E.setDuration(s, 0, 0, 8)).toEqual({ ok: false, reason: 'full' })
    expect(must(E.setDuration(s, 0, 0, 2)).melody.bars[0]?.[0]?.d).toBe(2)
  })
  it('insert at tick', () => {
    let s = blank()
    s = must(E.insertScoreNoteAtTick(s, 0, 0, { p: 60, d: 2 }))
    s = must(E.insertScoreNoteAtTick(s, 0, 4, { p: 64, d: 2 }))
    s = must(E.insertScoreNoteAtTick(s, 0, 2, { p: 62, d: 2 }))
    expect(s.melody.bars[0]?.map((n) => n.p)).toEqual([60, 62, 64])
  })
  it('moves by scale step and refuses past the range', () => {
    let s = must(E.insertScoreNote(blank(), 0, 0, { p: 64, d: 4 }))
    s = must(E.movePitch(s, 0, 0, 1))
    expect(s.melody.bars[0]?.[0]?.p).toBe(65)
    s = must(E.movePitch(s, 0, 0, -2))
    expect(s.melody.bars[0]?.[0]?.p).toBe(62)
    const top = must(E.setScorePitch(s, 0, 0, 79))
    expect(E.movePitch(top, 0, 0, 1)).toEqual({ ok: false, reason: 'range' })
    const low = must(E.setScorePitch(s, 0, 0, 57))
    expect(E.movePitch(low, 0, 0, -1)).toEqual({ ok: false, reason: 'range' })
  })
  it('ties need the same next pitch and vanish when it changes; lop1 refuses ties', () => {
    let s = blank()
    s = must(E.insertScoreNote(s, 0, 0, { p: 60, d: 8 }))
    s = must(E.insertScoreNote(s, 1, 0, { p: 60, d: 8 }))
    s = must(E.toggleTie(s, 0, 0))
    expect(s.melody.bars[0]?.[0]?.tie).toBe(true)
    expect(must(E.setScorePitch(s, 1, 0, 62)).melody.bars[0]?.[0]?.tie).toBeUndefined()
    expect(must(E.deleteScoreNote(s, 1, 0)).melody.bars[0]?.[0]?.tie).toBeUndefined()
    expect(must(E.toggleTie(s, 0, 0)).melody.bars[0]?.[0]?.tie).toBeUndefined()
    const d = must(E.setScorePitch(s, 1, 0, 62))
    expect(E.toggleTie(d, 0, 0)).toEqual({ ok: false, reason: 'invalid' })
    const l1 = must(E.insertScoreNote(blank('lop1'), 0, 0, { p: 60, d: 4 }))
    expect(E.toggleTie(l1, 0, 0)).toEqual({ ok: false, reason: 'not-allowed' })
  })
  it('lyrics per verse, trimmed, dropped with the verse', () => {
    let s = must(E.insertScoreNote(blank(), 0, 0, { p: 60, d: 4 }))
    s = E.setVerses(s, 2)
    s = must(E.setLyric(s, 0, 0, 1, ' la '))
    expect(s.melody.bars[0]?.[0]?.lyric).toEqual([null, 'la'])
    expect(E.setLyric(s, 0, 0, 2, 'x')).toEqual({ ok: false, reason: 'invalid' })
    expect(E.setVerses(s, 1).melody.bars[0]?.[0]?.lyric).toBeUndefined()
    s = must(E.setLyric(s, 0, 0, 1, ''))
    expect(s.melody.bars[0]?.[0]?.lyric).toBeUndefined()
  })
})

describe('rhythm rows', () => {
  it('add / remove / limit / clear', () => {
    let s = blank('lop3')
    s = must(E.addRhythmRow(s, 'song-loan'))
    s = must(E.addRhythmRow(s, 'vo-tay'))
    expect(E.addRhythmRow(s, 'trong')).toEqual({ ok: false, reason: 'limit' })
    expect(s.rhythm.map((r) => r.id)).toEqual(['r1', 'r2', 'r3'])
    s = must(E.removeRhythmRow(s, 'r2'))
    expect(s.volumes.rows.r2).toBeUndefined()
    expect(must(E.addRhythmRow(s, 'trong')).rhythm.at(-1)?.id).toBe('r2')
    s = must(E.setRhythmHit(s, 'r1', 0, 4, { d: 4 }))
    expect(s.rhythm[0]?.bars[0]).toEqual([{ d: 4, rest: true }, { d: 4 }])
    expect(must(E.clearRhythmRow(s, 'r1')).rhythm[0]?.bars[0]).toEqual([])
    expect(E.removeRhythmRow(s, 'zz')).toEqual({ ok: false, reason: 'not-found' })
  })
  it('hits overwrite what they overlap and fill gaps with aligned rests', () => {
    let s = blank('lop3')
    s = must(E.setRhythmHit(s, 'r1', 0, 0, { d: 8 }))
    s = must(E.setRhythmHit(s, 'r1', 0, 6, { d: 2 }))
    expect(s.rhythm[0]?.bars[0]).toEqual(
      [{ d: 4, rest: true }, { d: 2, rest: true }, { d: 2 }]
        .slice(0, 0)
        .concat([{ d: 4, rest: true }, { d: 2, rest: true }, { d: 2 }]),
    )
    expect(E.setRhythmHit(s, 'r1', 0, 7, { d: 2 })).toEqual({ ok: false, reason: 'full' })
    s = must(E.clearRhythmHit(s, 'r1', 0, 6))
    expect(s.rhythm[0]?.bars[0]).toEqual([])
    expect(E.clearRhythmHit(s, 'r1', 0, 0)).toEqual({ ok: false, reason: 'not-found' })
  })
})

describe('bars, pickup, signatures', () => {
  it('add/remove keep rows aligned; 32 bar limit', () => {
    let s = blank('lop3', 31)
    s = must(E.addBar(s))
    expect(barCount(s)).toBe(32)
    expect(E.addBar(s)).toEqual({ ok: false, reason: 'limit' })
    s = must(E.removeBar(s, 3))
    expect(s.rhythm[0]?.bars).toHaveLength(31)
    expect(E.removeBar(blank('lop3', 1), 0)).toEqual({ ok: false, reason: 'invalid' })
  })
  it('pickup holds pickupTicks, is separate from the 32 limit, removable only when empty', () => {
    let s = blank('lop3', 32)
    s = must(E.setPickup(s, 2))
    expect(barCount(s)).toBe(33)
    expect(E.addBar(s)).toEqual({ ok: false, reason: 'limit' })
    s = must(E.insertScoreNote(s, 0, 0, { p: 60, d: 2 }))
    expect(E.insertScoreNote(s, 0, 1, { p: 60, d: 1 })).toEqual({ ok: false, reason: 'full' })
    expect(E.setPickup(s, 1)).toEqual({ ok: false, reason: 'overflow' })
    expect(E.setPickup(s, 0)).toEqual({ ok: false, reason: 'not-empty' })
    expect(E.setPickup(s, 8)).toEqual({ ok: false, reason: 'invalid' })
    expect(E.removeBar(s, 0).ok).toBe(false)
    s = must(E.deleteScoreNote(s, 0, 0))
    expect(barCount(must(E.setPickup(s, 0)))).toBe(32)
  })
  it('time signature: preset gate and overflow refusal', () => {
    let s = newScoreFromPreset('lop3', { bars: 4, timeSig: '3/4' })
    s = must(E.insertScoreNote(s, 0, 0, { p: 60, d: 12 }))
    expect(E.setTimeSig(s, '2/4')).toEqual({ ok: false, reason: 'overflow' })
    expect(must(E.setTimeSig(s, '4/4')).timeSig).toBe('4/4')
    expect(E.setTimeSig(blank('lop1'), '3/4')).toEqual({ ok: false, reason: 'not-allowed' })
    const p = must(E.setPickup(newScoreFromPreset('lop3', { timeSig: '4/4' }), 12))
    expect(E.setTimeSig(p, '2/4')).toEqual({ ok: false, reason: 'overflow' })
  })
  it('setters clamp', () => {
    const s = blank()
    expect(E.setBpm(s, 1000).bpm).toBe(240)
    expect(E.setTranspose(s, -99).transpose).toBe(-6)
    expect(E.setVolume(s, 'melody', 3).volumes.melody).toBe(1)
    expect(E.setVolume(s, 'nope', 0.1)).toBe(s)
  })
})

describe('property: random edits never break invariants', () => {
  for (const seed of [1, 7, 42, 2026]) {
    it(`seed ${seed}`, () => {
      const rand = rng(seed)
      const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rand() * xs.length)] as T
      const int = (n: number) => Math.floor(rand() * n)
      let s = newScoreFromPreset(pick(['lop1', 'lop2', 'lop3'] as const), { bars: 6 })
      const durs = [1, 2, 3, 4, 6, 8, 12, 16]
      for (let i = 0; i < 400; i++) {
        const bar = int(barCount(s) + 1)
        const idx = int(5)
        const ops: (() => E.ScoreResult)[] = [
          () =>
            E.insertScoreNote(s, bar, idx, {
              p: rand() < 0.2 ? null : 55 + int(28),
              d: pick(durs),
            }),
          () => E.insertScoreNoteAtTick(s, bar, int(17), { p: 57 + int(20), d: pick(durs) }),
          () => E.deleteScoreNote(s, bar, idx),
          () => E.setDuration(s, bar, idx, pick(durs)),
          () => E.movePitch(s, bar, idx, int(7) - 3),
          () => E.toggleTie(s, bar, idx),
          () => E.setLyric(s, bar, idx, int(3), pick(['la', '', null, 'x'])),
          () => E.addRhythmRow(s, 'trong'),
          () => E.removeRhythmRow(s, `r${1 + int(3)}`),
          () =>
            E.setRhythmHit(s, `r${1 + int(3)}`, bar, int(16), {
              d: pick(durs),
              ...(rand() < 0.2 ? { rest: true as const } : {}),
            }),
          () => E.clearRhythmHit(s, `r${1 + int(3)}`, bar, int(16)),
          () => E.addBar(s, int(barCount(s) + 1)),
          () => E.removeBar(s, bar),
          () => E.setPickup(s, int(barCapacity(s.timeSig) + 1)),
          () => E.setTimeSig(s, pick(['2/4', '3/4', '4/4'] as const)),
          () => ({ ok: true, score: E.setVerses(s, pick([1, 2, 3] as const)) }),
          () => E.clearBar(s, bar),
        ]
        const r = pick(ops)()
        if (r.ok) {
          s = r.score
          invariants(s)
        } else expect(r.reason).toBeTruthy()
      }
    })
  }
  it('the song fixture is valid', () => invariants(songScore()))
})
