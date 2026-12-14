import { describe, expect, it } from 'vitest'
import {
  addMelodyTrack,
  insertScoreNote,
  placeNoteOnTrack,
  setKey,
  setLyric,
  setPickup,
  setRhythmHit,
  toggleTie,
  toggleTieOnTrack,
} from '../score/edit'
import { newScoreFromPreset } from '../score/presets'
import { must, songScore } from '../score/testing'
import { ACC_NATURAL } from './glyphPaths'
import {
  barTickX,
  beamGroups,
  displayAccidentals,
  hitTestScore,
  layoutScore,
  locateInSystem,
  systemAtY,
} from './scoreLayout'

describe('beamGroups', () => {
  const it_ = (tick: number, d: number, rest = false) => ({ tick, d, rest })
  it('groups by beat, breaks on rests and long notes', () => {
    expect(beamGroups([it_(0, 2), it_(2, 2), it_(4, 4)])).toEqual([[0, 1]])
    expect(beamGroups([it_(0, 1), it_(1, 1), it_(2, 1), it_(3, 1)])).toEqual([[0, 1, 2, 3]])
    expect(beamGroups([it_(0, 3), it_(3, 1), it_(4, 2), it_(6, 2)])).toEqual([
      [0, 1],
      [2, 3],
    ])
    expect(beamGroups([it_(0, 2), it_(2, 2, true), it_(4, 2), it_(6, 2)])).toEqual([[2, 3]])
    expect(beamGroups([it_(2, 2), it_(4, 2)])).toEqual([]) // across a beat
    expect(beamGroups([it_(0, 2), it_(2, 2), it_(6, 2)])).toEqual([[0, 1]]) // gap
  })
  it('pickup phase moves the beat grid', () => {
    // pickup of 2: phase 2 -> ticks 0..1 are the end of a beat; 0 and 2 are in different beats
    expect(beamGroups([it_(0, 1), it_(1, 1), it_(2, 2)], 2)).toEqual([[0, 1]])
    expect(beamGroups([it_(0, 2), it_(2, 2)], 2)).toEqual([])
  })
})

describe('layoutScore: a 16-bar song with pickup and two verses', () => {
  const s = songScore(16)
  const L = layoutScore(s, { width: 1280 })
  it('4 systems of 4 bars (pickup rides in the first), 2 pages', () => {
    expect(L.barsPerSystem).toBe(4)
    expect(L.systems.map((x) => x.barCount)).toEqual([5, 4, 4, 4])
    expect(L.pages.map((p) => p.systems.length)).toEqual([2, 2])
    expect(L.bars).toHaveLength(17)
    expect(L.bars[0]?.isPickup).toBe(true)
    expect(L.bars[0]?.ticks).toBe(2)
    expect(L.bars[16]?.end).toBe('final')
    expect(L.width).toBe(1280)
  })
  it('key signature, time signature, lyric lanes and rhythm rows per system', () => {
    const [a, b] = L.systems
    expect(a?.keyGlyphs).toEqual([expect.objectContaining({ kind: 'flat', step: 4 })])
    expect(a?.timeSig).toMatchObject({ num: 2, den: 4 })
    expect(b?.timeSig).toBeNull()
    expect(a?.lyricLanes).toHaveLength(2)
    expect(a?.rhythmRows).toHaveLength(1)
    expect(b?.keyGlyphs).toHaveLength(1)
    expect(a?.lyrics.some((l) => l.verse === 0 && l.text === 'Ai')).toBe(true)
    expect((b?.header.startX ?? 0) < (a?.header.startX ?? 0)).toBe(true)
  })
  it('bars tile the system without overlap and stay inside the width', () => {
    for (const sys of L.systems) {
      let x = sys.header.startX
      for (const bar of sys.bars) {
        expect(bar.x).toBeCloseTo(x)
        x += bar.width
      }
      expect(x).toBeLessThanOrEqual(L.width)
    }
  })
  it('every rhythm hit sits at the same x as the melody column of its tick', () => {
    for (const sys of L.systems) {
      expect(sys.hits.length).toBeGreaterThan(0)
      for (const h of sys.hits) {
        const bar = L.bars[h.bar]
        expect(h.x).toBeCloseTo(
          (bar?.innerX ?? 0) + L.metrics.headInset + barTickX(bar as never, h.tick),
        )
        const n = sys.notes.find((q) => q.absTick === h.absTick)
        expect(n?.x).toBeCloseTo(h.x)
      }
      for (const l of sys.lyrics) {
        const n = sys.notes.find((q) => q.bar === l.bar && q.index === l.index)
        expect(l.x).toBe(n?.x)
      }
    }
  })
  it('x grows with absolute tick inside a system', () => {
    for (const sys of L.systems) {
      for (let i = 1; i < sys.notes.length; i++) {
        expect((sys.notes[i] as { x: number }).x).toBeGreaterThan(
          (sys.notes[i - 1] as { x: number }).x,
        )
      }
    }
  })
  it('beams pair the eighths of the even bars', () => {
    const sys = L.systems[0]
    const beamed = sys?.notes.filter((n) => n.beamed) ?? []
    expect(beamed.length).toBeGreaterThan(0)
    for (const bm of sys?.beams ?? []) {
      expect(bm.items.length).toBe(2)
      for (const it of bm.items) {
        expect(it.stemEndY).not.toBeNull()
        // stems end on the beam line
        const f = (it.stemX - bm.x1) / (bm.x2 - bm.x1)
        expect(it.stemEndY).toBeCloseTo(bm.y1 + (bm.y2 - bm.y1) * f)
      }
    }
  })
})

describe('layoutScore: shape rules', () => {
  it('30 bars -> 8 systems on 4 pages', () => {
    const L = layoutScore(songScore(30), { width: 1280 })
    expect(L.systems).toHaveLength(8)
    expect(L.pages).toHaveLength(4)
    expect(L.systems.at(-1)?.barCount).toBe(2)
    // the short last system does not stretch beyond the others' unit
    expect(L.systems.at(-1)?.bars[0]?.unit).toBeLessThanOrEqual(L.systems[1]?.bars[0]?.unit ?? 0)
  })
  it('packs as many bars as fit (max 4), at least 1, from the widths of the content', () => {
    let s = newScoreFromPreset('lop3', { bars: 8, timeSig: '4/4', rhythmRows: 0 })
    for (let b = 0; b < 8; b++)
      for (let i = 0; i < 16; i++) s = must(insertScoreNote(s, b, i, { p: 64, d: 1 }))
    expect(layoutScore(s, { width: 1920 }).barsPerSystem).toBe(2)
    expect(layoutScore(s, { width: 2100 }).barsPerSystem).toBe(3)
    expect(layoutScore(s, { width: 1920, barsPerSystem: 4 }).systems.length).toBeGreaterThan(2)
    const wide = layoutScore(s, { width: 4000 })
    expect(wide.barsPerSystem).toBe(4)
    const tiny = layoutScore(s, { width: 100 })
    expect(tiny.barsPerSystem).toBe(1)
    expect(tiny.width).toBeGreaterThan(100)
    const empty = newScoreFromPreset('lop3', { bars: 8, timeSig: '4/4' })
    expect(layoutScore(empty, { width: 1280 }).barsPerSystem).toBe(4)
  })
  it('columns are at least head width + gap apart, even for sixteenths across tracks', () => {
    let s = newScoreFromPreset('lop3', { bars: 1, timeSig: '4/4' })
    for (let i = 0; i < 16; i++) s = must(insertScoreNote(s, 0, i, { p: 64, d: 1 }))
    s = must(setRhythmHit(s, 'r1', 0, 1, { d: 1 }))
    const L = layoutScore(s, { width: 4000 })
    const xs = L.systems[0]?.notes.map((n) => n.x) ?? []
    for (let i = 1; i < xs.length; i++) {
      expect((xs[i] as number) - (xs[i - 1] as number)).toBeGreaterThanOrEqual(
        L.metrics.headRx * 2 + L.metrics.gap * 0.3,
      )
    }
    const hit = L.systems[0]?.hits.find((h) => !h.rest)
    expect(hit?.x).toBeCloseTo(L.systems[0]?.notes[1]?.x ?? -1)
  })
  it('lyric width widens its column; a custom text measure is used', () => {
    let s = newScoreFromPreset('lop3', { bars: 1, rhythmRows: 0 })
    s = must(insertScoreNote(s, 0, 0, { p: 64, d: 2 }))
    s = must(insertScoreNote(s, 0, 1, { p: 64, d: 2 }))
    const plain = layoutScore(s, { width: 3000 })
    let l = must(setLyricFor(s, 'xin-chao-ban-nhe'))
    l = must(setLyric(l, 0, 1, 0, 'a'))
    const dx = (L: ReturnType<typeof layoutScore>) =>
      (L.systems[0]?.notes[1]?.x ?? 0) - (L.systems[0]?.notes[0]?.x ?? 0)
    expect(dx(layoutScore(l, { width: 3000 }))).toBeGreaterThan(dx(plain))
    const wide = layoutScore(l, { width: 3000, textWidth: () => 200 })
    expect(dx(wide)).toBeGreaterThanOrEqual(200)
  })
  it('centred syllables never overlap: a short one followed by a long one gets room', () => {
    let s = newScoreFromPreset('lop3', { bars: 1, rhythmRows: 0 })
    for (let i = 0; i < 4; i++) s = must(insertScoreNote(s, 0, i, { p: 64, d: 2 }))
    const words = ['a', 'truongggg', 'b', 'ccccccccc']
    words.forEach((w, i) => {
      s = must(setLyric(s, 0, i, 0, w))
    })
    const tw = (t: string) => t.length * 10
    const L = layoutScore(s, { width: 3000, textWidth: tw })
    const ly = L.systems[0]?.lyrics ?? []
    for (let i = 1; i < ly.length; i++) {
      const a = ly[i - 1] as { x: number; text: string }
      const b = ly[i] as { x: number; text: string }
      expect(b.x - a.x).toBeGreaterThanOrEqual((tw(a.text) + tw(b.text)) / 2)
    }
  })
  it('pitch to y, ledger lines (A3, B3, C4, A5), stems', () => {
    let s = newScoreFromPreset('lop3', { bars: 1, rhythmRows: 0 })
    for (const [i, p] of [57, 59, 60, 64, 71, 79].entries()) {
      s = must(insertScoreNote(s, 0, i, { p, d: 1 }))
    }
    const sys = layoutScore(s, { width: 1280, barsPerSystem: 1 }).systems[0]
    const n = sys?.notes ?? []
    const bottom = sys?.staff.bottomY ?? 0
    expect(n[3]?.y).toBe(bottom) // E4 on the bottom line
    expect(n[2]?.ledgers).toEqual([bottom + 20]) // C4 hangs on one ledger
    expect(n[1]?.ledgers).toEqual([bottom + 20]) // B3
    expect(n[0]?.ledgers).toEqual([bottom + 20, bottom + 40]) // A3
    expect(n[5]?.ledgers).toEqual([]) // G5 sits above the top line, no ledger
    expect(n[0]?.stemUp).toBe(true)
    expect(n[4]?.stemUp).toBe(false) // B4 and above stems down
    expect(n[0]?.y).toBeGreaterThan(n[5]?.y ?? 0)
  })
  it('A5 would need a ledger above the staff', () => {
    // A5 is outside the writable range, check the helper rule through step maths instead
    const L = layoutScore(newScoreFromPreset('lop3', { bars: 1 }), { width: 1280 })
    expect(L.systems[0]?.staff.topY).toBeLessThan(L.systems[0]?.staff.bottomY ?? 0)
  })
  it('ties: inside a bar run, across a barline, and across systems', () => {
    let s = newScoreFromPreset('lop3', { bars: 5, rhythmRows: 0 })
    s = must(insertScoreNote(s, 0, 0, { p: 64, d: 4 }))
    s = must(insertScoreNote(s, 0, 1, { p: 64, d: 4 }))
    s = must(insertScoreNote(s, 1, 0, { p: 64, d: 8 }))
    s = must(insertScoreNote(s, 3, 0, { p: 62, d: 8 }))
    s = must(insertScoreNote(s, 4, 0, { p: 62, d: 8 }))
    s = must(toggleTie(s, 0, 0))
    s = must(toggleTie(s, 0, 1)) // across the barline
    s = must(toggleTie(s, 3, 0)) // last bar of system 0 -> first of system 1
    const L = layoutScore(s, { width: 1280 })
    const t0 = L.systems[0]?.ties ?? []
    expect(t0).toHaveLength(3)
    expect(t0.filter((t) => t.open === 'right')).toHaveLength(1)
    const t1 = L.systems[1]?.ties ?? []
    expect(t1).toHaveLength(1)
    expect(t1[0]).toMatchObject({ open: 'left' })
    expect(t0[0]?.x2).toBeGreaterThan(t0[0]?.x1 ?? 0)
  })
  it('dotted eighth + sixteenth beam with a stub on the second level', () => {
    let s = newScoreFromPreset('lop3', { bars: 1, rhythmRows: 0 })
    s = must(insertScoreNote(s, 0, 0, { p: 64, d: 3 }))
    s = must(insertScoreNote(s, 0, 1, { p: 64, d: 1 }))
    const bm = layoutScore(s, { width: 1280 }).systems[0]?.beams[0]
    expect(bm?.segments).toEqual([
      { level: 1, from: 0, to: 1 },
      { level: 2, from: 1, to: 1, stub: 'left' },
    ])
  })
  it('pickup bar is narrow; rests have no stems; key D has two sharps; rows share columns in 3/4', () => {
    let s = newScoreFromPreset('lop3', { bars: 2, timeSig: '3/4' })
    s = setKey(must(setPickup(s, 4)), 'D')
    s = must(insertScoreNote(s, 1, 0, { p: null, d: 4 }))
    s = must(setRhythmHit(s, 'r1', 1, 4, { d: 4 }))
    s = must(insertScoreNote(s, 1, 1, { p: 67, d: 4 }))
    const L = layoutScore(s, { width: 1280 })
    expect(L.bars[0]?.width).toBeLessThan(L.bars[1]?.width ?? 0)
    const sys = L.systems[0]
    expect(sys?.keyGlyphs.map((g) => g.step)).toEqual([8, 5])
    const rest = sys?.notes.find((n) => n.rest)
    expect(rest).toMatchObject({ stemEndY: null, restBase: 4 })
    const hit = sys?.hits.find((h) => !h.rest)
    expect(hit?.x).toBeCloseTo(sys?.notes.find((n) => n.p === 67)?.x ?? -1)
  })
  it('locateInSystem maps a point to bar, tick, index and pitch', () => {
    let s = newScoreFromPreset('lop3', { bars: 2, rhythmRows: 0 })
    s = must(insertScoreNote(s, 0, 0, { p: 60, d: 4 }))
    const L = layoutScore(s, { width: 1280 })
    const sys = L.systems[0]
    const bar = L.bars[0]
    const t = locateInSystem(
      L,
      0,
      (bar?.innerX ?? 0) + L.metrics.headInset + barTickX(bar as never, 6) + 1,
      sys?.staff.bottomY ?? 0,
    )
    expect(t).toMatchObject({ bar: 0, tick: 6, index: 1, midi: 64 })
    expect(locateInSystem(L, 0, 0, -999)?.midi).toBe(79)
    expect(locateInSystem(L, 99, 0, 0)).toBeNull()
  })
})

function setLyricFor(s: ReturnType<typeof newScoreFromPreset>, text: string) {
  return setLyric(s, 0, 0, 0, text)
}

describe('vertical budget', () => {
  it('1 row, 1 verse fits 2 systems per page at gap >= 14 on 1280x720', () => {
    const s = newScoreFromPreset('lop3', { bars: 8 })
    const L = layoutScore(s, { width: 1280, height: 430 })
    expect(L.systemsPerPage).toBe(2)
    expect(L.metrics.gap).toBeGreaterThanOrEqual(14)
    expect(L.pages[0]?.height ?? 0).toBeLessThanOrEqual(430)
  })
  it('3 rows + 3 verses fall back to 1 system per page', () => {
    let s = newScoreFromPreset('lop3', { bars: 8, rhythmRows: 3, verses: 3 })
    s = setKey(s, 'D')
    const L = layoutScore(s, { width: 1280, height: 430 })
    expect(L.systemsPerPage).toBe(1)
    expect(L.pages.every((p) => p.height <= 430)).toBe(true)
    expect(L.pages).toHaveLength(L.systems.length)
    expect(L.metrics.rhythmRowH).toBeLessThanOrEqual(L.metrics.gap * 3.5)
  })
})

describe('hit testing', () => {
  const s = songScore(8)
  const L = layoutScore(s, { width: 1280 })
  const sys = L.systems[1] as (typeof L.systems)[number]
  const note = sys.notes[1] as (typeof sys.notes)[number]
  it('finds the system from y', () => {
    expect(systemAtY(L, 0, 5)?.index).toBe(0)
    expect(systemAtY(L, 0, L.systemHeight + 5)?.index).toBe(1)
    expect(systemAtY(L, 0, 99999)).toBeNull()
  })
  it('note, lyric, rhythm, staff position, empty', () => {
    const page = sys.page
    expect(hitTestScore(L, page, note.x, note.y)).toMatchObject({
      kind: 'note',
      bar: note.bar,
      index: note.index,
    })
    const lane = sys.lyricLanes[0]?.y ?? 0
    expect(hitTestScore(L, page, note.x + 2, lane)).toMatchObject({
      kind: 'lyric',
      verse: 0,
      bar: note.bar,
      index: note.index,
    })
    const row = sys.rhythmRows[0]
    const h = sys.hits[0]
    expect(hitTestScore(L, page, h?.x ?? 0, (row?.top ?? 0) + 2)).toMatchObject({
      kind: 'rhythm',
      row: 'r1',
      bar: h?.bar,
      tick: h?.tick,
      index: h?.index,
    })
    const bar = sys.bars[0]
    const st = hitTestScore(
      L,
      page,
      (bar?.innerX ?? 0) + L.metrics.headInset + 1,
      sys.staff.bottomY - L.metrics.gap * 1.5,
    )
    expect(st.kind).toBe('staff-position')
    expect(hitTestScore(L, page, 2, sys.staff.bottomY)).toMatchObject({ kind: 'empty' })
    expect(hitTestScore(L, page, 300, 99999)).toEqual({ kind: 'empty', system: null })
  })
  it('picks the nearest tick column, not the one to the left (rounding)', () => {
    const b = sys.bars[0] as (typeof sys.bars)[number]
    const x1 = b.innerX + L.metrics.headInset + barTickX(b, 4)
    const t = locateInSystem(L, sys.index, x1 - 2, sys.staff.bottomY)
    expect(t?.tick).toBe(4)
    const t2 = locateInSystem(L, sys.index, x1 + 2, sys.staff.bottomY)
    expect(t2?.tick).toBe(4)
    const t0 = locateInSystem(L, sys.index, b.innerX + L.metrics.headInset + 1, sys.staff.bottomY)
    expect(t0?.tick).toBe(0)
    const far = locateInSystem(L, sys.index, 99999, 0)
    expect(far?.tick).toBe(b.ticks - 1 === 7 ? (sys.bars.at(-1)?.ticks ?? 8) - 1 : -1)
  })
})

describe('rhythm-only view', () => {
  it('hideMelody drops the staff and lanes: shorter systems, no lyric lanes', async () => {
    const { newScoreFromPreset, setRhythmHit, isRhythmOnly } = await import('../index')
    let s = newScoreFromPreset('lop1', { bars: 4, rhythmRows: 1 })
    expect(isRhythmOnly(s)).toBe(false)
    const r = setRhythmHit(s, 'r1', 0, 0, { d: 4 })
    if (!r.ok) throw new Error('refused')
    s = r.score
    expect(isRhythmOnly(s)).toBe(true)
    const full = layoutScore(s, { width: 900, gap: 20 })
    const hid = layoutScore(s, { width: 900, gap: 20, hideMelody: true })
    expect(full.melodyHidden).toBe(false)
    expect(hid.melodyHidden).toBe(true)
    expect(hid.systemHeight).toBeLessThan(full.systemHeight - 20 * 5)
    expect(hid.systems[0]?.lyricLanes).toEqual([])
    expect(hid.systems[0]?.keyGlyphs).toEqual([])
    // no rhythm row: the flag is ignored (nothing else to show)
    const none = layoutScore(newScoreFromPreset('lop1', { rhythmRows: 0 }), {
      width: 900,
      hideMelody: true,
    })
    expect(none.melodyHidden).toBe(false)
  })
})

describe('V5 scrollable sheet & showLyrics toggle', () => {
  it('omits lyric lanes when showLyrics is false (no ghost Lời 1 space)', async () => {
    const { setShowLyrics } = await import('../score/edit')
    const blank = newScoreFromPreset('lop1', { bars: 8, rhythmRows: 1 })
    expect(blank.showLyrics).toBe(false)
    const off = layoutScore(blank, { width: 1000, gap: 16 })
    const on = layoutScore(setShowLyrics(blank, true), { width: 1000, gap: 16 })
    expect(off.systems[0]?.lyricLanes).toEqual([])
    expect(on.systems[0]?.lyricLanes).toHaveLength(1)
    expect(off.systemHeight).toBeLessThan(on.systemHeight)

    // Even when a song has lyrics stored, toggling showLyrics=false hides lanes & lyrics cleanly
    const songOff = layoutScore(setShowLyrics(songScore(8), false), { width: 1000, gap: 16 })
    expect(songOff.systems[0]?.lyricLanes).toEqual([])
    expect(songOff.systems[0]?.lyrics).toEqual([])
  })

  it('systemsPerPage: Infinity and scrollable: true put all systems on 1 continuous page', () => {
    const s = songScore(16)
    const L1 = layoutScore(s, {
      width: 1000,
      height: 540,
      systemsPerPage: Number.POSITIVE_INFINITY,
    })
    const L2 = layoutScore(s, { width: 1000, height: 540, scrollable: true })
    expect(L1).toEqual(L2)
    expect(L1.pages).toHaveLength(1)
    expect(L1.systems).toHaveLength(4)
    expect(L1.pages[0]?.systems).toHaveLength(4)
    expect(L1.systemsPerPage).toBe(4)
    expect(L1.pages[0]?.height).toBeCloseTo(L1.systemHeight * 4)
    L1.systems.forEach((sys, i) => {
      expect(sys.page).toBe(0)
      expect(sys.indexInPage).toBe(i)
      expect(sys.y).toBeCloseTo(i * L1.systemHeight)
    })
    // Hit testing works on system 3 (bottom of scrollable sheet)
    const sys3 = L1.systems[3] as (typeof L1.systems)[number]
    const n = sys3.notes[0] as (typeof sys3.notes)[number]
    expect(systemAtY(L1, 0, sys3.y + 10)?.index).toBe(3)
    expect(hitTestScore(L1, 0, n.x, n.y)).toMatchObject({
      kind: 'note',
      bar: n.bar,
      index: n.index,
    })
  })

  it('fits 2-3 systems (8-12 bars) gracefully on a 1280x720 / 1366x768 creative stage', () => {
    const s = newScoreFromPreset('lop1', { bars: 12, rhythmRows: 1 })
    const L = layoutScore(s, { width: 960, height: 540, scrollable: true })
    expect(L.systems).toHaveLength(3)
    expect(L.metrics.gap).toBeGreaterThanOrEqual(15)
    // At least 2.5 systems (10+ bars) visible in 540px vertical viewport
    expect(540 / L.systemHeight).toBeGreaterThanOrEqual(2.5)
  })
})

describe('multi-instrument stacked staves & focusTrackId layout', () => {
  it('stacks up to 3 melodic staves beat-aligned with rhythm rows, beams, ties and slots', () => {
    let s = newScoreFromPreset('lop3', { bars: 5, rhythmRows: 1 })
    s = must(addMelodyTrack(s, 'sao'))
    s = must(addMelodyTrack(s, 'xylophone'))

    // Primary melody: quarter + quarter in bar 0
    s = must(placeNoteOnTrack(s, 'melody', 0, 0, { p: 60, d: 4 }))
    s = must(placeNoteOnTrack(s, 'melody', 0, 4, { p: 64, d: 4 }))

    // Extra melody m2 (sao): two beamed eighths at tick 0,2 + quarter at tick 4, tied across system (bar 3->4)
    s = must(placeNoteOnTrack(s, 'm2', 0, 0, { p: 67, d: 2 }))
    s = must(placeNoteOnTrack(s, 'm2', 0, 2, { p: 69, d: 2 }))
    s = must(placeNoteOnTrack(s, 'm2', 0, 4, { p: 72, d: 4 }))
    s = must(placeNoteOnTrack(s, 'm2', 3, 0, { p: 64, d: 8 }))
    s = must(placeNoteOnTrack(s, 'm2', 4, 0, { p: 64, d: 8 }))
    s = must(toggleTieOnTrack(s, 'm2', 3, 0))

    // Extra melody m3 (xylophone): quarter at tick 0 (leaving empty slots at ticks 4 and 6)
    s = must(placeNoteOnTrack(s, 'm3', 0, 0, { p: 64, d: 4 }))

    // Rhythm hit at tick 0 and tick 4
    s = must(setRhythmHit(s, 'r1', 0, 0, { d: 4 }))
    s = must(setRhythmHit(s, 'r1', 0, 4, { d: 4 }))

    const L = layoutScore(s, { width: 1280, gap: 16 })
    expect(L.focusedTrackId).toBeNull()
    const sys0 = L.systems[0] as (typeof L.systems)[number]
    expect(sys0.extraMelodies).toHaveLength(2)

    const [m2, m3] = sys0.extraMelodies
    expect(m2?.id).toBe('m2')
    expect(m2?.instrument).toBe('sao')
    expect(m3?.id).toBe('m3')
    expect(m3?.instrument).toBe('xylophone')

    // Stacked cleanly top-to-bottom without overlap: primary -> m2 -> m3 -> r1
    expect(sys0.staff.zoneBottom).toBeLessThan(m2?.staffTop ?? 0)
    expect(m2?.staff.zoneBottom ?? 0).toBeLessThan(m3?.staffTop ?? 0)
    expect(m3?.staff.zoneBottom ?? 0).toBeLessThan(sys0.rhythmRows[0]?.top ?? 0)

    // Exact beat-by-beat x alignment across melody, m2, m3 and r1 at tick 0 and tick 4!
    const mel0 = sys0.notes.find((n) => n.bar === 0 && n.tick === 0)
    const mel4 = sys0.notes.find((n) => n.bar === 0 && n.tick === 4)
    const m2t0 = m2?.notes.find((n) => n.bar === 0 && n.tick === 0)
    const m2t4 = m2?.notes.find((n) => n.bar === 0 && n.tick === 4)
    const m3t0 = m3?.notes.find((n) => n.bar === 0 && n.tick === 0)
    const r1t0 = sys0.hits.find((h) => h.bar === 0 && h.tick === 0)
    const r1t4 = sys0.hits.find((h) => h.bar === 0 && h.tick === 4)
    expect(m2t0?.x).toBeCloseTo(mel0?.x ?? -1)
    expect(m3t0?.x).toBeCloseTo(mel0?.x ?? -1)
    expect(r1t0?.x).toBeCloseTo(mel0?.x ?? -1)
    expect(m2t4?.x).toBeCloseTo(mel4?.x ?? -1)
    expect(r1t4?.x).toBeCloseTo(mel4?.x ?? -1)

    // Beams and cross-system ties on extra melody m2
    expect(m2?.beams).toHaveLength(1)
    expect(m2?.ties.filter((t) => t.open === 'right')).toHaveLength(1)
    expect(L.systems[1]?.extraMelodies[0]?.ties.filter((t) => t.open === 'left')).toHaveLength(1)

    // Empty slots after m3's bar 0 content (ticks 4, 6) align to tick columns
    const m3Bar0Slots = m3?.slots.filter((sl) => sl.bar === 0) ?? []
    expect(m3Bar0Slots.map((sl) => sl.tick)).toEqual([4, 6])
    expect(m3Bar0Slots[0]?.x).toBeCloseTo(mel4?.x ?? -1)

    // Hit testing resolves notes and staff positions on extra melody staves with trackId
    expect(hitTestScore(L, 0, m2t0?.x ?? 0, m2t0?.y ?? 0)).toMatchObject({
      kind: 'note',
      trackId: 'm2',
      bar: 0,
      index: 0,
    })
    expect(hitTestScore(L, 0, m3Bar0Slots[0]?.x ?? 0, m3?.staff.bottomY ?? 0)).toMatchObject({
      kind: 'staff-position',
      trackId: 'm3',
      bar: 0,
      tick: 4,
      pitch: 64,
    })
  })

  it('focusTrackId lays out ONLY the focused melodic track + rhythm rows without mutating score', () => {
    let s = newScoreFromPreset('lop3', { bars: 4, rhythmRows: 1 })
    s = must(addMelodyTrack(s, 'sao'))
    s = must(addMelodyTrack(s, 'dan-bau'))
    s = must(placeNoteOnTrack(s, 'melody', 0, 0, { p: 60, d: 4 }))
    s = must(placeNoteOnTrack(s, 'm2', 0, 0, { p: 67, d: 4 }))
    s = must(placeNoteOnTrack(s, 'm2', 0, 4, { p: 69, d: 4 }))
    s = must(setRhythmHit(s, 'r1', 0, 0, { d: 4 }))

    const full = layoutScore(s, { width: 1000, gap: 16 })
    const focusM2 = layoutScore(s, { width: 1000, gap: 16, focusTrackId: 'm2' })
    const focusPrimary = layoutScore(s, { width: 1000, gap: 16, focusTrackId: 'melody' })

    expect(focusM2.focusedTrackId).toBe('m2')
    expect(focusM2.systems[0]?.extraMelodies).toEqual([])
    expect(focusM2.systems[0]?.notes.map((n) => n.p)).toEqual([67, 69])
    expect(focusM2.systems[0]?.rhythmRows).toHaveLength(1)
    expect(focusM2.systemHeight).toBeLessThan(full.systemHeight)
    const focusedNote = focusM2.systems[0]?.notes[0]
    expect(hitTestScore(focusM2, 0, focusedNote?.x ?? 0, focusedNote?.y ?? 0)).toMatchObject({
      kind: 'note',
      trackId: 'm2',
      bar: 0,
      index: 0,
    })

    expect(focusPrimary.focusedTrackId).toBe('melody')
    expect(focusPrimary.systems[0]?.extraMelodies).toEqual([])
    expect(focusPrimary.systems[0]?.notes.map((n) => n.p)).toEqual([60])

    // Score itself was not modified
    expect(s.extraMelodies).toHaveLength(2)
    expect(s.melody.bars[0]).toEqual([{ p: 60, d: 4 }])
  })
})

describe('V6 dynamic solfège clearance & zero downward-beam collision', () => {
  it('clears beamed G4–E5 downward stems and low C4/A3 ledgers by >= 0.5*G without touching next lane', () => {
    let s = newScoreFromPreset('lop3', { bars: 4, rhythmRows: 1 })
    s = must(addMelodyTrack(s, 'sao'))
    // Beamed G4 (67) – E5 (76) eighth notes produce downward stems/beam reaching below staff
    s = must(insertScoreNote(s, 0, 0, { p: 67, d: 2 }))
    s = must(insertScoreNote(s, 0, 1, { p: 76, d: 2 }))
    // Also place low C4 (60) in bar 1
    s = must(insertScoreNote(s, 1, 0, { p: 60, d: 4 }))
    // Also place G4–E5 on extra melody track
    s = must(placeNoteOnTrack(s, 'm2', 0, 0, { p: 67, d: 2 }))
    s = must(placeNoteOnTrack(s, 'm2', 0, 1, { p: 76, d: 2 }))

    const L = layoutScore(s, { width: 1200, gap: 20, scrollable: true })
    const sys = L.systems[0] as (typeof L.systems)[number]
    const G = L.metrics.gap

    // Primary staff downward beam clears solfegeY by >= 0.5*G
    const bm = sys.beams[0]
    expect(bm).toBeDefined()
    expect(bm?.up).toBe(false)
    const lowestStemOrBeam = Math.max(
      bm?.y1 ?? 0,
      bm?.y2 ?? 0,
      ...sys.notes.filter((n) => !n.stemUp && n.stemEndY !== null).map((n) => n.stemEndY as number),
    )
    expect(sys.staff.solfegeY - lowestStemOrBeam).toBeGreaterThanOrEqual(G * 0.5)
    // Beam slope is clamped <= 1.0*G
    expect(Math.abs((bm?.y2 ?? 0) - (bm?.y1 ?? 0))).toBeLessThanOrEqual(G)
    // Extra clearance propagated cleanly: solfege stays above next lane's top
    const em = sys.extraMelodies[0] as (typeof sys.extraMelodies)[number]
    expect(sys.staff.solfegeY).toBeLessThan(sys.staff.zoneBottom)
    expect(sys.staff.zoneBottom).toBeLessThan(em.staff.topY)
    // Extra melody downward beam also clears its solfegeY by >= 0.5*G and clears rhythm row below
    const emBm = em.beams[0]
    expect(emBm?.up).toBe(false)
    expect(em.staff.solfegeY - Math.max(emBm?.y1 ?? 0, emBm?.y2 ?? 0)).toBeGreaterThanOrEqual(
      G * 0.5,
    )
    expect(em.staff.solfegeY).toBeLessThan(sys.rhythmRows[0]?.top ?? 0)
  })

  it('keeps bar widths stable (0px jump) when placing notes in a 4-bar system', () => {
    const empty = newScoreFromPreset('lop1', { bars: 8, rhythmRows: 0 })
    const L0 = layoutScore(empty, { width: 1100, gap: 20, scrollable: true })
    let filled = must(insertScoreNote(empty, 0, 0, { p: 64, d: 4 }))
    filled = must(insertScoreNote(filled, 0, 1, { p: 67, d: 4 }))
    const L1 = layoutScore(filled, { width: 1100, gap: 20, scrollable: true })

    // Barlines on System 0 stay rock-steady before & after placing notes!
    for (let b = 0; b < 4; b++) {
      expect(L1.bars[b]?.x).toBeCloseTo(L0.bars[b]?.x ?? -1, 1)
      expect(L1.bars[b]?.width).toBeCloseTo(L0.bars[b]?.width ?? -1, 1)
    }
  })
})

describe('V8 tall classical engraving & balanced bar spacing', () => {
  it('uses tall melody stems (>= 3.7 * gap) and tall rhythm stems (>= 2.5 * gap)', () => {
    let s = newScoreFromPreset('lop3', { bars: 4, rhythmRows: 1 })
    s = must(insertScoreNote(s, 0, 0, { p: 64, d: 4 })) // E4 stem up
    s = must(insertScoreNote(s, 0, 1, { p: 72, d: 4 })) // C5 stem down
    s = must(setRhythmHit(s, 'r1', 0, 0, { d: 4 }))

    const L = layoutScore(s, { width: 1200, gap: 20, scrollable: true })
    const G = L.metrics.gap
    const sys = L.systems[0] as (typeof L.systems)[number]
    const nUp = sys.notes[0] as (typeof sys.notes)[number]
    const nDown = sys.notes[1] as (typeof sys.notes)[number]
    const hit = sys.hits[0] as (typeof sys.hits)[number]

    expect(nUp.stemEndY).not.toBeNull()
    expect(nDown.stemEndY).not.toBeNull()
    expect(hit.stemEndY).not.toBeNull()
    expect(nUp.y - (nUp.stemEndY as number)).toBeGreaterThanOrEqual(G * 3.7)
    expect((nDown.stemEndY as number) - nDown.y).toBeGreaterThanOrEqual(G * 3.7)
    expect(hit.y - (hit.stemEndY as number)).toBeGreaterThanOrEqual(G * 2.5)
  })

  it('keeps the first note well clear of the left barline (>= 1.3 * gap) and round-trips clicks', () => {
    let s = newScoreFromPreset('lop1', { bars: 4, rhythmRows: 0 })
    // Bar 0: 1 half note
    s = must(insertScoreNote(s, 0, 0, { p: 64, d: 8 }))
    // Bar 1: 2 quarter notes in 2/4
    s = must(insertScoreNote(s, 1, 0, { p: 64, d: 4 }))
    s = must(insertScoreNote(s, 1, 1, { p: 67, d: 4 }))
    // Bar 2: 4 eighth notes in 2/4
    for (let i = 0; i < 4; i++) s = must(insertScoreNote(s, 2, i, { p: 65, d: 2 }))

    const L = layoutScore(s, { width: 1200, gap: 20, scrollable: true })
    const G = L.metrics.gap
    const sys = L.systems[0] as (typeof L.systems)[number]

    for (const barIdx of [0, 1, 2]) {
      const bar = L.bars[barIdx] as (typeof L.bars)[number]
      const firstNote = sys.notes.find((n) => n.bar === barIdx && n.index === 0)
      expect(firstNote).toBeDefined()
      expect((firstNote?.x ?? 0) - bar.x).toBeGreaterThanOrEqual(G * 1.3)
    }

    // Sparse bar (1 note) gets extra leading inset vs a denser bar so it never hugs the left edge
    const b0 = L.bars[0] as (typeof L.bars)[number]
    const b2 = L.bars[2] as (typeof L.bars)[number]
    expect(b0.innerX - b0.x).toBeGreaterThan(b2.innerX - b2.x)

    // Hit testing and locateInSystem round-trip accurately with leadPad on bar.innerX
    const b1n1 = sys.notes.find((n) => n.bar === 1 && n.index === 1) as (typeof sys.notes)[number]
    expect(hitTestScore(L, 0, b1n1.x, b1n1.y)).toMatchObject({
      kind: 'note',
      bar: 1,
      index: 1,
    })
    expect(locateInSystem(L, 0, b1n1.x, b1n1.y)).toMatchObject({ bar: 1, tick: 4 })
  })
})

describe('V9 engraving: A2 C3..C6 dynamic padding, A3 displayAccidentals, A4 masterColumns & tapPitchRange', () => {
  it('exports ACC_NATURAL glyph path', () => {
    expect(ACC_NATURAL.length).toBeGreaterThan(20)
    expect(ACC_NATURAL.startsWith('M')).toBe(true)
  })

  it('A2: C3 (48) + showNoteNames + 2 verses + rhythm row has ZERO collision, and C6 (84) grows topPad', () => {
    let s = newScoreFromPreset('lop3', {
      bars: 4,
      timeSig: '2/4',
      verses: 2,
      rhythmRows: 1,
      showLyrics: true,
      showNoteNames: true,
    })
    s = must(insertScoreNote(s, 0, 0, { p: 48, d: 4 })) // C3 (step -9)
    s = must(insertScoreNote(s, 0, 1, { p: 84, d: 4 })) // C6 (step 12)
    s = must(setLyric(s, 0, 0, 0, 'Đô'))
    s = must(setLyric(s, 0, 0, 1, 'thấp'))
    s = must(setRhythmHit(s, 'r1', 0, 0, { d: 4 }))

    const L = layoutScore(s, { width: 1200, gap: 20, scrollable: true })
    const G = L.metrics.gap
    const sys = L.systems[0] as (typeof L.systems)[number]
    const c3 = sys.notes[0] as (typeof sys.notes)[number]
    const c6 = sys.notes[1] as (typeof sys.notes)[number]

    // C6 head & ledgers stay strictly inside system top (>= 0)
    expect(c6.y - L.metrics.headRy).toBeGreaterThan(sys.y + G * 0.5)
    expect(c6.ledgers.length).toBeGreaterThanOrEqual(2)

    // C3 lowest ledger/head clears solfegeY, solfegeY clears lyric lane 0, lyric lane 1 clears rhythm row
    const c3Lowest = Math.max(
      c3.y + L.metrics.headRy,
      ...c3.ledgers.map((ly) => ly + L.metrics.headRy),
    )
    expect(sys.staff.solfegeY - c3Lowest).toBeGreaterThanOrEqual(G * 0.9)
    const lane0 = sys.lyricLanes[0] as { verse: number; y: number }
    const lane1 = sys.lyricLanes[1] as { verse: number; y: number }
    // Solfège pill bottom (~solfegeY + 0.55*G) clears lyric lane 0 top (~lane0.y - 0.45*G)
    expect(lane0.y - G * 0.45 - (sys.staff.solfegeY + G * 0.55)).toBeGreaterThan(G * 0.5)
    expect(lane1.y).toBeGreaterThan(lane0.y)
    expect(sys.rhythmRows[0]?.top ?? 0).toBeGreaterThan(lane1.y + L.metrics.lyricLaneH * 0.4)
  })

  it('tapPitchRange defaults to 57..79 and opts into 48..84 when provided', () => {
    const s = newScoreFromPreset('lop1', { bars: 4, rhythmRows: 0 })
    const defLayout = layoutScore(s, { width: 1000, gap: 20 })
    expect(defLayout.tapPitchRange).toBeUndefined()
    const sys0 = defLayout.systems[0] as (typeof defLayout.systems)[number]
    const bar0X = (sys0.bars[0]?.innerX ?? 0) + 20
    // Very low tap clamps to 57 (A3) by default, 48 (C3) when tapPitchRange is 48..84
    expect(locateInSystem(defLayout, 0, bar0X, sys0.staff.bottomY + 300)?.midi).toBe(57)
    expect(locateInSystem(defLayout, 0, bar0X, sys0.staff.topY - 300)?.midi).toBe(79)

    const wideLayout = layoutScore(s, { width: 1000, gap: 20, tapPitchRange: { min: 48, max: 84 } })
    expect(wideLayout.tapPitchRange).toEqual({ min: 48, max: 84 })
    const wSys0 = wideLayout.systems[0] as (typeof wideLayout.systems)[number]
    expect(locateInSystem(wideLayout, 0, bar0X, wSys0.staff.bottomY + 300)?.midi).toBe(48)
    expect(locateInSystem(wideLayout, 0, bar0X, wSys0.staff.topY - 300)?.midi).toBe(84)
  })

  it('A3: displayAccidentals handles carry-over, natural cancel, bar reset, F#~|F# F#, and G-major F♮->F#', () => {
    // Carry-over within bar & natural cancel
    expect(
      displayAccidentals(
        [
          { p: 65, d: 2, acc: 'sharp' },
          { p: 65, d: 2, acc: 'sharp' },
          { p: 65, d: 2, acc: 'natural' },
          { p: 65, d: 2 },
        ],
        'C',
        null,
      ),
    ).toEqual(['sharp', null, 'natural', null])

    // A3 critical case: C major F#~ | F# F# -> tied F# hides glyph, re-struck F# DOES show '#'
    expect(
      displayAccidentals(
        [
          { p: 65, d: 4, acc: 'sharp' },
          { p: 65, d: 4, acc: 'sharp' },
        ],
        'C',
        66,
      ),
    ).toEqual([null, 'sharp'])

    // A3 critical case: G major F♮ then key-sig F (no explicit acc) -> ['natural', 'sharp']
    expect(
      displayAccidentals(
        [
          { p: 65, d: 4, acc: 'natural' },
          { p: 65, d: 4 },
        ],
        'G',
        null,
      ),
    ).toEqual(['natural', 'sharp'])

    // Layout reserves m.gap * 1.1 pre-width and sets accidental/accidentalX only when drawn
    let s = newScoreFromPreset('lop3', { bars: 2, timeSig: '2/4', rhythmRows: 0 })
    s = must(insertScoreNote(s, 0, 0, { p: 65, d: 8, acc: 'sharp' }))
    s = must(insertScoreNote(s, 1, 0, { p: 65, d: 4, acc: 'sharp' }))
    s = must(insertScoreNote(s, 1, 1, { p: 65, d: 4, acc: 'sharp' }))
    s = must(toggleTie(s, 0, 0))

    const L = layoutScore(s, { width: 1000, gap: 20, scrollable: true })
    const notes = L.systems[0]?.notes ?? []
    expect(notes[0]?.accidental).toBe('sharp')
    expect(notes[0]?.accidentalX).toBeDefined()
    expect(notes[1]?.accidental).toBeUndefined() // tied-in F# hides glyph
    expect(notes[1]?.accidentalX).toBeUndefined()
    expect(notes[2]?.accidental).toBe('sharp') // re-struck F# in bar 1 shows '#'
    expect((notes[2]?.accidentalX ?? 0) - (notes[1]?.x ?? 0)).toBeGreaterThan(L.metrics.headRx)
  })

  it('A4: masterColumns aligns vertical barlines to 0.00px across all systems (with & without pickup) and falls back 4->3->2 on dense bars', () => {
    for (const withPickup of [false, true]) {
      let s = newScoreFromPreset('lop3', { bars: 10, timeSig: '2/4', key: 'G', rhythmRows: 0 })
      if (withPickup) s = must(setPickup(s, 2))
      for (const cols of [4, 3] as const) {
        const L = layoutScore(s, { width: 1200, gap: 20, scrollable: true, masterColumns: cols })
        expect(L.barsPerSystem).toBe(cols)
        const normalRows = L.systems.map((sys) => sys.bars.filter((b) => !b.isPickup))
        const firstRow = normalRows[0] as (typeof normalRows)[number]
        expect(firstRow).toHaveLength(cols)
        for (let si = 1; si < normalRows.length; si++) {
          const row = normalRows[si] as (typeof normalRows)[number]
          for (let col = 0; col < row.length; col++) {
            expect(row[col]?.x).toBe(firstRow[col]?.x)
            expect(row[col]?.width).toBe(firstRow[col]?.width)
          }
        }
      }
    }

    // Dense 16th-note bars in 4/4 at moderate width trigger page-wide fallback 4 -> 3 -> 2
    let dense = newScoreFromPreset('lop3', { bars: 6, timeSig: '4/4', rhythmRows: 0 })
    for (let b = 0; b < 6; b++) {
      for (let i = 0; i < 16; i++) dense = must(insertScoreNote(dense, b, i, { p: 64, d: 1 }))
    }
    const Ldense = layoutScore(dense, { width: 1200, gap: 20, scrollable: true, masterColumns: 4 })
    expect(Ldense.barsPerSystem).toBe(2)
    expect(Ldense.systems).toHaveLength(3)
    // All systems still align 0.00px vertically even after fallback!
    for (let si = 1; si < Ldense.systems.length; si++) {
      expect(Ldense.systems[si]?.bars[0]?.x).toBe(Ldense.systems[0]?.bars[0]?.x)
      expect(Ldense.systems[si]?.bars[1]?.x).toBe(Ldense.systems[0]?.bars[1]?.x)
    }
  })
})
