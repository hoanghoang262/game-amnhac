import { MIDI_C4, noteColor, noteNameWithOctave } from '@vonhac/core'
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ART } from '@/shared/assets/art'
import { audio, MELODY_TIMBRES, type TimbreId } from '@/shared/audio'
import { InstrumentArt, type InstrumentArtId } from '@/shared/ui'
import {
  clampFullStartOctave,
  codeToMidi,
  codeToOctaveShift,
  defaultFullStartOctave,
  type FullLabelMode,
  type FullOctaveZoom,
  formatFullKeyLabel,
  isEditableTarget,
  midiToKeyCap,
  shiftFullStartOctave,
  sliceFullOctaveWindow,
} from './keyboardMap'
import { LiveStaff } from './LiveStaff'
import './full-piano.css'

export interface FullPianoProps {
  initialInstrument?: TimbreId
  onNotePress?: (midi: number) => void
}

const TIMBRE_ART: Record<TimbreId, InstrumentArtId> = {
  piano: 'piano',
  musicbox: 'xylophone',
  xylophone: 'xylophone',
  flute: 'sao',
  sao: 'sao',
  'dan-bau': 'dan-bau',
}

const ZOOMS: readonly FullOctaveZoom[] = [1, 2, 3]

const blackLeft = (whiteIndex: number, whiteCount: number) =>
  `calc(${((whiteIndex + 1) / whiteCount) * 100}% - var(--bw) / 2)`

/**
 * Full-Screen Rainbow Piano Playground ("Đàn Cầu Vồng") for Mode 2 (`Đàn lớn`).
 * Features 4 tactile instrument cards, a live treble-staff + solfège feedback stage,
 * and an extra-tall wooden rainbow keyboard with multitouch + computer-keyboard support.
 */
export function FullPiano({ initialInstrument = 'piano', onNotePress }: FullPianoProps) {
  const [instrument, setInstrument] = useState<TimbreId>(initialInstrument)
  const [zoom, setZoom] = useState<FullOctaveZoom>(2)
  const [startOctave, setStartOctave] = useState<number>(() => defaultFullStartOctave(2))
  const [sustain, setSustain] = useState(false)
  const [labelMode, setLabelMode] = useState<FullLabelMode>('solfege')
  const [activeMidis, setActiveMidis] = useState<number[]>([])
  const [lastNote, setLastNote] = useState<{ midi: number; seq: number } | null>(null)

  const keysRef = useRef<HTMLDivElement>(null)
  const seqRef = useRef(0)
  const instrumentRef = useRef(instrument)
  instrumentRef.current = instrument
  const sustainRef = useRef(sustain)
  sustainRef.current = sustain
  const startOctaveRef = useRef(startOctave)
  startOctaveRef.current = startOctave
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const onNotePressRef = useRef(onNotePress)
  onNotePressRef.current = onNotePress

  const win = useMemo(() => sliceFullOctaveWindow(zoom, startOctave), [zoom, startOctave])

  const handleZoomChange = (nextZoom: FullOctaveZoom) => {
    setZoom(nextZoom)
    setStartOctave((prev) =>
      nextZoom === 3
        ? 3
        : zoom === 3
          ? defaultFullStartOctave(nextZoom)
          : clampFullStartOctave(nextZoom, prev),
    )
  }

  const handleInstrumentPick = (next: TimbreId) => {
    setInstrument(next)
    void audio.unlock()
    audio.noteWith(next, MIDI_C4, audio.now() + 0.005, sustainRef.current ? 1.8 : 0.7)
  }

  const syncActiveList = useCallback((counts: Map<number, number>) => {
    const next: number[] = []
    for (const [m, c] of counts) {
      if (c > 0) next.push(m)
    }
    next.sort((a, b) => a - b)
    setActiveMidis(next)
  }, [])

  // Multitouch pointer + glissando + computer keyboard (A S D F G H J K L / W E T Y U O P)
  useEffect(() => {
    const keysEl = keysRef.current
    if (!keysEl) return

    const heldSources = new Map<string, number>()
    const midiCounts = new Map<number, number>()

    const paintKey = (midi: number, down: boolean) => {
      const el = keysEl.querySelector<HTMLElement>(`[data-midi="${midi}"]`)
      if (!el) return
      if (down) el.dataset.down = 'true'
      else el.removeAttribute('data-down')
    }

    const press = (source: string, midi: number) => {
      if (heldSources.has(source)) return
      heldSources.set(source, midi)
      const count = (midiCounts.get(midi) ?? 0) + 1
      midiCounts.set(midi, count)
      paintKey(midi, true)
      syncActiveList(midiCounts)
      seqRef.current += 1
      setLastNote({ midi, seq: seqRef.current })

      void audio.unlock()
      const duration = sustainRef.current ? 2.4 : 0.95
      audio.noteWith(instrumentRef.current, midi, audio.now() + 0.005, duration)
      onNotePressRef.current?.(midi)
    }

    const release = (source: string) => {
      const midi = heldSources.get(source)
      if (midi === undefined) return
      heldSources.delete(source)
      const next = Math.max(0, (midiCounts.get(midi) ?? 1) - 1)
      if (next === 0) {
        midiCounts.delete(midi)
        paintKey(midi, false)
      } else {
        midiCounts.set(midi, next)
      }
      syncActiveList(midiCounts)
    }

    const releaseAll = () => {
      for (const s of [...heldSources.keys()]) release(s)
    }

    const hitMidi = (x: number, y: number): number | null => {
      const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-midi]')
      if (!hit || !keysEl.contains(hit)) return null
      return Number(hit.dataset.midi)
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const target = (e.target as HTMLElement).closest<HTMLElement>('[data-midi]')
      const midi =
        target && keysEl.contains(target)
          ? Number(target.dataset.midi)
          : hitMidi(e.clientX, e.clientY)
      if (midi === null) return
      e.preventDefault()
      if (keysEl.setPointerCapture) {
        try {
          keysEl.setPointerCapture(e.pointerId)
        } catch {
          /* synthetic pointer events may not support capture */
        }
      }
      press(`p${e.pointerId}`, midi)
    }

    const onPointerMove = (e: PointerEvent) => {
      const cur = heldSources.get(`p${e.pointerId}`)
      if (cur === undefined) return
      const next = hitMidi(e.clientX, e.clientY)
      if (next === null || next === cur) return
      release(`p${e.pointerId}`)
      press(`p${e.pointerId}`, next)
    }

    const onPointerEnd = (e: PointerEvent) => release(`p${e.pointerId}`)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return
      const shift = codeToOctaveShift(e.code)
      if (shift !== null) {
        if (zoomRef.current < 3) {
          e.preventDefault()
          setStartOctave((o) => shiftFullStartOctave(zoomRef.current, o, shift))
        }
        return
      }
      const midi = codeToMidi(e.code, startOctaveRef.current)
      if (midi === null) return
      e.preventDefault()
      press(`k${e.code}`, midi)
    }

    const onKeyUp = (e: KeyboardEvent) => {
      release(`k${e.code}`)
    }

    keysEl.addEventListener('pointerdown', onPointerDown)
    keysEl.addEventListener('pointermove', onPointerMove)
    keysEl.addEventListener('lostpointercapture', onPointerEnd)
    window.addEventListener('pointerup', onPointerEnd)
    window.addEventListener('pointercancel', onPointerEnd)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', releaseAll)

    return () => {
      keysEl.removeEventListener('pointerdown', onPointerDown)
      keysEl.removeEventListener('pointermove', onPointerMove)
      keysEl.removeEventListener('lostpointercapture', onPointerEnd)
      window.removeEventListener('pointerup', onPointerEnd)
      window.removeEventListener('pointercancel', onPointerEnd)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', releaseAll)
      releaseAll()
    }
  }, [syncActiveList])

  const woodStyle = {
    ['--fp-wood-img' as string]: `url(${ART.wood})`,
  } as CSSProperties

  return (
    <div className="full-piano" data-zoom={zoom} style={woodStyle}>
      {/* Top Strip: 4 Tactile Instrument Cards + Octave Zoom + Sustain + Labels */}
      <header className="fp-top">
        <div className="fp-instruments" role="radiogroup" aria-label="Chọn nhạc cụ">
          {MELODY_TIMBRES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={instrument === t.value}
              className="fp-inst-card"
              onClick={() => handleInstrumentPick(t.value)}
            >
              <span className="fp-inst-icon" aria-hidden="true">
                <InstrumentArt id={TIMBRE_ART[t.value]} size={32} />
              </span>
              <span className="fp-inst-label">{t.label}</span>
            </button>
          ))}
        </div>

        <div className="fp-controls">
          <div className="fp-octave-group">
            {zoom < 3 && (
              <button
                type="button"
                className="fp-ctrl-btn fp-shift-btn"
                aria-label="Quãng thấp hơn"
                disabled={!win.canShiftLeft}
                onClick={() => setStartOctave((o) => shiftFullStartOctave(zoom, o, -1))}
              >
                ◀
              </button>
            )}
            <div className="fp-zoom" role="radiogroup" aria-label="Số quãng tám">
              {ZOOMS.map((z) => (
                <button
                  key={z}
                  type="button"
                  role="radio"
                  aria-checked={zoom === z}
                  aria-label={`${z} quãng tám`}
                  className="fp-zoom-btn"
                  onClick={() => handleZoomChange(z)}
                >
                  {z}
                </button>
              ))}
              <span className="fp-zoom-unit" aria-hidden="true">
                quãng
              </span>
            </div>
            {zoom < 3 && (
              <button
                type="button"
                className="fp-ctrl-btn fp-shift-btn"
                aria-label="Quãng cao hơn"
                disabled={!win.canShiftRight}
                onClick={() => setStartOctave((o) => shiftFullStartOctave(zoom, o, 1))}
              >
                ▶
              </button>
            )}
          </div>

          <button
            type="button"
            className="fp-ctrl-btn"
            aria-pressed={sustain}
            onClick={() => setSustain((s) => !s)}
          >
            Ngân
          </button>

          <button
            type="button"
            className="fp-ctrl-btn"
            aria-label={`Kiểu tên nốt: ${labelMode === 'solfege' ? 'Đô Rê Mi' : 'C D E'}`}
            onClick={() => setLabelMode((m) => (m === 'solfege' ? 'letter' : 'solfege'))}
          >
            {labelMode === 'solfege' ? 'Đô Rê Mi' : 'C D E'}
          </button>
        </div>
      </header>

      {/* Middle Interactive Feedback Stage */}
      <LiveStaff activeMidis={activeMidis} lastNote={lastNote} labelMode={labelMode} />

      {/* Bottom Giant Wooden Rainbow Piano */}
      <section className="fp-case" aria-label="Đàn cầu vồng toàn màn hình">
        <div className="fp-case-bar">
          <span className="fp-case-title">Đàn Cầu Vồng</span>
          <span className="fp-case-range">{win.rangeLabel}</span>
        </div>

        <div
          className="fp-board"
          style={
            {
              ['--white-count' as string]: win.whiteCount,
              ['--bw' as string]: `calc(100% / ${win.whiteCount} * 0.62)`,
            } as CSSProperties
          }
        >
          <div
            ref={keysRef}
            className="fp-keys"
            role="group"
            aria-label="Bàn phím đàn cầu vồng"
            onContextMenu={(e) => e.preventDefault()}
          >
            {win.whites.map((k) => {
              const cap = midiToKeyCap(k.midi, win.startOctave)
              return (
                <div
                  key={k.midi}
                  className="fp-key fp-key-white"
                  data-midi={k.midi}
                  data-mid-c={k.midi === MIDI_C4 ? 'true' : undefined}
                  role="button"
                  tabIndex={-1}
                  aria-label={noteNameWithOctave(k.midi, 'solfege')}
                  style={{ ['--key' as string]: noteColor(k.midi) ?? '#ccc' }}
                >
                  {cap && (
                    <span className="fp-key-cap" aria-hidden="true">
                      {cap}
                    </span>
                  )}
                  {k.midi === MIDI_C4 && <span className="fp-mid-dot" aria-hidden="true" />}
                  <span className="fp-key-name">{formatFullKeyLabel(k.midi, labelMode)}</span>
                </div>
              )
            })}
            {win.blacks.map((k) => {
              const cap = midiToKeyCap(k.midi, win.startOctave)
              return (
                <div
                  key={k.midi}
                  className="fp-key fp-key-black"
                  data-midi={k.midi}
                  role="button"
                  tabIndex={-1}
                  aria-label={noteNameWithOctave(k.midi, 'solfege')}
                  style={{ left: blackLeft(k.localWhiteIndex, win.whiteCount) }}
                >
                  {cap && (
                    <span className="fp-black-cap" aria-hidden="true">
                      {cap}
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      </section>
    </div>
  )
}
