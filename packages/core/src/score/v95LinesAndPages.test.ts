import { describe, expect, it } from 'vitest'
import { layoutScore } from '../notation/scoreLayout'
import {
  activeMusicPageIdOf,
  addMusicPage,
  listMusicPages,
  removeMusicPage,
  renameMusicPage,
  switchMusicPage,
} from './bookPages'
import {
  addBarToLine,
  appendLine,
  effectiveLineBars,
  insertScoreNote,
  removeBarFromLine,
  removeLine,
  setLineInstrument,
  setShowHandSigns,
} from './edit'
import { newScoreFromPreset } from './presets'
import { must } from './testing'
import { buildPlayTimeline } from './timeline'

describe('V9.5 Ring-0: per-line flexible measures, per-line instruments & multi-music-page workbook', () => {
  it('adds and removes bars independently per line without wrapping onto new lines', () => {
    let s = newScoreFromPreset('lop2', { bars: 4 })
    s = must(appendLine(s, 3, 'sao'))
    expect(effectiveLineBars(s)).toEqual([4, 3])
    expect(s.lineInstruments).toEqual(['piano', 'sao'])

    // Add 2 bars directly onto Line 0 -> [6, 3]
    s = must(addBarToLine(s, 0))
    s = must(addBarToLine(s, 0))
    expect(effectiveLineBars(s)).toEqual([6, 3])
    expect(s.melody.bars.length).toBe(9)

    // Scrollable layout packs strictly into 2 systems: 6 bars on system 0, 3 bars on system 1!
    const layout = layoutScore(s, { width: 1100, scrollable: true, masterColumns: 4 })
    expect(layout.systems.length).toBe(2)
    expect(layout.systems[0]?.bars.length).toBe(6)
    expect(layout.systems[1]?.bars.length).toBe(3)

    // Remove 1 bar from Line 1 -> [6, 2]
    s = must(removeBarFromLine(s, 1))
    expect(effectiveLineBars(s)).toEqual([6, 2])

    // Delete Line 0 -> keeps only Line 1's 2 bars and its 'sao' instrument!
    s = must(removeLine(s, 0))
    expect(effectiveLineBars(s)).toEqual([2])
    expect(s.lineInstruments).toEqual(['sao'])
  })

  it('plays each line with its assigned per-line melodic instrument timbre', () => {
    let s = newScoreFromPreset('lop2', { bars: 2, timeSig: '2/4' })
    s = { ...s, lineBars: [1, 1], hideMelodyBadge: true }
    s = must(insertScoreNote(s, 0, 0, { p: 60, d: 4 }))
    s = must(insertScoreNote(s, 1, 0, { p: 67, d: 4 }))
    s = must(setLineInstrument(s, 1, 'dan-bau'))
    s = setShowHandSigns(s, true)
    expect(s.showHandSigns).toBe(true)
    expect(s.lineInstruments).toEqual([null, 'dan-bau'])

    const tl = buildPlayTimeline(s, 96)
    const noteEvents = tl.events.filter((e) => !e.rest && e.midi !== null)
    expect(noteEvents).toHaveLength(2)
    expect(noteEvents[0]?.instrument).toBe('dan-bau') // primary fallback updated cleanly when line 0 is null
    expect(noteEvents[1]?.instrument).toBe('dan-bau')

    // Explicitly assign xylophone to line 0 -> line 0 plays xylophone, line 1 plays dan-bau
    s = must(setLineInstrument(s, 0, 'xylophone'))
    const tl2 = buildPlayTimeline(s, 96)
    const ev2 = tl2.events.filter((e) => !e.rest && e.midi !== null)
    expect(ev2[0]?.instrument).toBe('xylophone')
    expect(ev2[1]?.instrument).toBe('dan-bau')
  })

  it('supports adding, switching, renaming and removing multiple music pages inside one workbook', () => {
    let s = newScoreFromPreset('lop2', { bars: 4, title: 'Vở dạy Lớp 2A' })
    s = must(insertScoreNote(s, 0, 0, { p: 64, d: 4 }))
    expect(listMusicPages(s)).toHaveLength(1)
    expect(activeMusicPageIdOf(s)).toBe('music-1')

    // Add Trang nhạc 2 -> active page switches to blank music-2 while music-1 keeps its note
    s = must(addMusicPage(s))
    expect(listMusicPages(s)).toHaveLength(2)
    expect(activeMusicPageIdOf(s)).toBe('music-2')
    expect(s.melody.bars[0]).toHaveLength(0)
    expect(s.hideMelodyBadge).toBe(true)

    // Place a different note on Trang nhạc 2 and rename it
    s = must(insertScoreNote(s, 0, 0, { p: 72, d: 8 }))
    s = must(renameMusicPage(s, 'music-2', 'Bài tập gõ phách'))
    expect(listMusicPages(s).find((p) => p.id === 'music-2')?.title).toBe('Bài tập gõ phách')

    // Switch back to Trang nhạc 1 -> restores pitch 64!
    s = must(switchMusicPage(s, 'music-1'))
    expect(activeMusicPageIdOf(s)).toBe('music-1')
    expect(s.melody.bars[0]?.[0]?.p).toBe(64)

    // Switch back to Trang nhạc 2 -> restores pitch 72!
    s = must(switchMusicPage(s, 'music-2'))
    expect(s.melody.bars[0]?.[0]?.p).toBe(72)

    // Remove Trang nhạc 2 -> falls back cleanly to Trang nhạc 1 with pitch 64 intact!
    s = must(removeMusicPage(s, 'music-2'))
    expect(listMusicPages(s)).toHaveLength(1)
    expect(s.melody.bars[0]?.[0]?.p).toBe(64)
  })
})
