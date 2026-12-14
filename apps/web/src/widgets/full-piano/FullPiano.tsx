import type { PercId } from '@vonhac/contracts'
import { MIDI_C4, noteColor, noteNameWithOctave } from '@vonhac/core'
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { ART } from '@/shared/assets/art'
import { audio, previewPerc, type TimbreId, type Voice } from '@/shared/audio'
import { DanBauSurface } from './DanBauSurface'
import { FluteSurface } from './FluteSurface'
import { InstrumentWheel } from './InstrumentWheel'
import {
  clampFullStartOctave,
  clampKeyFocusOctave,
  codeToMidi,
  codeToOctaveShift,
  codeToPercId,
  defaultFullStartOctave,
  type FullLabelMode,
  type FullOctaveZoom,
  formatFullKeyLabel,
  formatKeyboardZoneRange,
  getPlaygroundInstrumentMeta,
  isEditableTarget,
  type MelodicSurfaceId,
  midiToKeyCap,
  type PlaygroundInstrumentId,
  resolvePlaygroundInstrument,
  shiftFullStartOctave,
  shiftKeyboardFocus,
  sliceFullOctaveWindow,
} from './keyboardMap'
import { LiveBeatStage, type PercHitRecord } from './LiveBeatStage'
import { type LiveNoteRecord, LiveStaff } from './LiveStaff'
import { PercussionPads } from './PercussionPads'
import { XylophoneSurface } from './XylophoneSurface'
import './full-piano.css'

export interface FullPianoProps {
  initialInstrument?: TimbreId | PlaygroundInstrumentId
  onNotePress?: (midi: number) => void
  onOpenCompose?: () => void
}

const ZOOMS: readonly FullOctaveZoom[] = [1, 2, 3]
const MAX_RECENT_HITS = 6
const MAX_RECENT_NOTES = 6

const blackLeft = (whiteIndex: number, whiteCount: number) =>
  `calc(${((whiteIndex + 1) / whiteCount) * 100}% - var(--bw) / 2)`

function ChevronIcon({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d={dir === 'left' ? 'M10.5 3.2L5.2 8l5.3 4.8' : 'M5.5 3.2L10.8 8l-5.3 4.8'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function SustainWaveIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M1.8 9.5c1.6-4.2 3.4-4.2 5 0s3.4 4.2 5 0c.8-2 1.6-3 2.4-3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

function KeyCapIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <rect
        x="1.8"
        y="3.4"
        width="12.4"
        height="9.2"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M4.4 6.4h1.4M7.3 6.4h1.4M10.2 6.4h1.4M5.2 9.6h5.6"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  )
}

/**
 * 5-Surface Multi-Instrument Playground ("Nhạc cụ", Mode 2).
 * Features 5 tactile instrument cards (Piano, Mộc cầm, Sáo trúc, Đàn bầu, Bộ gõ),
 * a responsive live feedback stage (LiveStaff for melodic instruments, LiveBeatStage for Bộ gõ),
 * and 5 authentic interactive bottom surfaces with multitouch + glissando + keyboard support.
 */
export function FullPiano({ initialInstrument = 'piano', onNotePress }: FullPianoProps) {
  const [surface, setSurface] = useState<PlaygroundInstrumentId>(() =>
    resolvePlaygroundInstrument(initialInstrument),
  )
  const [zoom, setZoom] = useState<FullOctaveZoom>(2)
  const [startOctave, setStartOctave] = useState<number>(() => defaultFullStartOctave(2))
  const [keyFocusOctave, setKeyFocusOctave] = useState<number>(() => defaultFullStartOctave(2))
  const [sustain, setSustain] = useState(false)
  const [showKeyHints, setShowKeyHints] = useState(true)
  const [labelMode, setLabelMode] = useState<FullLabelMode>('solfege')
  const [activeMidis, setActiveMidis] = useState<number[]>([])
  const [lastNote, setLastNote] = useState<LiveNoteRecord | null>(null)
  const [recentNotes, setRecentNotes] = useState<LiveNoteRecord[]>([])
  const [activePercs, setActivePercs] = useState<PercId[]>([])
  const [lastHit, setLastHit] = useState<PercHitRecord | null>(null)
  const [recentHits, setRecentHits] = useState<PercHitRecord[]>([])

  const surfaceRef = useRef<HTMLDivElement>(null)
  const seqRef = useRef(0)
  const percSeqRef = useRef(0)
  const percHeldRef = useRef(new Map<string, PercId>())
  const percCountsRef = useRef(new Map<PercId, number>())

  const surfaceIdRef = useRef(surface)
  surfaceIdRef.current = surface
  const sustainRef = useRef(sustain)
  sustainRef.current = sustain
  const startOctaveRef = useRef(startOctave)
  startOctaveRef.current = startOctave
  const keyFocusOctaveRef = useRef(keyFocusOctave)
  keyFocusOctaveRef.current = keyFocusOctave
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  const onNotePressRef = useRef(onNotePress)
  onNotePressRef.current = onNotePress

  const isPercussion = surface === 'percussion'
  const currentMeta = getPlaygroundInstrumentMeta(surface)
  const win = useMemo(() => sliceFullOctaveWindow(zoom, startOctave), [zoom, startOctave])
  const keyZoneLabel = useMemo(
    () => formatKeyboardZoneRange(keyFocusOctave, win),
    [keyFocusOctave, win],
  )

  useEffect(() => {
    audio.setSustain(sustain)
  }, [sustain])

  useEffect(() => {
    return () => {
      audio.setSustain(false)
    }
  }, [])

  const handleZoomChange = (nextZoom: FullOctaveZoom) => {
    const nextStart =
      nextZoom === 3
        ? 3
        : zoom === 3
          ? defaultFullStartOctave(nextZoom)
          : clampFullStartOctave(nextZoom, startOctave)
    setZoom(nextZoom)
    setStartOctave(nextStart)
    setKeyFocusOctave((prevFocus) =>
      nextZoom === 3 ? nextStart : clampKeyFocusOctave(nextZoom, nextStart, prevFocus),
    )
  }

  const handleWindowShift = (delta: -1 | 1) => {
    const nextStart = shiftFullStartOctave(zoom, startOctave, delta)
    setStartOctave(nextStart)
    setKeyFocusOctave((prevFocus) => clampKeyFocusOctave(zoom, nextStart, prevFocus))
  }

  const syncActiveList = useCallback((counts: Map<number, number>) => {
    const next: number[] = []
    for (const [m, c] of counts) {
      if (c > 0) next.push(m)
    }
    next.sort((a, b) => a - b)
    setActiveMidis(next)
  }, [])

  const syncActivePercs = useCallback(() => {
    const next: PercId[] = []
    for (const [id, count] of percCountsRef.current) {
      if (count > 0) next.push(id)
    }
    setActivePercs(next)
  }, [])

  const pressPerc = useCallback(
    (id: PercId, source: string) => {
      const held = percHeldRef.current
      if (held.has(source)) return
      held.set(source, id)
      const counts = percCountsRef.current
      counts.set(id, (counts.get(id) ?? 0) + 1)
      syncActivePercs()

      percSeqRef.current += 1
      const record: PercHitRecord = { id, seq: percSeqRef.current }
      setLastHit(record)
      setRecentHits((prev) => [...prev.slice(-(MAX_RECENT_HITS - 1)), record])
      previewPerc(id, true)
    },
    [syncActivePercs],
  )

  const releasePerc = useCallback(
    (source: string) => {
      const held = percHeldRef.current
      const id = held.get(source)
      if (!id) return
      held.delete(source)
      const counts = percCountsRef.current
      const next = Math.max(0, (counts.get(id) ?? 1) - 1)
      if (next === 0) counts.delete(id)
      else counts.set(id, next)
      syncActivePercs()
    },
    [syncActivePercs],
  )

  const handleInstrumentPick = (next: PlaygroundInstrumentId) => {
    setSurface(next)
    // Crisp tactile wheel-detent click + joyful instrument preview chime (100% offline Web Audio)
    previewPerc('thanh-phach', false)
    if (next === 'percussion') {
      previewPerc('trong', true)
      return
    }
    void audio.unlock()
    const isSustain = sustainRef.current
    const t = audio.now() + 0.045
    audio.noteWith(next, MIDI_C4, t, 0.24, undefined, 0.68, { sustain: isSustain })
    audio.noteWith(next, MIDI_C4 + 7, t + 0.1, isSustain ? 2.2 : 0.55, undefined, 0.78, {
      sustain: isSustain,
    })
  }

  // Melodic surfaces: multitouch pointer + glissando + computer keyboard (A–L / W–P / Z–X)
  useEffect(() => {
    if (surface === 'percussion') return
    const keysEl = surfaceRef.current
    if (!keysEl) return

    const heldSources = new Map<string, number>()
    const heldVoices = new Map<string, Voice>()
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
      const record: LiveNoteRecord = { midi, seq: seqRef.current }
      setLastNote(record)
      setRecentNotes((prev) => [...prev.slice(-(MAX_RECENT_NOTES - 1)), record])

      const timbre = surfaceIdRef.current as MelodicSurfaceId
      const voice = audio.playNote(timbre, midi, { sustain: sustainRef.current })
      if (voice) heldVoices.set(source, voice)
      onNotePressRef.current?.(midi)
    }

    const release = (source: string) => {
      const midi = heldSources.get(source)
      if (midi === undefined) return
      heldSources.delete(source)
      const voice = heldVoices.get(source)
      if (voice) {
        heldVoices.delete(source)
        voice.release()
      }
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
        e.preventDefault()
        const next = shiftKeyboardFocus(
          zoomRef.current,
          startOctaveRef.current,
          keyFocusOctaveRef.current,
          shift,
        )
        startOctaveRef.current = next.startOctave
        keyFocusOctaveRef.current = next.keyFocusOctave
        setStartOctave(next.startOctave)
        setKeyFocusOctave(next.keyFocusOctave)
        return
      }
      const midi = codeToMidi(e.code, keyFocusOctaveRef.current)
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
  }, [surface, syncActiveList])

  // Percussion surface: computer keyboard keys 1–7 (Digit1..Digit7 & Numpad1..Numpad7)
  useEffect(() => {
    if (surface !== 'percussion') return

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isEditableTarget(e.target)) return
      const percId = codeToPercId(e.code)
      if (!percId) return
      e.preventDefault()
      pressPerc(percId, `k${e.code}`)
    }

    const onKeyUp = (e: KeyboardEvent) => {
      releasePerc(`k${e.code}`)
    }

    const releaseAllPercs = () => {
      for (const s of [...percHeldRef.current.keys()]) releasePerc(s)
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    window.addEventListener('blur', releaseAllPercs)

    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('blur', releaseAllPercs)
      releaseAllPercs()
    }
  }, [surface, pressPerc, releasePerc])

  const clearRecentNotes = useCallback(() => {
    setRecentNotes([])
    setLastNote(null)
  }, [])

  const clearRecentHits = useCallback(() => {
    setRecentHits([])
    setLastHit(null)
  }, [])

  const woodStyle = {
    ['--fp-wood-img' as string]: `url(${ART.wood})`,
  } as CSSProperties

  const melodicBezelControls: ReactNode = !isPercussion ? (
    <div className="fp-controls">
      <div className="fp-octave-group">
        {zoom < 3 && (
          <button
            type="button"
            className="fp-bezel-btn fp-shift-btn"
            aria-label="Quãng thấp hơn"
            disabled={!win.canShiftLeft}
            onClick={() => handleWindowShift(-1)}
          >
            <ChevronIcon dir="left" />
          </button>
        )}
        <div className="fp-zoom" role="radiogroup" aria-label="Số quãng tám">
          <span className="fp-zoom-unit" aria-hidden="true">
            Quãng
          </span>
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
              {zoom === z ? `${z} quãng` : z}
            </button>
          ))}
        </div>
        {zoom < 3 && (
          <button
            type="button"
            className="fp-bezel-btn fp-shift-btn"
            aria-label="Quãng cao hơn"
            disabled={!win.canShiftRight}
            onClick={() => handleWindowShift(1)}
          >
            <ChevronIcon dir="right" />
          </button>
        )}
      </div>

      <span className="fp-bezel-sep" aria-hidden="true" />

      <button
        type="button"
        className="fp-ctrl-btn fp-bezel-btn"
        aria-pressed={sustain}
        onClick={() => setSustain((s) => !s)}
      >
        <span className="fp-bezel-led" aria-hidden="true" />
        <SustainWaveIcon />
        <span>Ngân</span>
      </button>

      <button
        type="button"
        className="fp-ctrl-btn fp-bezel-btn"
        aria-pressed={showKeyHints}
        onClick={() => setShowKeyHints((v) => !v)}
      >
        <span className="fp-bezel-led" aria-hidden="true" />
        <KeyCapIcon />
        <span>Phím tắt</span>
      </button>

      <button
        type="button"
        className="fp-ctrl-btn fp-bezel-btn"
        aria-pressed={labelMode === 'solfege'}
        aria-label={`Kiểu tên nốt: ${labelMode === 'solfege' ? 'Đô Rê Mi' : 'C D E'}`}
        onClick={() => setLabelMode((m) => (m === 'solfege' ? 'letter' : 'solfege'))}
      >
        <span className="fp-bezel-led" aria-hidden="true" />
        <span>{labelMode === 'solfege' ? 'Đô Rê Mi' : 'C D E'}</span>
      </button>
    </div>
  ) : null

  return (
    <div
      className="full-piano"
      data-zoom={zoom}
      data-active-surface={surface}
      data-focus-octave={keyFocusOctave}
      data-key-hints={showKeyHints ? 'on' : 'off'}
      style={woodStyle}
    >
      {/* Top Stage Row: Rotary Instrument Wheel (Left) + Live Staff / Live Beat Card (Right) */}
      <div className="fp-stage-row">
        <InstrumentWheel activeInstrument={surface} onSelect={handleInstrumentPick} />

        {isPercussion ? (
          <LiveBeatStage
            lastHit={lastHit}
            activePercs={activePercs}
            recentHits={recentHits}
            onClearRecent={clearRecentHits}
          />
        ) : (
          <LiveStaff
            activeMidis={activeMidis}
            lastNote={lastNote}
            recentNotes={recentNotes}
            onClearRecent={clearRecentNotes}
            labelMode={labelMode}
            emptyPrompt={currentMeta.emptyPrompt}
          />
        )}
      </div>

      {/* Bottom Authentic Playable Instrument Surface with Bezel-Embedded Controls */}
      {surface === 'piano' && (
        <section
          className="fp-case fp-case-piano"
          data-surface="piano"
          aria-label="Đàn cầu vồng toàn màn hình"
        >
          <div className="fp-case-bar">
            <div className="fp-case-bar-left">
              <span className="fp-bezel-rivet" aria-hidden="true" />
              <span className="fp-case-title">Đàn piano · Cầu vồng</span>
              {showKeyHints && (
                <span className="fp-key-zone-pill" data-focus-octave={keyFocusOctave}>
                  Phím máy tính: {keyZoneLabel} (Z / X đổi quãng)
                </span>
              )}
            </div>
            <div className="fp-case-bar-right">
              {melodicBezelControls}
              <span className="fp-bezel-rivet" aria-hidden="true" />
            </div>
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
              ref={surfaceRef}
              className="fp-keys"
              role="group"
              aria-label="Bàn phím đàn cầu vồng"
              onContextMenu={(e) => e.preventDefault()}
            >
              {win.whites.map((k) => {
                const cap = showKeyHints ? midiToKeyCap(k.midi, keyFocusOctave) : null
                return (
                  <div
                    key={k.midi}
                    className="fp-key fp-key-white"
                    data-midi={k.midi}
                    data-mid-c={k.midi === MIDI_C4 ? 'true' : undefined}
                    data-key-zone={cap ? 'true' : undefined}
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
                const cap = showKeyHints ? midiToKeyCap(k.midi, keyFocusOctave) : null
                return (
                  <div
                    key={k.midi}
                    className="fp-key fp-key-black"
                    data-midi={k.midi}
                    data-key-zone={cap ? 'true' : undefined}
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
      )}

      {surface === 'xylophone' && (
        <XylophoneSurface
          surfaceRef={surfaceRef}
          win={win}
          labelMode={labelMode}
          keyFocusOctave={keyFocusOctave}
          showKeyHints={showKeyHints}
          keyZoneLabel={keyZoneLabel}
          bezelControls={melodicBezelControls}
        />
      )}

      {surface === 'sao' && (
        <FluteSurface
          surfaceRef={surfaceRef}
          win={win}
          labelMode={labelMode}
          keyFocusOctave={keyFocusOctave}
          showKeyHints={showKeyHints}
          keyZoneLabel={keyZoneLabel}
          bezelControls={melodicBezelControls}
        />
      )}

      {surface === 'dan-bau' && (
        <DanBauSurface
          surfaceRef={surfaceRef}
          win={win}
          labelMode={labelMode}
          activeMidis={activeMidis}
          lastNote={lastNote}
          keyFocusOctave={keyFocusOctave}
          showKeyHints={showKeyHints}
          keyZoneLabel={keyZoneLabel}
          bezelControls={melodicBezelControls}
        />
      )}

      {surface === 'percussion' && (
        <PercussionPads
          activePercs={activePercs}
          onPadPress={pressPerc}
          onPadRelease={releasePerc}
        />
      )}
    </div>
  )
}
