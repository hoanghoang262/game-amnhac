import { MIDI_C4, noteColor, noteNameWithOctave, pianoKeys, WHITE_KEY_COUNT } from '@vonhac/core'
import { type CSSProperties, type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react'
import { getEditor } from '@/entities/score'
import { getPlayback, subscribePlayhead, togglePlay, usePlayback } from '@/features/playback'
import { ART } from '@/shared/assets/art'
import { audio } from '@/shared/audio'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { Icon } from '@/shared/ui'
import {
  clampStartOctave,
  defaultStartOctave,
  formatKeyLabel,
  type LabelDisplayMode,
  labelModeButtonText,
  nextLabelMode,
  type OctaveZoom,
  shiftOctaveWindow,
  sliceOctaveWindow,
} from './octaveWindow'
import './piano-strip.css'

export interface PianoStripProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  recording?: boolean
  onToggleRecording?: () => void
  onNotePress?: (midi: number) => void
  /** Slim playback mode (26px lit key tops) when stage/presentation mode is playing */
  slim?: boolean
}

const ALL_KEYS = pianoKeys()
const ALL_WHITE = ALL_KEYS.filter((k) => !k.black)
const ALL_BLACK = ALL_KEYS.filter((k) => k.black)
const ZOOMS: readonly OctaveZoom[] = [1, 2, 3]

const blackLeft = (whiteIndex: number, whiteCount: number) =>
  `calc(${((whiteIndex + 1) / whiteCount) * 100}% - var(--bw) / 2)`

/** Slim playback strip covers the full C3..C6 range once so every score note lights up cleanly. */
const SLIM_NODES = (
  <>
    {ALL_WHITE.map((k) => (
      <div
        key={k.midi}
        className="ps-key"
        data-midi={k.midi}
        style={{ ['--key' as string]: noteColor(k.midi) ?? '#ccc' }}
      />
    ))}
    {ALL_BLACK.map((k) => (
      <div
        key={k.midi}
        className="ps-key ps-black"
        data-midi={k.midi}
        style={{ left: blackLeft(k.whiteIndex, WHITE_KEY_COUNT) }}
      />
    ))}
  </>
)

/**
 * Tactile Wooden 3D Rainbow Piano Drawer (C3..C6 with 1/2/3-octave zoom, default 2 = C4..C6).
 * Press and playback-lit states paint directly via `data-down` / `data-lit` DOM attributes
 * with zero React renders per note during playback.
 */
export function PianoStrip(props?: PianoStripProps) {
  const prefs = usePrefs()
  const isOpen = props?.open ?? prefs.dockOpen
  const isSlimOnly = Boolean(props?.slim)
  const recording = Boolean(props?.recording)
  const sustain = prefs.sustain
  const playing = usePlayback((p) => p.playing)

  const [zoom, setZoom] = useState<OctaveZoom>(2)
  const [startOctave, setStartOctave] = useState<number>(() => defaultStartOctave(2))
  const [labelMode, setLabelMode] = useState<LabelDisplayMode>('solfege')

  /** The interactive piano keybed (pointer + keyboard input). */
  const keysRef = useRef<HTMLDivElement>(null)
  /** The whole strip: playback lights both the keybed and its slim-strip twin. */
  const rootRef = useRef<HTMLDivElement>(null)

  const onNotePressRef = useRef(props?.onNotePress)
  onNotePressRef.current = props?.onNotePress
  const sustainRef = useRef(sustain)
  sustainRef.current = sustain

  const win = useMemo(() => sliceOctaveWindow(zoom, startOctave), [zoom, startOctave])
  const defaultFocusMidi = useMemo(() => {
    if (MIDI_C4 >= win.minMidi && MIDI_C4 <= win.maxMidi) return MIDI_C4
    return win.whites[0]?.midi ?? win.minMidi
  }, [win])

  const setOpen = (next: boolean) => {
    if (props?.onOpenChange) props.onOpenChange(next)
    else setPrefs({ dockOpen: next })
  }

  const handleZoomChange = (nextZoom: OctaveZoom) => {
    setZoom(nextZoom)
    setStartOctave((prev) =>
      nextZoom === 3
        ? 3
        : zoom === 3
          ? defaultStartOctave(nextZoom)
          : clampStartOctave(nextZoom, prev),
    )
  }

  const activeInstrument = () => {
    const { score, activeMelodyId } = getEditor()
    if (activeMelodyId === 'melody') return score.melody.instrument
    return (
      score.extraMelodies.find((m) => m.id === activeMelodyId)?.instrument ??
      score.melody.instrument
    )
  }

  const playNote = (midi: number) => {
    void audio.unlock()
    const duration = sustainRef.current ? 2.2 : 0.85
    audio.noteWith(activeInstrument(), midi, audio.now() + 0.005, duration)
    onNotePressRef.current?.(midi)
  }

  // Cached midi -> elements map so playback lighting runs in O(1) without querySelectorAll per note!
  const keyMapRef = useRef<Map<number, HTMLElement[]>>(new Map())

  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuild DOM map whenever rendered keys change
  useEffect(() => {
    const root = rootRef.current
    const map = new Map<number, HTMLElement[]>()
    if (root) {
      for (const el of root.querySelectorAll<HTMLElement>('[data-midi]')) {
        const m = Number(el.dataset.midi)
        const list = map.get(m)
        if (list) list.push(el)
        else map.set(m, [el])
      }
    }
    keyMapRef.current = map
  }, [zoom, startOctave, isOpen, isSlimOnly])

  // Zero-React-render playback lighting: directly toggles data-lit on matching keys in O(1).
  useEffect(() => {
    const lit = new Map<number, number>()
    return subscribePlayhead((ev) => {
      if (ev.kind === 'start' || ev.kind === 'stop') {
        lit.clear()
        for (const list of keyMapRef.current.values()) {
          for (const el of list) {
            if (el.hasAttribute('data-lit')) el.removeAttribute('data-lit')
          }
        }
        return
      }
      if ((ev.kind !== 'on' && ev.kind !== 'off') || ev.e.midi === null) return
      const m = ev.e.midi
      const prev = lit.get(m) ?? 0
      const next = Math.max(0, prev + (ev.kind === 'on' ? 1 : -1))
      lit.set(m, next)
      if (prev > 0 === next > 0) return
      const list = keyMapRef.current.get(m)
      if (!list) return
      for (const el of list) {
        if (next > 0) el.dataset.lit = 'true'
        else el.removeAttribute('data-lit')
      }
    })
  }, [])

  // Multitouch pointer support + finger glissando (no React re-renders per press).
  useEffect(() => {
    const root = keysRef.current
    if (!root || !isOpen || isSlimOnly) return

    const held = new Map<number, { midi: number; el: HTMLElement }>()
    const counts = new Map<number, number>()

    const setDown = (el: HTMLElement, midi: number, active: boolean) => {
      const next = Math.max(0, (counts.get(midi) ?? 0) + (active ? 1 : -1))
      counts.set(midi, next)
      if (next > 0) el.dataset.down = 'true'
      else el.removeAttribute('data-down')
    }

    const triggerKey = (pointerId: number, el: HTMLElement) => {
      const midi = Number(el.dataset.midi)
      held.set(pointerId, { midi, el })
      setDown(el, midi, true)
      const { score: s, activeMelodyId } = getEditor()
      const inst =
        activeMelodyId === 'melody'
          ? s.melody.instrument
          : (s.extraMelodies.find((m) => m.id === activeMelodyId)?.instrument ??
            s.melody.instrument)
      void audio.unlock()
      const duration = sustainRef.current ? 2.2 : 0.85
      audio.noteWith(inst, midi, audio.now() + 0.005, duration)
      onNotePressRef.current?.(midi)
    }

    const releasePointer = (pointerId: number) => {
      const entry = held.get(pointerId)
      if (!entry) return
      held.delete(pointerId)
      setDown(entry.el, entry.midi, false)
    }

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      if (getPlayback().playing) return // keys are tucked away while playing (no pointer-events CSS flip)
      const el = (e.target as HTMLElement).closest<HTMLElement>('[data-midi]')
      if (!el || !root.contains(el)) return
      e.preventDefault()
      if (root.setPointerCapture) {
        try {
          root.setPointerCapture(e.pointerId)
        } catch {
          /* synthetic mouse events in tests may not support capture */
        }
      }
      triggerKey(e.pointerId, el)
    }

    const onMove = (e: PointerEvent) => {
      const cur = held.get(e.pointerId)
      if (!cur || getPlayback().playing) return
      const hit = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>('[data-midi]')
      if (!hit || !root.contains(hit)) return
      const nextMidi = Number(hit.dataset.midi)
      if (nextMidi === cur.midi) return
      releasePointer(e.pointerId)
      triggerKey(e.pointerId, hit)
    }

    const onEnd = (e: PointerEvent) => releasePointer(e.pointerId)

    const onBlur = () => {
      for (const id of [...held.keys()]) releasePointer(id)
    }

    root.addEventListener('pointerdown', onDown)
    root.addEventListener('pointermove', onMove)
    root.addEventListener('lostpointercapture', onEnd)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
    window.addEventListener('blur', onBlur)
    return () => {
      root.removeEventListener('pointerdown', onDown)
      root.removeEventListener('pointermove', onMove)
      root.removeEventListener('lostpointercapture', onEnd)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
      window.removeEventListener('blur', onBlur)
      onBlur()
    }
  }, [isOpen, isSlimOnly])

  // Keyboard navigation: roving tabindex across visible keys, ArrowLeft/Right moves, Enter/Space plays.
  const onKeysKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-midi]')
    if (!el) return
    const midi = Number(el.dataset.midi)
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      playNote(midi)
      el.dataset.down = 'true'
      window.setTimeout(() => el.removeAttribute('data-down'), 160)
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      const idx = win.midiOrder.indexOf(midi) + (e.key === 'ArrowRight' ? 1 : -1)
      const next = win.midiOrder[idx]
      const to =
        next === undefined
          ? null
          : keysRef.current?.querySelector<HTMLElement>(`[data-midi="${next}"]`)
      if (!to) return
      el.tabIndex = -1
      to.tabIndex = 0
      to.focus()
    }
  }

  const keyNodes = useMemo(
    () => (
      <>
        {win.whites.map((k) => {
          const text = formatKeyLabel(k.midi, labelMode)
          return (
            <div
              key={k.midi}
              className="pkey pkey-white"
              data-midi={k.midi}
              data-mid-c={k.midi === MIDI_C4 ? 'true' : undefined}
              role="button"
              tabIndex={k.midi === defaultFocusMidi ? 0 : -1}
              aria-label={noteNameWithOctave(k.midi, 'solfege')}
              style={{ ['--key' as string]: noteColor(k.midi) ?? '#ccc' }}
            >
              {k.midi === MIDI_C4 && <span className="pkey-dot" aria-hidden="true" />}
              {text && <span className="pkey-name">{text}</span>}
            </div>
          )
        })}
        {win.blacks.map((k) => (
          <div
            key={k.midi}
            className="pkey pkey-black"
            data-midi={k.midi}
            role="button"
            tabIndex={-1}
            aria-label={noteNameWithOctave(k.midi, 'solfege')}
            style={{ left: blackLeft(k.localWhiteIndex, win.whiteCount) }}
          />
        ))}
      </>
    ),
    [win, labelMode, defaultFocusMidi],
  )

  const woodStyle = {
    ['--piano-wood-img' as string]: `url(${ART.wood})`,
  } as CSSProperties

  if (isSlimOnly) {
    return (
      <div
        ref={rootRef}
        className="piano-strip piano-strip-slim"
        data-open="true"
        data-slim="true"
        data-playing={playing ? 'true' : 'false'}
      >
        <div
          className="piano-slim piano-slim-standalone"
          role="img"
          aria-label="Phím đàn trình chiếu"
        >
          {SLIM_NODES}
        </div>
      </div>
    )
  }

  return (
    <div
      ref={rootRef}
      className="piano-strip"
      data-open={isOpen ? 'true' : 'false'}
      data-playing={playing ? 'true' : 'false'}
      data-zoom={zoom}
      style={woodStyle}
    >
      {!isOpen ? (
        <button
          type="button"
          className="piano-toggle"
          aria-expanded={false}
          aria-label="Mở đàn"
          onClick={() => setOpen(true)}
        >
          <Icon name="dan" size={24} />
          <span className="piano-toggle-text">Mở đàn ▲</span>
        </button>
      ) : (
        <div className="piano-case">
          <div className="piano-rail">
            <div className="piano-rail-group piano-rail-left">
              <button
                type="button"
                className="prail-play play-btn"
                data-playing={playing ? 'true' : 'false'}
                aria-label={playing ? 'Dừng' : 'Phát'}
                onClick={togglePlay}
              >
                <Icon name={playing ? 'dung' : 'phat'} size={16} />
              </button>
              {props?.onToggleRecording && (
                <button
                  type="button"
                  className="prail-btn prail-rec"
                  aria-pressed={recording}
                  onClick={props.onToggleRecording}
                >
                  <span className="prail-rec-dot" aria-hidden="true" />
                  <span>Ghi nốt</span>
                </button>
              )}
            </div>

            <div className="piano-rail-group piano-rail-center">
              <button
                type="button"
                className="prail-btn prail-shift"
                aria-label="Quãng thấp hơn"
                disabled={zoom === 3 || !win.canShiftLeft}
                onClick={() => setStartOctave((o) => shiftOctaveWindow(zoom, o, -1))}
              >
                ◀
              </button>
              <button
                type="button"
                className="prail-btn prail-oct-cycle"
                aria-label={`${zoom} quãng tám — bấm để đổi`}
                onClick={() =>
                  handleZoomChange(ZOOMS[(ZOOMS.indexOf(zoom) + 1) % ZOOMS.length] as OctaveZoom)
                }
              >
                <span>{zoom} quãng</span>
              </button>
              <button
                type="button"
                className="prail-btn prail-shift"
                aria-label="Quãng cao hơn"
                disabled={zoom === 3 || !win.canShiftRight}
                onClick={() => setStartOctave((o) => shiftOctaveWindow(zoom, o, 1))}
              >
                ▶
              </button>
            </div>

            <div className="piano-rail-group piano-rail-right">
              <button
                type="button"
                className="prail-btn"
                aria-pressed={sustain}
                onClick={() => setPrefs({ sustain: !sustain })}
              >
                <span>Ngân</span>
              </button>
              <button
                type="button"
                className="prail-btn"
                aria-label={`Hiển thị tên nốt: ${labelModeButtonText(labelMode)}`}
                onClick={() => setLabelMode((m) => nextLabelMode(m))}
              >
                <span>{labelModeButtonText(labelMode)}</span>
              </button>
              <button
                type="button"
                className="prail-btn prail-close"
                aria-expanded={true}
                aria-label="Thu nhỏ đàn"
                onClick={() => setOpen(false)}
              >
                <Icon name="dong" size={16} />
              </button>
            </div>
          </div>

          <div
            className="piano-board"
            style={
              {
                ['--white-count' as string]: win.whiteCount,
                ['--bw' as string]: `calc(100% / ${win.whiteCount} * 0.62)`,
              } as CSSProperties
            }
          >
            <div
              className="piano-keys"
              ref={keysRef}
              role="group"
              aria-label="Đàn cầu vồng"
              onKeyDown={onKeysKey}
              onContextMenu={(e) => e.preventDefault()}
            >
              {keyNodes}
            </div>
            {/* Performance moment: while playing, the full keys tuck down and a 26px strip of key tops lights up */}
            <div
              className="piano-slim"
              aria-hidden="true"
              style={
                { ['--bw' as string]: `calc(100% / ${WHITE_KEY_COUNT} * 0.6)` } as CSSProperties
              }
            >
              {SLIM_NODES}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
