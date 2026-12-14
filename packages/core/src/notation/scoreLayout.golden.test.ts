import type { Score } from '@vonhac/contracts'
import { describe, expect, it } from 'vitest'
import { applyBeatPreset } from '../score/beatPresets'
import {
  addMelodyTrack,
  insertScoreNote,
  placeNoteOnTrack,
  setLyric,
  setRhythmHit,
  setShowLyrics,
  toggleTie,
} from '../score/edit'
import { insertMotif } from '../score/motifs'
import { newScoreFromPreset } from '../score/presets'
import { must, songScore } from '../score/testing'
import { setRowSyllables } from '../score/text'
import { layoutScore, type ScoreLayoutOptions } from './scoreLayout'
import { SCORE_LAYOUT_GOLDEN_JSON } from './scoreLayout.golden.fixture'

interface GoldenCase {
  name: string
  score: () => Score
  opts: ScoreLayoutOptions
}

function lyricsAndRhythmSyllablesScore(): Score {
  let s = newScoreFromPreset('lop2', {
    title: 'Bài hát có lời và âm hình',
    timeSig: '2/4',
    key: 'G',
    bars: 8,
    verses: 1,
    rhythmRows: 1,
  })
  const pitches = [62, 64, 67, 69, 71, 69, 67, 64]
  const words = ['Trời', 'xanh', 'mây', 'trắng', 'nắng', 'vàng', 'lung', 'linh']
  for (let b = 0; b < 8; b++) {
    if (b === 3) {
      s = must(insertScoreNote(s, b, 0, { p: 67, d: 4 }))
      s = must(insertScoreNote(s, b, 1, { p: null, d: 4 }))
      s = must(setLyric(s, b, 0, 0, 'ơi'))
    } else if (b === 4) {
      s = must(insertScoreNote(s, b, 0, { p: 69, d: 4 }))
      s = must(insertScoreNote(s, b, 1, { p: 69, d: 4 }))
      s = must(toggleTie(s, b, 0))
      s = must(setLyric(s, b, 0, 0, 'ngân'))
    } else {
      s = must(insertScoreNote(s, b, 0, { p: pitches[b % pitches.length] as number, d: 4 }))
      s = must(insertScoreNote(s, b, 1, { p: pitches[(b + 1) % pitches.length] as number, d: 4 }))
      s = must(setLyric(s, b, 0, 0, words[b % words.length] as string))
      s = must(setLyric(s, b, 1, 0, words[(b + 1) % words.length] as string))
    }
    s = must(setRhythmHit(s, 'r1', b, 0, { d: 4 }))
    s = must(setRhythmHit(s, 'r1', b, 4, { d: 4, rest: b % 2 === 1 ? true : undefined }))
  }
  s = setRowSyllables(s, 'r1', true)
  return s
}

function ensembleScore(): Score {
  let s = newScoreFromPreset('lop3', {
    title: 'Hòa tấu nhiều bè',
    timeSig: '2/4',
    key: 'C',
    bars: 8,
    verses: 1,
    rhythmRows: 1,
  })
  s = applyBeatPreset(s, 'vui-tuoi')
  s = must(addMelodyTrack(s, 'sao'))
  s = must(addMelodyTrack(s, 'dan-bau'))
  s = setShowLyrics(s, true)
  // Span full V8 comfortable range A3 (57) .. G5 (79), including downward beams
  const prim = [57, 60, 64, 67, 72, 76, 79, 72]
  const m2 = [64, 67, 72, 76, 79, 76, 72, 67]
  const m3 = [57, 59, 60, 62, 64, 65, 67, 60]
  for (let b = 0; b < 8; b++) {
    if (b % 2 === 0) {
      s = must(insertScoreNote(s, b, 0, { p: prim[b] as number, d: 2 }))
      s = must(insertScoreNote(s, b, 1, { p: prim[(b + 1) % 8] as number, d: 2 }))
      s = must(insertScoreNote(s, b, 2, { p: prim[(b + 2) % 8] as number, d: 4 }))
    } else {
      s = must(insertScoreNote(s, b, 0, { p: prim[b] as number, d: 4 }))
      s = must(insertScoreNote(s, b, 1, { p: prim[(b + 1) % 8] as number, d: 4 }))
    }
    s = must(setLyric(s, b, 0, 0, `ca${b + 1}`))
    s = must(placeNoteOnTrack(s, 'm2', b, 0, { p: m2[b] as number, d: 4 }))
    s = must(placeNoteOnTrack(s, 'm2', b, 4, { p: m2[(b + 1) % 8] as number, d: 4 }))
    s = must(placeNoteOnTrack(s, 'm3', b, 0, { p: m3[b] as number, d: 8 }))
  }
  return s
}

export const GOLDEN_CASES: readonly GoldenCase[] = [
  {
    name: 'preset-lop1-blank-gap20-paged',
    score: () => newScoreFromPreset('lop1'),
    opts: { width: 1200, gap: 20 },
  },
  {
    name: 'preset-lop2-34-motifs-gap14-scrollable',
    score: () => {
      let s = newScoreFromPreset('lop2', { timeSig: '3/4', key: 'G', bars: 6 })
      s = must(insertMotif(s, 'buoc-len', 0))
      s = must(insertMotif(s, 'nhay-coc', 2))
      s = must(insertMotif(s, 'ket-em', 4))
      return applyBeatPreset(s, 'dieu-nhay-34')
    },
    opts: { width: 1000, gap: 14, scrollable: true },
  },
  {
    name: 'preset-lop3-44-motifs-gap20-scrollable',
    score: () => {
      let s = newScoreFromPreset('lop3', { timeSig: '4/4', key: 'D', bars: 8 })
      s = must(insertMotif(s, 'chim-hot', 0))
      s = must(insertMotif(s, 'song-vo', 2))
      s = must(insertMotif(s, 'khuc-vui', 4))
      s = must(insertMotif(s, 'ket-em', 6))
      return applyBeatPreset(s, 'dan-ca-44')
    },
    opts: { width: 1280, gap: 20, scrollable: true },
  },
  {
    name: 'song-pickup-2verses-rhythm-gap20-paged',
    score: () => songScore(16),
    opts: { width: 1280, gap: 20 },
  },
  {
    name: 'song-pickup-2verses-rhythm-gap14-scrollable',
    score: () => songScore(16),
    opts: { width: 1040, gap: 14, scrollable: true },
  },
  {
    name: 'lyrics-1verse-rhythm-syllables-gap20-paged',
    score: lyricsAndRhythmSyllablesScore,
    opts: { width: 1120, gap: 20 },
  },
  {
    name: 'ensemble-extra-melodies-57-79-gap20-paged',
    score: ensembleScore,
    opts: { width: 1280, gap: 20 },
  },
  {
    name: 'ensemble-extra-melodies-57-79-gap14-scrollable',
    score: ensembleScore,
    opts: { width: 1080, gap: 14, scrollable: true },
  },
  {
    name: 'rhythm-only-hidden-melody-gap20-paged',
    score: () => {
      const s = newScoreFromPreset('lop1', { bars: 8, timeSig: '2/4', rhythmRows: 0 })
      return applyBeatPreset(s, 'trong-hoi')
    },
    opts: { width: 1000, gap: 20, hideMelody: true },
  },
  {
    name: 'auto-gap-height-paged',
    score: () => songScore(8),
    opts: { width: 1200, height: 640 },
  },
]

describe('M10 golden layoutScore snapshots (base 8610d83, 57..79, exact 0px equality)', () => {
  for (const tc of GOLDEN_CASES) {
    it(`matches base 8610d83 byte-identically: ${tc.name}`, () => {
      const raw = SCORE_LAYOUT_GOLDEN_JSON[tc.name]
      expect(raw).toBeDefined()
      const actual = layoutScore(tc.score(), tc.opts)
      expect(actual).toEqual(JSON.parse(raw as string))
    })
  }
})
