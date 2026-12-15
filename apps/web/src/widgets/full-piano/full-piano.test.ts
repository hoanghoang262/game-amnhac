import { PERC_IDS } from '@vonhac/contracts'
import { MIDI_C3, MIDI_C4, MIDI_C5, MIDI_C6 } from '@vonhac/core'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { createFreshDraftScore, PERC_HIT_TAGS } from '@/entities/instrument-draft'
import { DanBauSurface } from './DanBauSurface'
import { FluteSurface } from './FluteSurface'
import { FullPiano } from './FullPiano'
import { InstrumentScoreStage } from './InstrumentScoreStage'
import { computeWheelSlot, InstrumentWheel } from './InstrumentWheel'
import {
  clampKeyFocusOctave,
  codeToMidi,
  codeToOctaveShift,
  codeToPercId,
  defaultFullStartOctave,
  formatFullKeyLabel,
  formatKeyboardZoneRange,
  getPlaygroundInstrumentMeta,
  graduatedRatio,
  isEditableTarget,
  midiToKeyCap,
  midiToStaffNote,
  PERCUSSION_PADS,
  PLAYGROUND_INSTRUMENTS,
  type PlaygroundInstrumentId,
  percIdToMeta,
  resolvePlaygroundInstrument,
  shiftFullStartOctave,
  shiftKeyboardFocus,
  sliceFullOctaveWindow,
} from './keyboardMap'
import { LiveBeatStage } from './LiveBeatStage'
import { LiveStaff } from './LiveStaff'
import { XylophoneSurface } from './XylophoneSurface'

const OS_EMOJI_RE = /\p{Extended_Pictographic}/u

describe('full-piano octave window slicing', () => {
  it('defaults to 2 octaves C4..C6 (15 white keys, 10 black keys)', () => {
    const start = defaultFullStartOctave(2)
    expect(start).toBe(4)
    const win = sliceFullOctaveWindow(2, start)
    expect(win.minMidi).toBe(MIDI_C4)
    expect(win.maxMidi).toBe(MIDI_C6)
    expect(win.whiteCount).toBe(15)
    expect(win.blacks).toHaveLength(10)
    expect(win.canShiftLeft).toBe(true)
    expect(win.canShiftRight).toBe(false)
  })

  it('supports 1, 2, and 3 octave windows with clamped shifting', () => {
    expect(sliceFullOctaveWindow(1, 3).keys).toHaveLength(13)
    expect(sliceFullOctaveWindow(2, 3).keys).toHaveLength(25)
    expect(sliceFullOctaveWindow(3, 3).keys).toHaveLength(37)
    expect(shiftFullStartOctave(1, 3, -1)).toBe(3)
    expect(shiftFullStartOctave(1, 5, 1)).toBe(5)
    expect(shiftFullStartOctave(2, 4, -1)).toBe(3)
    expect(shiftFullStartOctave(3, 3, 1)).toBe(3)
  })
})

describe('full-piano computer keyboard to MIDI mapping', () => {
  it('maps white keys A S D F G H J K L relative to the window start octave', () => {
    expect(codeToMidi('KeyA', 4)).toBe(60) // C4
    expect(codeToMidi('KeyS', 4)).toBe(62) // D4
    expect(codeToMidi('KeyD', 4)).toBe(64) // E4
    expect(codeToMidi('KeyF', 4)).toBe(65) // F4
    expect(codeToMidi('KeyG', 4)).toBe(67) // G4
    expect(codeToMidi('KeyH', 4)).toBe(69) // A4
    expect(codeToMidi('KeyJ', 4)).toBe(71) // B4
    expect(codeToMidi('KeyK', 4)).toBe(72) // C5
    expect(codeToMidi('KeyL', 4)).toBe(74) // D5
  })

  it('maps black keys W E T Y U O P relative to the window start octave', () => {
    expect(codeToMidi('KeyW', 4)).toBe(61) // C#4
    expect(codeToMidi('KeyE', 4)).toBe(63) // D#4
    expect(codeToMidi('KeyT', 4)).toBe(66) // F#4
    expect(codeToMidi('KeyY', 4)).toBe(68) // G#4
    expect(codeToMidi('KeyU', 4)).toBe(70) // A#4
    expect(codeToMidi('KeyO', 4)).toBe(73) // C#5
    expect(codeToMidi('KeyP', 4)).toBe(75) // D#5
  })

  it('adapts to octave shifts and clips notes above C6', () => {
    expect(codeToMidi('KeyA', 3)).toBe(MIDI_C3)
    expect(codeToMidi('KeyA', 5)).toBe(MIDI_C5)
    expect(codeToMidi('KeyK', 5)).toBe(MIDI_C6)
    expect(codeToMidi('KeyL', 5)).toBeNull()
    expect(codeToMidi('KeyQ', 4)).toBeNull()
  })

  it('resolves keycap badges, octave shift keys, and editable targets', () => {
    expect(midiToKeyCap(60, 4)).toBe('A')
    expect(midiToKeyCap(61, 4)).toBe('W')
    expect(midiToKeyCap(72, 4)).toBe('K')
    expect(midiToKeyCap(84, 4)).toBeNull()

    expect(codeToOctaveShift('KeyZ')).toBe(-1)
    expect(codeToOctaveShift('KeyX')).toBe(1)
    expect(codeToOctaveShift('KeyA')).toBeNull()

    expect(isEditableTarget({ tagName: 'INPUT' } as unknown as EventTarget)).toBe(true)
    expect(isEditableTarget({ tagName: 'TEXTAREA' } as unknown as EventTarget)).toBe(true)
    expect(isEditableTarget({ tagName: 'SELECT' } as unknown as EventTarget)).toBe(true)
    expect(
      isEditableTarget({ tagName: 'DIV', isContentEditable: true } as unknown as EventTarget),
    ).toBe(true)
    expect(isEditableTarget({ tagName: 'DIV' } as unknown as EventTarget)).toBe(false)
    expect(isEditableTarget(null)).toBe(false)
  })

  it('computes treble-staff visual notes including ledger lines and sharps', () => {
    const c4 = midiToStaffNote(MIDI_C4)
    expect(c4?.step).toBe(-2)
    expect(c4?.accidental).toBe(false)
    expect(c4?.ledgers).toEqual([-2])
    expect(c4?.solfege).toBe('Đô')

    const cSharp4 = midiToStaffNote(61)
    expect(cSharp4?.step).toBe(-2)
    expect(cSharp4?.accidental).toBe(true)
    expect(cSharp4?.ledgers).toEqual([-2])

    const c6 = midiToStaffNote(MIDI_C6)
    expect(c6?.step).toBe(12)
    expect(c6?.ledgers).toEqual([10, 12])
    expect(c6?.stemUp).toBe(false)

    expect(formatFullKeyLabel(65, 'solfege')).toBe('Pha')
    expect(formatFullKeyLabel(60, 'letter')).toBe('C4')
  })

  it('decouples keyFocusOctave inside 2-octave and 3-octave frames so Z/X reaches every note C3..C6', () => {
    const ALL_PLAYABLE_CODES = [
      'KeyA',
      'KeyW',
      'KeyS',
      'KeyE',
      'KeyD',
      'KeyF',
      'KeyT',
      'KeyG',
      'KeyY',
      'KeyH',
      'KeyU',
      'KeyJ',
      'KeyK',
      'KeyO',
      'KeyL',
      'KeyP',
      'Semicolon',
      'Quote',
    ]

    // 2-octave default C4..C6: pressing X moves focus inside the frame to C5..C6 without moving startOctave
    const s1 = shiftKeyboardFocus(2, 4, 4, 1)
    expect(s1).toEqual({ startOctave: 4, keyFocusOctave: 5 })
    // Son 5 (79), La 5 (81), Si 5 (83), Đô 6 (84) and upper black keys now have keycaps!
    expect(midiToKeyCap(79, s1.keyFocusOctave)).toBe('G')
    expect(midiToKeyCap(80, s1.keyFocusOctave)).toBe('Y')
    expect(midiToKeyCap(81, s1.keyFocusOctave)).toBe('H')
    expect(midiToKeyCap(82, s1.keyFocusOctave)).toBe('U')
    expect(midiToKeyCap(83, s1.keyFocusOctave)).toBe('J')
    expect(midiToKeyCap(84, s1.keyFocusOctave)).toBe('K')

    // Pressing Z steps back down inside C4..C6 first, then shifts frame to C3..C5 at the left edge
    const s2 = shiftKeyboardFocus(2, s1.startOctave, s1.keyFocusOctave, -1)
    expect(s2).toEqual({ startOctave: 4, keyFocusOctave: 4 })
    const s3 = shiftKeyboardFocus(2, s2.startOctave, s2.keyFocusOctave, -1)
    expect(s3).toEqual({ startOctave: 3, keyFocusOctave: 3 })
    // At global bottom C3, further Z stays clamped
    expect(shiftKeyboardFocus(2, s3.startOctave, s3.keyFocusOctave, -1)).toEqual({
      startOctave: 3,
      keyFocusOctave: 3,
    })

    // 3-octave C3..C6: Z/X steps smoothly C3 -> C4 -> C5 and back without moving the 3-octave frame
    const o3Up1 = shiftKeyboardFocus(3, 3, 3, 1)
    expect(o3Up1).toEqual({ startOctave: 3, keyFocusOctave: 4 })
    const o3Up2 = shiftKeyboardFocus(3, o3Up1.startOctave, o3Up1.keyFocusOctave, 1)
    expect(o3Up2).toEqual({ startOctave: 3, keyFocusOctave: 5 })
    expect(shiftKeyboardFocus(3, o3Up2.startOctave, o3Up2.keyFocusOctave, 1)).toEqual({
      startOctave: 3,
      keyFocusOctave: 5,
    })
    const o3Down1 = shiftKeyboardFocus(3, o3Up2.startOctave, o3Up2.keyFocusOctave, -1)
    expect(o3Down1).toEqual({ startOctave: 3, keyFocusOctave: 4 })
    const o3Down2 = shiftKeyboardFocus(3, o3Down1.startOctave, o3Down1.keyFocusOctave, -1)
    expect(o3Down2).toEqual({ startOctave: 3, keyFocusOctave: 3 })

    // Verify EVERY chromatic MIDI note from C3 (48) to C6 (84) is reachable in 3-octave & 2-octave modes
    for (const zoom of [2, 3] as const) {
      const reachable = new Set<number>()
      let state = {
        startOctave: defaultFullStartOctave(zoom),
        keyFocusOctave: defaultFullStartOctave(zoom),
      }
      // Walk all the way down via Z, then all the way up via X
      for (let i = 0; i < 4; i++)
        state = shiftKeyboardFocus(zoom, state.startOctave, state.keyFocusOctave, -1)
      for (let step = 0; step < 4; step++) {
        for (const code of ALL_PLAYABLE_CODES) {
          const m = codeToMidi(code, state.keyFocusOctave)
          if (m !== null) reachable.add(m)
        }
        state = shiftKeyboardFocus(zoom, state.startOctave, state.keyFocusOctave, 1)
      }
      for (let midi = MIDI_C3; midi <= MIDI_C6; midi++) {
        expect(reachable.has(midi)).toBe(true)
      }
    }

    // Clamp & zone range formatting
    expect(clampKeyFocusOctave(2, 3, 5)).toBe(4)
    expect(clampKeyFocusOctave(1, 4, 5)).toBe(4)
    expect(formatKeyboardZoneRange(4, sliceFullOctaveWindow(2, 4))).toBe('Đô 4 – Pha 5')
    expect(formatKeyboardZoneRange(5, sliceFullOctaveWindow(2, 4))).toBe('Đô 5 – Đô 6')
    expect(formatKeyboardZoneRange(3, sliceFullOctaveWindow(3, 3))).toBe('Đô 3 – Pha 4')
  })
})

describe('5-surface multi-instrument catalog & percussion key mapping', () => {
  it('exposes the 5 authentic instruments in order without OS emojis', () => {
    expect(PLAYGROUND_INSTRUMENTS.map((i) => i.id)).toEqual([
      'piano',
      'xylophone',
      'sao',
      'dan-bau',
      'percussion',
    ])
    expect(PLAYGROUND_INSTRUMENTS.map((i) => i.label)).toEqual([
      'Đàn piano',
      'Mộc cầm',
      'Sáo trúc',
      'Đàn bầu',
      'Bộ gõ',
    ])
    for (const inst of PLAYGROUND_INSTRUMENTS) {
      expect(OS_EMOJI_RE.test(inst.label)).toBe(false)
      expect(OS_EMOJI_RE.test(inst.surfaceLabel)).toBe(false)
      expect(OS_EMOJI_RE.test(inst.emptyPrompt)).toBe(false)
      expect(getPlaygroundInstrumentMeta(inst.id)).toEqual(inst)
    }
    expect(getPlaygroundInstrumentMeta('percussion').isPercussion).toBe(true)
    expect(getPlaygroundInstrumentMeta('piano').isPercussion).toBe(false)
  })

  it('normalizes legacy TimbreId values to the 5 playground surfaces', () => {
    expect(resolvePlaygroundInstrument(undefined)).toBe('piano')
    expect(resolvePlaygroundInstrument('piano')).toBe('piano')
    expect(resolvePlaygroundInstrument('musicbox')).toBe('xylophone')
    expect(resolvePlaygroundInstrument('xylophone')).toBe('xylophone')
    expect(resolvePlaygroundInstrument('flute')).toBe('sao')
    expect(resolvePlaygroundInstrument('sao')).toBe('sao')
    expect(resolvePlaygroundInstrument('dan-bau')).toBe('dan-bau')
    expect(resolvePlaygroundInstrument('percussion')).toBe('percussion')
  })

  it('maps keyboard keys 1–8 (Digit1–Digit8 & Numpad1–Numpad8) to the 8 percussion instruments including SGK Tem-bơ-rin, Trai-en-gô & Ma-ra-cát', () => {
    expect(PERCUSSION_PADS).toHaveLength(8)
    expect(PERCUSSION_PADS.map((p) => p.label)).toEqual([
      'Trống',
      'Thanh phách',
      'Song loan',
      'Trai-en-gô',
      'Tem-bơ-rin',
      'Ma-ra-cát',
      'Vỗ tay',
      'Giậm chân',
    ])

    const expected: readonly [string, string, string][] = [
      ['Digit1', 'Numpad1', 'trong'],
      ['Digit2', 'Numpad2', 'thanh-phach'],
      ['Digit3', 'Numpad3', 'song-loan'],
      ['Digit4', 'Numpad4', 'triangle'],
      ['Digit5', 'Numpad5', 'tambourine'],
      ['Digit6', 'Numpad6', 'maracas'],
      ['Digit7', 'Numpad7', 'vo-tay'],
      ['Digit8', 'Numpad8', 'giam-chan'],
    ]

    for (const [digit, numpad, percId] of expected) {
      expect(codeToPercId(digit)).toBe(percId)
      expect(codeToPercId(numpad)).toBe(percId)
      const meta = percIdToMeta(percId as (typeof PERCUSSION_PADS)[number]['id'])
      expect(meta.id).toBe(percId)
      expect(OS_EMOJI_RE.test(meta.label)).toBe(false)
      expect(OS_EMOJI_RE.test(meta.soundWord)).toBe(false)
    }

    expect(codeToPercId('Digit0')).toBeNull()
    expect(codeToPercId('Digit9')).toBeNull()
    expect(codeToPercId('KeyA')).toBeNull()
  })

  it('graduates xylophone bars & bamboo flute pipes monotonically from longest left to shortest right', () => {
    const ratios = Array.from({ length: 15 }, (_, i) => graduatedRatio(i, 15, 60, 100))
    expect(ratios[0]).toBe(100)
    expect(ratios[14]).toBe(60)
    for (let i = 1; i < ratios.length; i++) {
      const cur = ratios[i] ?? 0
      const prev = ratios[i - 1] ?? 0
      expect(cur).toBeLessThan(prev)
    }
    expect(graduatedRatio(0, 1, 60, 100)).toBe(100)
  })
})

describe('FullPiano 5-surface rendering & zero-emoji contract', () => {
  const surfaces: readonly PlaygroundInstrumentId[] = [
    'piano',
    'xylophone',
    'sao',
    'dan-bau',
    'percussion',
  ]

  it('renders 5 distinct playable surfaces with 5 instrument selector cards and zero OS emojis', () => {
    for (const surface of surfaces) {
      const html = renderToStaticMarkup(createElement(FullPiano, { initialInstrument: surface }))
      expect(OS_EMOJI_RE.test(html)).toBe(false)
      expect(html).toContain(`data-surface="${surface}"`)
      expect(html).toContain('Đàn piano')
      expect(html).toContain('Mộc cầm')
      expect(html).toContain('Sáo trúc')
      expect(html).toContain('Đàn bầu')
      expect(html).toContain('Bộ gõ')

      expect(html).toContain('data-instrument-score-stage="true"')
      expect(html).toContain('Đưa vào Vở Sáng Tác')
      expect(html).toContain('data-draft-timesig-trigger="true"')
      expect(html).toContain('data-play-mode-trigger="true"')
      expect(html).toContain('Ghi nốt')
      expect(html).toContain('Dấu lặng')
      expect(html).not.toContain('data-draft-step-rest')
      expect(html).toContain('fp-score-svg')
      expect(/\p{Emoji_Presentation}|\uFE0F/u.test(html)).toBe(false)

      if (surface === 'percussion') {
        // Octave/sustain/label controls hidden cleanly when Bộ gõ is active; Rhythm Staff renders
        expect(html).not.toContain('fp-controls')
        expect(html).toContain('data-draft-rrow=')
        expect(html).toContain('fp-perc-grid')
        expect(html).toContain('phím 1 – 8')
        expect(html).not.toContain('phím 1 – 7')
        for (const pad of PERCUSSION_PADS) {
          expect(html).toContain(`data-perc="${pad.id}"`)
          expect(html).toContain(pad.label)
        }
      } else {
        // Melodic controls & engraved 5-line staff shown for all 4 melodic surfaces
        expect(html).toContain('fp-controls')
        expect(html).toContain('Phím tắt')
        expect(html).toContain('Phím máy tính: Đô 4 – Pha 5 (Z / X đổi quãng)')
        expect(html).toContain('fp-staff-svg')
        expect(html).toContain('fp-staff-line')
        expect(html).toContain('data-midi="60"')
      }
    }
  })

  it('reflects keyFocusOctave and showKeyHints toggle across Xylophone, Flute, and DanBau surfaces', () => {
    const win = sliceFullOctaveWindow(2, 4) // C4..C6
    const dummyRef = { current: null }

    const xyloFocused = renderToStaticMarkup(
      createElement(XylophoneSurface, {
        surfaceRef: dummyRef,
        win,
        labelMode: 'solfege',
        keyFocusOctave: 5,
        showKeyHints: true,
      }),
    )
    expect(xyloFocused).toContain('Phím máy tính: Đô 5 – Đô 6 (Z / X đổi quãng)')
    expect(xyloFocused).toContain('fp-xylo-cap')

    const fluteHidden = renderToStaticMarkup(
      createElement(FluteSurface, {
        surfaceRef: dummyRef,
        win,
        labelMode: 'solfege',
        keyFocusOctave: 5,
        showKeyHints: false,
      }),
    )
    expect(fluteHidden).not.toContain('fp-sao-cap')
    expect(fluteHidden).not.toContain('fp-key-zone-pill')

    const danBauFocused = renderToStaticMarkup(
      createElement(DanBauSurface, {
        surfaceRef: dummyRef,
        win,
        labelMode: 'solfege',
        activeMidis: [],
        lastNote: null,
        keyFocusOctave: 5,
        showKeyHints: true,
      }),
    )
    expect(danBauFocused).toContain('Phím máy tính: Đô 5 – Đô 6 (Z / X đổi quãng)')
    expect(danBauFocused).toContain('fp-db-cap')
  })

  it('renders LiveBeatStage active hit readout and recent hit trail without OS emojis', () => {
    const html = renderToStaticMarkup(
      createElement(LiveBeatStage, {
        lastHit: { id: 'song-loan', seq: 3 },
        activePercs: ['song-loan', 'trong'],
        recentHits: [
          { id: 'trong', seq: 1 },
          { id: 'thanh-phach', seq: 2 },
          { id: 'song-loan', seq: 3 },
        ],
      }),
    )
    expect(OS_EMOJI_RE.test(html)).toBe(false)
    expect(html).toContain('Song loan')
    expect(html).toContain('Cốc!')
    expect(html).toContain('Gõ cùng lúc 2 nhạc cụ')
    expect(html).toContain('Nhịp vừa gõ')
  })

  it('computes symmetric rotary InstrumentWheel arc slots with active instrument at 12 o clock', () => {
    // When Mộc cầm (index 1) is active among 5 instruments:
    // Bộ gõ (4) -> -2, Piano (0) -> -1, Mộc cầm (1) -> 0, Sáo (2) -> +1, Đàn bầu (3) -> +2
    expect(computeWheelSlot(4, 1, 5).delta).toBe(-2)
    expect(computeWheelSlot(0, 1, 5).delta).toBe(-1)
    const top = computeWheelSlot(1, 1, 5)
    expect(top.delta).toBe(0)
    expect(top.angleDeg).toBe(0)
    expect(top.sin).toBe(0)
    expect(top.cos).toBe(1)
    expect(top.isActive).toBe(true)
    expect(computeWheelSlot(2, 1, 5).delta).toBe(1)
    expect(computeWheelSlot(3, 1, 5).delta).toBe(2)

    const wheelHtml = renderToStaticMarkup(
      createElement(InstrumentWheel, { activeInstrument: 'xylophone', onSelect: () => {} }),
    )
    expect(OS_EMOJI_RE.test(wheelHtml)).toBe(false)
    expect(wheelHtml).toContain('role="tablist"')
    expect(wheelHtml).toContain('role="tab"')
    expect(wheelHtml).toContain('data-instrument-tab="xylophone"')
    expect(wheelHtml).toContain('aria-selected="true"')
    expect(wheelHtml).toContain('Chọn nhạc cụ')
    expect(wheelHtml).toContain('5 âm sắc')
    expect(wheelHtml).toContain('Mộc Cầm Gỗ')
  })

  it('renders LiveStaff multi-note trail (up to 6 notes), live pill, Xoá button, and tall stems', () => {
    const html = renderToStaticMarkup(
      createElement(LiveStaff, {
        activeMidis: [67],
        lastNote: { midi: 67, seq: 5 },
        recentNotes: [
          { midi: 60, seq: 1 },
          { midi: 64, seq: 2 },
          { midi: 67, seq: 3 },
          { midi: 69, seq: 4 },
          { midi: 67, seq: 5 },
        ],
        onClearRecent: () => {},
        labelMode: 'solfege',
      }),
    )
    expect(OS_EMOJI_RE.test(html)).toBe(false)
    expect(html).toContain('Khuông nhạc trực tiếp')
    expect(html).toContain('Vừa gõ: Son 4')
    expect(html).toContain('Xoá')
    expect(html).toContain('fp-note-spotlight')
    expect(html).toContain('Đô')
    expect(html).toContain('Mi')
    expect(html).toContain('Son')
    expect(html).toContain('La')
    // Verify 5 rendered notes with tall stems (|y1 - y2| === 54)
    const stemMatches = [...html.matchAll(/class="fp-stem"[^>]*y1="(\d+)"[^>]*y2="(\d+)"/g)]
    expect(stemMatches).toHaveLength(5)
    for (const m of stemMatches) {
      expect(Math.abs(Number(m[1]) - Number(m[2]))).toBeGreaterThanOrEqual(50)
    }
  })

  it('renders sequential 8-instrument percussion notation with per-beat InstrumentArt icons and mixed Bộ gõ badge', () => {
    const draft = createFreshDraftScore({ timeSig: '2/4' })
    const row = draft.rhythm[0]
    expect(row).toBeDefined()
    if (!row) return
    // Populate all 8 percussion instruments across 4 bars of 2/4
    row.bars = [
      [
        { d: 4, syllable: PERC_HIT_TAGS.trong },
        { d: 4, syllable: PERC_HIT_TAGS['thanh-phach'] },
      ],
      [
        { d: 4, syllable: PERC_HIT_TAGS['song-loan'] },
        { d: 4, syllable: PERC_HIT_TAGS.triangle },
      ],
      [
        { d: 4, syllable: PERC_HIT_TAGS.tambourine },
        { d: 4, syllable: PERC_HIT_TAGS.maracas },
      ],
      [
        { d: 4, syllable: PERC_HIT_TAGS['vo-tay'] },
        { d: 4, syllable: PERC_HIT_TAGS['giam-chan'] },
      ],
    ]
    const html = renderToStaticMarkup(
      createElement(InstrumentScoreStage, {
        score: draft,
        activeSurface: 'percussion',
        tool: { base: 4, dot: false, rest: false },
        eraseMode: false,
        selection: null,
        labelMode: 'solfege',
        emptyPrompt: 'Chạm mặt trống để gõ nhịp',
        isLiveRecording: false,
        dragPreview: null,
        svgRef: { current: null },
        dropHandlerRef: { current: null },
      }),
    )
    expect(OS_EMOJI_RE.test(html)).toBe(false)
    expect(html).toContain('Bộ gõ')
    expect(html).toContain('fp-perc-time-sig')
    // All 4 bars of 2/4 fit cleanly onto 1 single symmetric system (zero 3+1 orphan bar 4 split)
    expect(html).toContain('data-system="0"')
    expect(html).not.toContain('data-system="1"')
    for (const id of PERC_IDS) {
      expect(html).toContain(`data-hit-perc="${id}"`)
      expect(html).toContain(`data-hit-icon="${id}"`)
    }
  })
})
