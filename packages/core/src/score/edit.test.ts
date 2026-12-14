import {
  barCapacity,
  defaultScoreDecor,
  MAX_WRITTEN_PITCH,
  MIN_WRITTEN_PITCH,
  parseStoredScore,
  type Score,
  toStoredScore,
} from '@vonhac/contracts'
import { describe, expect, it } from 'vitest'
import { addBookPage } from './bookPages'
import * as E from './edit'
import {
  allMelodyTracks,
  barCount,
  capacityOf,
  lastUsedBar,
  noteAccidentalSemitones,
  noteSoundingMidi,
  respellNote,
  spellMidi,
  ticksUsed,
} from './model'
import { newScoreFromPreset } from './presets'
import { must, rng, songScore } from './testing'

const blank = (preset: 'lop1' | 'lop2' | 'lop3' = 'lop3', bars = 4) =>
  newScoreFromPreset(preset, { bars })

function invariants(s: Score) {
  const n = barCount(s)
  expect(n).toBeGreaterThanOrEqual(1)
  expect(s.extraMelodies.length).toBeLessThanOrEqual(2)
  expect(s.rhythm.length).toBeLessThanOrEqual(3)
  for (let b = 0; b < n; b++) {
    const cap = capacityOf(s, b)
    for (const m of allMelodyTracks(s)) {
      expect(m.bars.length).toBe(n)
      expect(ticksUsed(m.bars[b] ?? [])).toBeLessThanOrEqual(cap)
    }
    for (const r of s.rhythm) {
      expect(r.bars.length).toBe(n)
      expect(ticksUsed(r.bars[b] ?? [])).toBeLessThanOrEqual(cap)
    }
  }
  for (const m of allMelodyTracks(s)) {
    m.bars.forEach((bar, b) => {
      bar.forEach((note, i) => {
        if (note.p === null) expect(note.tie || note.lyric || note.acc).toBeFalsy()
        else {
          expect(note.p).toBeGreaterThanOrEqual(MIN_WRITTEN_PITCH)
          expect(note.p).toBeLessThanOrEqual(MAX_WRITTEN_PITCH)
        }
        if (note.tie) {
          const next = bar[i + 1] ?? m.bars.slice(b + 1).find((x) => x.length)?.[0]
          expect(next ? noteSoundingMidi(next, s.key, 0) : null).toBe(
            noteSoundingMidi(note, s.key, 0),
          )
        }
      })
    })
  }
  const expectedRowVolIds = [
    ...s.extraMelodies.map((m) => m.id),
    ...s.rhythm.map((r) => r.id),
  ].sort()
  expect(Object.keys(s.volumes.rows).sort()).toEqual(expectedRowVolIds)
  // every state stays a valid stored score
  expect(parseStoredScore(toStoredScore(s)).ok).toBe(true)
}

describe('presets (grades 1-5 unlocked)', () => {
  it('new scores default to latest version with showLyrics=false, showNoteNames=true, meadow decor, bookPages=[]', () => {
    const a = newScoreFromPreset('lop1')
    expect(a.version).toBe(6)
    expect(a.timeSig).toBe('2/4')
    expect(a.rhythm).toHaveLength(1)
    expect(a.showLyrics).toBe(false)
    expect(a.showNoteNames).toBe(true)
    expect(a.decor).toEqual({ theme: 'meadow', strokes: [], stickers: [] })
    expect(a.bookPages).toEqual([])
    expect(newScoreFromPreset('lop3', { timeSig: '4/4' }).timeSig).toBe('4/4')
    expect(newScoreFromPreset('lop1', { timeSig: '4/4' }).timeSig).toBe('4/4')
    expect(newScoreFromPreset('lop1', { timeSig: '3/4' }).timeSig).toBe('3/4')
  })
  it('all presets unlock full note values, rests, dots, ties, and time signatures', () => {
    for (const preset of ['lop1', 'lop2', 'lop3'] as const) {
      const s = newScoreFromPreset(preset, { bars: 4, timeSig: '4/4' })
      expect(E.insertScoreNote(s, 0, 0, { p: 60, d: 1 }).ok).toBe(true)
      expect(E.insertScoreNote(s, 0, 0, { p: 60, d: 3 }).ok).toBe(true)
      expect(E.insertScoreNote(s, 0, 0, { p: 60, d: 6 }).ok).toBe(true)
      expect(E.insertScoreNote(s, 0, 0, { p: 60, d: 12 }).ok).toBe(true)
      expect(E.insertScoreNote(s, 0, 0, { p: 60, d: 16 }).ok).toBe(true)
      expect(E.insertScoreNote(s, 0, 0, { p: null, d: 2 }).ok).toBe(true)
      expect(E.insertScoreNote(s, 0, 0, { p: null, d: 1 }).ok).toBe(true)
      expect(E.setTimeSig(blank(preset), '3/4').ok).toBe(true)
      expect(E.setTimeSig(blank(preset), '4/4').ok).toBe(true)
    }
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
    expect(E.insertScoreNote(s, 1, 0, { p: 86, d: 4 })).toEqual({ ok: false, reason: 'range' })
    expect(E.insertScoreNote(s, 1, 0, { p: 47, d: 4 })).toEqual({ ok: false, reason: 'range' })
    expect(E.insertScoreNote(s, 1, 0, { p: 84, d: 4, acc: 'sharp' })).toEqual({
      ok: false,
      reason: 'range',
    })
    expect(E.insertScoreNote(s, 1, 0, { p: 48, d: 4, acc: 'flat' })).toEqual({
      ok: false,
      reason: 'range',
    })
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
    const top = must(E.setScorePitch(s, 0, 0, 84))
    expect(E.movePitch(top, 0, 0, 1)).toEqual({ ok: false, reason: 'range' })
    const low = must(E.setScorePitch(s, 0, 0, 48))
    expect(E.movePitch(low, 0, 0, -1)).toEqual({ ok: false, reason: 'range' })
  })
  it('ties need the same next pitch and vanish when it changes; allowed in all presets', () => {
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
    let l1 = must(E.insertScoreNote(blank('lop1'), 0, 0, { p: 60, d: 4 }))
    l1 = must(E.insertScoreNote(l1, 0, 1, { p: 60, d: 4 }))
    expect(must(E.toggleTie(l1, 0, 0)).melody.bars[0]?.[0]?.tie).toBe(true)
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
  it('time signature: allowed in all presets, refuses overflow', () => {
    let s = newScoreFromPreset('lop3', { bars: 4, timeSig: '3/4' })
    s = must(E.insertScoreNote(s, 0, 0, { p: 60, d: 12 }))
    expect(E.setTimeSig(s, '2/4')).toEqual({ ok: false, reason: 'overflow' })
    expect(must(E.setTimeSig(s, '4/4')).timeSig).toBe('4/4')
    expect(must(E.setTimeSig(blank('lop1'), '3/4')).timeSig).toBe('3/4')
    const p = must(E.setPickup(newScoreFromPreset('lop3', { timeSig: '4/4' }), 12))
    expect(E.setTimeSig(p, '2/4')).toEqual({ ok: false, reason: 'overflow' })
  })
  it('duplicateBar clones melody and rhythm rows, respects pickup and 32-bar limit', () => {
    let s = blank('lop1', 4)
    s = must(E.insertScoreNote(s, 0, 0, { p: 60, d: 4 }))
    s = must(E.setLyric(s, 0, 0, 0, 'Đô'))
    s = must(E.setRhythmHit(s, 'r1', 0, 0, { d: 4 }))
    const dup = must(E.duplicateBar(s, 0))
    expect(barCount(dup)).toBe(5)
    expect(dup.melody.bars[1]).toEqual([{ p: 60, d: 4, lyric: ['Đô'] }])
    expect(dup.melody.bars[1]?.[0]).not.toBe(dup.melody.bars[0]?.[0])
    expect(dup.rhythm[0]?.bars[1]).toEqual([{ d: 4 }])
    expect(E.duplicateBar(s, 99)).toEqual({ ok: false, reason: 'not-found' })
    const withPickup = must(E.setPickup(s, 2))
    expect(E.duplicateBar(withPickup, 0)).toEqual({ ok: false, reason: 'invalid' })
    expect(E.duplicateBar(blank('lop1', 32), 0)).toEqual({ ok: false, reason: 'limit' })
    invariants(dup)
  })
  it('display toggles and decor stroke/sticker operations', () => {
    let s = blank('lop1', 4)
    expect(s.showLyrics).toBe(false)
    expect(s.showNoteNames).toBe(true)
    s = E.setShowLyrics(s, true)
    expect(s.showLyrics).toBe(true)
    s = E.setShowNoteNames(s, false)
    expect(s.showNoteNames).toBe(false)
    s = E.setDecorTheme(s, 'festival')
    expect(s.decor.theme).toBe('festival')

    s = must(
      E.addDecorStroke(s, {
        id: 'stroke-1',
        color: '#e63946',
        width: 6,
        points: [
          [10, 20],
          [30, 40],
        ],
      }),
    )
    expect(s.decor.strokes).toHaveLength(1)
    expect(
      E.addDecorStroke(s, { id: 'stroke-1', color: '#000', width: 4, points: [[0, 0]] }),
    ).toEqual({ ok: false, reason: 'invalid' }) // duplicate id
    expect(
      E.addDecorStroke(s, { id: 'bad-color', color: 'url(x)', width: 4, points: [[0, 0]] }),
    ).toEqual({ ok: false, reason: 'invalid' })
    expect(E.removeDecorStroke(s, 'missing')).toEqual({ ok: false, reason: 'not-found' })
    const cleared = E.clearDecorStrokes(s)
    expect(cleared.decor.strokes).toEqual([])
    s = must(E.removeDecorStroke(s, 'stroke-1'))
    expect(s.decor.strokes).toEqual([])

    s = must(E.addDecorSticker(s, { id: 'st1', kind: 'sun', x: 50, y: 60, scale: 1, rot: 0 }))
    expect(s.decor.stickers).toHaveLength(1)
    expect(E.addDecorSticker(s, { id: 'st1', kind: 'star', x: 1, y: 1, scale: 1, rot: 0 })).toEqual(
      { ok: false, reason: 'invalid' },
    )
    s = must(E.updateDecorSticker(s, 'st1', { x: 120, scale: 10, rot: -500 }))
    expect(s.decor.stickers[0]).toEqual({
      id: 'st1',
      kind: 'sun',
      x: 120,
      y: 60,
      scale: 3,
      rot: -180,
    })
    expect(E.updateDecorSticker(s, 'missing', { x: 1 })).toEqual({ ok: false, reason: 'not-found' })
    s = must(E.removeDecorSticker(s, 'st1'))
    expect(s.decor.stickers).toEqual([])
    invariants(s)
  })
  it('setters clamp', () => {
    const s = blank()
    expect(E.setBpm(s, 1000).bpm).toBe(240)
    expect(E.setTranspose(s, -99).transpose).toBe(-6)
    expect(E.setVolume(s, 'melody', 3).volumes.melody).toBe(1)
    expect(E.setVolume(s, 'nope', 0.1)).toBe(s)
  })
})

describe('multi-instrument simultaneous melody tracks', () => {
  it('add/remove up to MAX_EXTRA_MELODIES, reuses lowest id, updates volumes & instruments', () => {
    let s = blank('lop3', 4)
    expect(s.extraMelodies).toEqual([])
    expect(allMelodyTracks(s).map((m) => m.id)).toEqual(['melody'])

    s = must(E.addMelodyTrack(s, 'sao'))
    s = must(E.addMelodyTrack(s, 'xylophone'))
    expect(s.extraMelodies.map((m) => [m.id, m.instrument, m.bars.length])).toEqual([
      ['m2', 'sao', 4],
      ['m3', 'xylophone', 4],
    ])
    expect(s.volumes.rows.m2).toBe(0.8)
    expect(s.volumes.rows.m3).toBe(0.8)
    expect(E.addMelodyTrack(s, 'dan-bau')).toEqual({ ok: false, reason: 'limit' })
    expect(allMelodyTracks(s).map((m) => m.id)).toEqual(['melody', 'm2', 'm3'])

    // Volume & instrument updates on both primary and extra tracks
    s = E.setVolume(s, 'm2', 0.45)
    expect(s.volumes.rows.m2).toBe(0.45)
    s = must(E.setMelodyTrackInstrument(s, 'melody', 'dan-bau'))
    s = must(E.setMelodyTrackInstrument(s, 'm2', 'piano'))
    expect(s.melody.instrument).toBe('dan-bau')
    expect(s.extraMelodies[0]?.instrument).toBe('piano')
    expect(E.setMelodyTrackInstrument(s, 'missing', 'sao')).toEqual({
      ok: false,
      reason: 'not-found',
    })

    // Cannot remove primary melody; removing m2 cleans up volume and reuses id m2 on next add
    expect(E.removeMelodyTrack(s, 'melody')).toEqual({ ok: false, reason: 'invalid' })
    expect(E.removeMelodyTrack(s, 'm9')).toEqual({ ok: false, reason: 'not-found' })
    s = must(E.removeMelodyTrack(s, 'm2'))
    expect(s.volumes.rows.m2).toBeUndefined()
    expect(s.extraMelodies.map((m) => m.id)).toEqual(['m3'])
    s = must(E.addMelodyTrack(s, 'dan-bau'))
    expect(s.extraMelodies.map((m) => m.id)).toEqual(['m3', 'm2'])
    invariants(s)
  })

  it('track-targeted note ops: place, move pitch, duration, tie, remove, clearTrackBar', () => {
    let s = blank('lop3', 4)
    s = must(E.addMelodyTrack(s, 'sao'))
    s = must(E.placeNoteOnTrack(s, 'm2', 0, 0, { p: 64, d: 4 }))
    s = must(E.placeNoteOnTrack(s, 'm2', 0, 4, { p: 64, d: 4 }))
    s = must(E.placeNoteOnTrack(s, 'm2', 1, 0, { p: 64, d: 8 }))
    expect(lastUsedBar(s)).toBe(1)

    // Ties work across notes and across barlines on extra tracks
    s = must(E.toggleTieOnTrack(s, 'm2', 0, 0))
    s = must(E.toggleTieOnTrack(s, 'm2', 0, 1))
    expect(s.extraMelodies[0]?.bars[0]?.map((n) => n.tie)).toEqual([true, true])

    // Moving pitch breaks incoming/outgoing tie via normalize
    s = must(E.moveNotePitchOnTrack(s, 'm2', 0, 1, 67))
    expect(s.extraMelodies[0]?.bars[0]?.[0]?.tie).toBeUndefined()
    expect(s.extraMelodies[0]?.bars[0]?.[1]?.tie).toBeUndefined()
    expect(s.extraMelodies[0]?.bars[0]?.[1]?.p).toBe(67)

    // Duration change & overflow guard
    s = must(E.setNoteDurationOnTrack(s, 'm2', 0, 1, 2))
    expect(s.extraMelodies[0]?.bars[0]?.[1]?.d).toBe(2)
    expect(E.setNoteDurationOnTrack(s, 'm2', 0, 1, 8)).toEqual({ ok: false, reason: 'full' })

    // Remove note and clearTrackBar (leaves primary melody untouched)
    s = must(E.placeNoteOnTrack(s, 'melody', 0, 0, { p: 60, d: 4 }))
    s = must(E.removeNoteOnTrack(s, 'm2', 0, 1))
    expect(s.extraMelodies[0]?.bars[0]).toEqual([{ p: 64, d: 4 }])
    s = must(E.clearTrackBar(s, 'm2', 0))
    expect(s.extraMelodies[0]?.bars[0]).toEqual([])
    expect(s.melody.bars[0]).toEqual([{ p: 60, d: 4 }])

    // clearTrackBar also works on rhythm rows
    s = must(E.setRhythmHit(s, 'r1', 0, 0, { d: 4 }))
    s = must(E.clearTrackBar(s, 'r1', 0))
    expect(s.rhythm[0]?.bars[0]).toEqual([])
    expect(E.clearTrackBar(s, 'nope', 0)).toEqual({ ok: false, reason: 'not-found' })
    invariants(s)
  })

  it('addBar, removeBar, clearBar, duplicateBar, setPickup, setTimeSig keep extraMelodies synchronized', () => {
    let s = newScoreFromPreset('lop3', { bars: 3, timeSig: '3/4' })
    s = must(E.addMelodyTrack(s, 'sao'))
    s = must(E.addMelodyTrack(s, 'xylophone'))
    s = must(E.placeNoteOnTrack(s, 'melody', 0, 0, { p: 60, d: 4 }))
    s = must(E.placeNoteOnTrack(s, 'm2', 0, 0, { p: 64, d: 12 }))
    s = must(E.placeNoteOnTrack(s, 'm3', 1, 0, { p: 67, d: 4 }))

    // setTimeSig refuses overflow on extraMelodies
    expect(E.setTimeSig(s, '2/4')).toEqual({ ok: false, reason: 'overflow' })
    s = must(E.setNoteDurationOnTrack(s, 'm2', 0, 0, 8))
    s = must(E.setTimeSig(s, '2/4'))

    // duplicateBar deep-clones extraMelodies too
    s = must(E.duplicateBar(s, 0))
    expect(barCount(s)).toBe(4)
    expect(s.extraMelodies[0]?.bars).toHaveLength(4)
    expect(s.extraMelodies[1]?.bars).toHaveLength(4)
    expect(s.extraMelodies[0]?.bars[1]).toEqual([{ p: 64, d: 8 }])
    expect(s.extraMelodies[0]?.bars[1]?.[0]).not.toBe(s.extraMelodies[0]?.bars[0]?.[0])

    // addBar & removeBar
    s = must(E.addBar(s, 2))
    expect(s.extraMelodies.every((m) => m.bars.length === 5)).toBe(true)
    s = must(E.removeBar(s, 2))
    expect(s.extraMelodies.every((m) => m.bars.length === 4)).toBe(true)

    // setPickup prepends, checks overflow and non-empty on extraMelodies
    s = must(E.setPickup(s, 4))
    expect(s.extraMelodies.every((m) => m.bars.length === 5)).toBe(true)
    s = must(E.placeNoteOnTrack(s, 'm2', 0, 0, { p: 72, d: 4 }))
    expect(E.setPickup(s, 2)).toEqual({ ok: false, reason: 'overflow' })
    expect(E.setPickup(s, 0)).toEqual({ ok: false, reason: 'not-empty' })
    s = must(E.clearBar(s, 0))
    expect(s.extraMelodies[0]?.bars[0]).toEqual([])
    s = must(E.setPickup(s, 0))
    expect(s.extraMelodies.every((m) => m.bars.length === 4)).toBe(true)
    invariants(s)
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
          () => E.duplicateBar(s, bar),
          () => E.addMelodyTrack(s, pick(['piano', 'sao', 'xylophone', 'dan-bau'] as const)),
          () => E.removeMelodyTrack(s, pick(['melody', 'm2', 'm3'] as const)),
          () =>
            E.placeNoteOnTrack(s, pick(['melody', 'm2', 'm3'] as const), bar, int(17), {
              p: rand() < 0.2 ? null : 57 + int(20),
              d: pick(durs),
            }),
          () => E.removeNoteOnTrack(s, pick(['melody', 'm2', 'm3'] as const), bar, idx),
          () =>
            E.moveNotePitchOnTrack(
              s,
              pick(['melody', 'm2', 'm3'] as const),
              bar,
              idx,
              57 + int(23),
            ),
          () =>
            E.setNoteDurationOnTrack(
              s,
              pick(['melody', 'm2', 'm3'] as const),
              bar,
              idx,
              pick(durs),
            ),
          () => E.toggleTieOnTrack(s, pick(['melody', 'm2', 'm3'] as const), bar, idx),
          () => E.clearTrackBar(s, pick(['melody', 'm2', 'm3', 'r1'] as const), bar),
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

describe('V9 chromatic spelling, accidentals, columnGrid, and bridge ops (M1, M4, M5)', () => {
  it('spellMidi & respellNote handle all keys C/G/F/D across 48..84 deterministically', () => {
    for (const key of ['C', 'G', 'F', 'D'] as const) {
      for (let midi = 48; midi <= 84; midi++) {
        const sp = spellMidi(midi, key)
        expect(sp).not.toBeNull()
        expect(noteSoundingMidi(sp as never, key, 0)).toBe(midi)
      }
      expect(spellMidi(47, key)).toBeNull()
      expect(spellMidi(85, key)).toBeNull()
    }
    expect(spellMidi(66, 'G')).toEqual({ p: 65 }) // F# diatonic in G
    expect(spellMidi(65, 'G')).toEqual({ p: 65, acc: 'natural' })
    expect(spellMidi(70, 'F')).toEqual({ p: 71 }) // Bb diatonic in F
    expect(spellMidi(71, 'F')).toEqual({ p: 71, acc: 'natural' })
    expect(spellMidi(63, 'F')).toEqual({ p: 64, acc: 'flat' })
    expect(spellMidi(63, 'C')).toEqual({ p: 62, acc: 'sharp' })
    expect(noteAccidentalSemitones({ p: 65, acc: 'natural' }, 'G')).toBe(0)
    expect(respellNote({ p: 84, d: 4 }, 'C', 'C', 1)).toBeNull() // 85 out of range
    expect(respellNote({ p: 65, d: 4, acc: 'sharp' }, 'C', 'G', 0)).toEqual({ p: 65, d: 4 })
  })

  it('setNoteAccidental, stepNotePitchOnTrack (clears acc & tie), sound-aware ties, and setColumnGrid', () => {
    let s = blank('lop3', 2)
    s = must(E.insertScoreNote(s, 0, 0, { p: 65, d: 4 }))
    s = must(E.insertScoreNote(s, 0, 1, { p: 65, d: 4 }))
    s = must(E.setNoteAccidental(s, { bar: 0, index: 0 }, 'sharp'))
    // Cannot tie F# to F in C major
    expect(E.toggleTie(s, 0, 0)).toEqual({ ok: false, reason: 'invalid' })
    s = must(E.setNoteAccidental(s, { bar: 0, index: 1 }, 'sharp'))
    s = must(E.toggleTie(s, 0, 0))
    expect(s.melody.bars[0]?.[0]?.tie).toBe(true)

    // Stepping pitch clears both acc and tie
    const stepped = must(E.stepNotePitchOnTrack(s, 'melody', 0, 0, 1))
    expect(stepped.melody.bars[0]?.[0]).toEqual({ p: 67, d: 4 })

    // Refuses C6+sharp and C3+flat at edit time (M1), while setKey stays always-allowed
    let hi = must(E.insertScoreNote(blank('lop3', 1), 0, 0, { p: 84, d: 4 }))
    expect(E.setNoteAccidental(hi, { bar: 0, index: 0 }, 'sharp')).toEqual({
      ok: false,
      reason: 'range',
    })
    hi = E.setKey(hi, 'D')
    expect(hi.key).toBe('D')
    expect(parseStoredScore(toStoredScore(hi)).ok).toBe(true)

    const lo = must(E.insertScoreNote(blank('lop3', 1), 0, 0, { p: 48, d: 4 }))
    expect(E.setNoteAccidental(lo, { bar: 0, index: 0 }, 'flat')).toEqual({
      ok: false,
      reason: 'range',
    })

    // setColumnGrid
    const g3 = E.setColumnGrid(s, 3)
    expect(g3.columnGrid).toBe(3)
    expect(E.setColumnGrid(g3, undefined).columnGrid).toBeUndefined()
  })

  it('M4 & M5: appendDraftAsPhrase & mergeDraftAsParallelPart enforce range counts, fresh IDs, empty-row skip & target metadata', () => {
    let target = newScoreFromPreset('lop3', {
      bars: 2,
      timeSig: '2/4',
      key: 'G',
      bpm: 108,
      verses: 2,
    })
    target = E.setTempoWord(target, 'Vui tươi')
    target = must(E.insertScoreNote(target, 0, 0, { p: 67, d: 8 }))
    target = must(addBookPage(target, { id: 'art-1', title: 'Tranh' }))

    // Draft in C major with F# (66 -> diatonic F in G), empty default 'trong' row (MUST NOT copy!), + non-empty 'thanh-phach' row
    let draft = newScoreFromPreset('lop1', {
      bars: 2,
      timeSig: '2/4',
      key: 'C',
      bpm: 72,
      rhythmRows: 1,
    })
    draft = must(E.insertScoreNote(draft, 0, 0, { p: 65, d: 4, acc: 'sharp' }))
    draft = must(E.addRhythmRow(draft, 'thanh-phach'))
    draft = must(E.setRhythmHit(draft, 'r2', 0, 0, { d: 4 }))

    const appended = E.appendDraftAsPhrase(target, draft)
    expect(appended.ok).toBe(true)
    if (!appended.ok) return
    expect(barCount(appended.score)).toBe(4)
    // Respelled F# in C -> diatonic {p: 65} in G
    expect(appended.score.melody.bars[2]).toEqual([{ p: 65, d: 4 }])
    // Empty draft 'trong' row skipped; non-empty 'thanh-phach' got fresh ID 'r2' + volume entry
    expect(appended.score.rhythm.map((r) => [r.id, r.instrument])).toEqual([
      ['r1', 'trong'],
      ['r2', 'thanh-phach'],
    ])
    expect(appended.score.volumes.rows.r2).toBeDefined()
    // Target metadata preserved
    expect(appended.score.bpm).toBe(108)
    expect(appended.score.tempoWord).toBe('Vui tươi')
    expect(appended.score.verses).toBe(2)
    expect(appended.score.bookPages).toHaveLength(1)
    invariants(appended.score)

    // M4: Out-of-range respell refuses whole transfer with exact outOfRangeCount
    let highDraft = newScoreFromPreset('lop1', { bars: 1, timeSig: '2/4', key: 'C' })
    highDraft = E.setTranspose(highDraft, 3)
    highDraft = must(E.insertScoreNote(highDraft, 0, 0, { p: 84, d: 4 })) // 84 + 3 = 87 -> OOR
    highDraft = must(E.insertScoreNote(highDraft, 0, 1, { p: 83, d: 4 })) // 83 + 3 = 86 -> OOR
    expect(E.appendDraftAsPhrase(target, highDraft)).toEqual({
      ok: false,
      reason: 'range',
      outOfRangeCount: 2,
    })
    expect(E.mergeDraftAsParallelPart(target, highDraft, 'sao')).toEqual({
      ok: false,
      reason: 'range',
      outOfRangeCount: 2,
    })

    // Parallel merge: melodic track + percussion rows, padding unequal bar counts
    const mergedMel = E.mergeDraftAsParallelPart(target, draft, 'sao')
    expect(mergedMel.ok).toBe(true)
    if (!mergedMel.ok) return
    expect(mergedMel.score.extraMelodies).toHaveLength(1)
    expect(mergedMel.score.extraMelodies[0]?.id).toBe('m2')
    expect(mergedMel.score.extraMelodies[0]?.bars[0]).toEqual([{ p: 65, d: 4 }])
    invariants(mergedMel.score)

    const mergedPerc = E.mergeDraftAsParallelPart(mergedMel.score, draft, 'percussion')
    expect(mergedPerc.ok).toBe(true)
    if (!mergedPerc.ok) return
    expect(mergedPerc.score.rhythm.map((r) => [r.id, r.instrument])).toEqual([
      ['r1', 'trong'],
      ['r2', 'thanh-phach'],
    ])
    invariants(mergedPerc.score)

    // TimeSig mismatch & empty draft refused
    const wrongSig = newScoreFromPreset('lop1', { bars: 1, timeSig: '3/4' })
    expect(E.appendDraftAsPhrase(target, wrongSig)).toEqual({ ok: false, reason: 'not-allowed' })
    expect(E.mergeDraftAsParallelPart(target, wrongSig, 'piano')).toEqual({
      ok: false,
      reason: 'not-allowed',
    })
  })

  it('M5: prepareScoreForInstrumentDraft strips bookPages & decor and normalizes pickupTicks to 0', () => {
    let s = newScoreFromPreset('lop3', { bars: 2, timeSig: '2/4', rhythmRows: 1 })
    s = must(E.setPickup(s, 2))
    s = must(E.insertScoreNote(s, 0, 0, { p: 60, d: 2 }))
    s = must(E.insertScoreNote(s, 1, 0, { p: 64, d: 8 }))
    s = E.setDecorTheme(s, 'festival')
    s = must(addBookPage(s, { id: 'p1' }))

    const draft = E.prepareScoreForInstrumentDraft(s)
    expect(draft.pickupTicks).toBe(0)
    expect(draft.bookPages).toEqual([])
    expect(draft.decor).toEqual(defaultScoreDecor())
    expect(barCount(draft)).toBe(2)
    expect(draft.melody.bars[0]).toEqual([{ p: 64, d: 8 }])
    expect(parseStoredScore(toStoredScore(draft)).ok).toBe(true)
  })
})
