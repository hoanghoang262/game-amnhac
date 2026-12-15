import type { PercId } from '@vonhac/contracts'
import {
  buildPlayTimeline,
  type LiveNoteEvent,
  type LivePercEvent,
  MIDI_C4,
  noteColor,
  noteNameWithOctave,
  type ScoreLayout,
} from '@vonhac/core'
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  applyLiveMelodyRecording,
  applyLivePercRecording,
  type DraftTool,
  deleteDraftTarget,
  draftHasContent,
  getInstrumentDraft,
  redoDraft,
  resolvePercHitId,
  setDraftSurface,
  stepWriteMidi,
  stepWritePercHit,
  undoDraft,
  useInstrumentDraft,
} from '@/entities/instrument-draft'
import { ART } from '@/shared/assets/art'
import { audio, band, type PlayEvent, previewPerc, type TimbreId, type Voice } from '@/shared/audio'
import { isTypingTarget, keyBelongsToTarget } from '@/shared/lib/keyboardTarget'
import { showToast } from '@/shared/lib/toast'
import { NoteGlyph } from '@/shared/ui'
import { DanBauSurface } from './DanBauSurface'
import { FluteSurface } from './FluteSurface'
import { InstrumentScoreStage, type PaletteDragPreview } from './InstrumentScoreStage'
import { InstrumentToolbar } from './InstrumentToolbar'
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
  type MelodicSurfaceId,
  midiToKeyCap,
  type PlaygroundInstrumentId,
  resolvePlaygroundInstrument,
  shiftFullStartOctave,
  shiftKeyboardFocus,
  sliceFullOctaveWindow,
} from './keyboardMap'
import { PercussionPads } from './PercussionPads'
import { XylophoneSurface } from './XylophoneSurface'
import './full-piano.css'

export interface FullPianoProps {
  initialInstrument?: TimbreId | PlaygroundInstrumentId
  onNotePress?: (midi: number) => void
  onOpenCompose?: () => void
}

const ZOOMS: readonly FullOctaveZoom[] = [1, 2, 3]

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
 * V9 5-Surface Multi-Instrument Score Playground ("Nhạc cụ", Mode 2).
 * - Compact rotary InstrumentWheel + real engraved `InstrumentScoreStage` (`layoutScore`)
 *   + `InstrumentToolbar` (2/4·3/4·4/4, clickable & draggable note palette,
 *   `Ghi nốt | Thu theo tay | Dạo tự do`, playback, undo/redo/clear, and `<BridgeMenu />`).
 * - Strictly isolated from `entities/score`: reads/writes ONLY `entities/instrument-draft`
 *   (`vonhac:dan:nhap:v1`).
 * - Bidirectional DOM-driven playback lighting across all 5 surfaces + staff playhead.
 */
export function FullPiano({ initialInstrument, onNotePress, onOpenCompose }: FullPianoProps) {
  const draftScore = useInstrumentDraft((s) => s.score)
  const storeSurface = useInstrumentDraft((s) => s.activeSurface)
  const draftTool = useInstrumentDraft((s) => s.tool)
  const eraseMode = useInstrumentDraft((s) => s.eraseMode)
  const selection = useInstrumentDraft((s) => s.selection)
  const playMode = useInstrumentDraft((s) => s.playMode)

  const [surfaceOverride, setSurfaceOverride] = useState<PlaygroundInstrumentId | null>(() =>
    initialInstrument !== undefined ? resolvePlaygroundInstrument(initialInstrument) : null,
  )
  const surface = surfaceOverride ?? storeSurface

  const initialZoom: FullOctaveZoom =
    typeof window !== 'undefined' && window.innerWidth <= 640 ? 1 : 2
  const [zoom, setZoom] = useState<FullOctaveZoom>(initialZoom)
  const [startOctave, setStartOctave] = useState<number>(() => defaultFullStartOctave(initialZoom))
  const [keyFocusOctave, setKeyFocusOctave] = useState<number>(() =>
    defaultFullStartOctave(initialZoom),
  )
  const [sustain, setSustain] = useState(false)
  const [showKeyHints, setShowKeyHints] = useState(true)
  const [labelMode, setLabelMode] = useState<FullLabelMode>('solfege')
  const [activeMidis, setActiveMidis] = useState<number[]>([])
  const [lastNote, setLastNote] = useState<{ midi: number; seq: number } | null>(null)
  const [activePercs, setActivePercs] = useState<PercId[]>([])
  const [playing, setPlaying] = useState(false)
  const [isLiveRecording, setIsLiveRecording] = useState(false)
  const [dragPreview, setDragPreview] = useState<PaletteDragPreview | null>(null)

  const rootRef = useRef<HTMLDivElement>(null)
  const surfaceRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement | null>(null)
  const layoutRef = useRef<ScoreLayout | null>(null)
  const dropHandlerRef = useRef<
    ((clientX: number, clientY: number, item: DraftTool) => boolean) | null
  >(null)

  const seqRef = useRef(0)
  const percHeldRef = useRef(new Map<string, PercId>())
  const percCountsRef = useRef(new Map<PercId, number>())

  // Live capture buffers (performance.now timestamps -> Ring-0 quantize on stop)
  const liveRecActiveRef = useRef(false)
  const liveOriginMsRef = useRef<number | null>(null)
  const liveOpenNotesRef = useRef(new Map<string, { midi: number; onMs: number }>())
  const liveNotesBufRef = useRef<LiveNoteEvent[]>([])
  const livePercBufRef = useRef(new Map<PercId, LivePercEvent[]>())

  // DOM playback lighting counts (zero React re-renders per note!)
  const litMidiCountsRef = useRef(new Map<number, number>())
  const litPercCountsRef = useRef(new Map<PercId, number>())

  const surfaceIdRef = useRef(surface)
  surfaceIdRef.current = surface
  const playModeRef = useRef(playMode)
  playModeRef.current = playMode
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

  // Sync optional `initialInstrument` prop into store on mount in browser
  useEffect(() => {
    if (initialInstrument !== undefined) {
      setDraftSurface(resolvePlaygroundInstrument(initialInstrument))
      setSurfaceOverride(null)
    }
  }, [initialInstrument])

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

  // Clear all DOM playback lighting & playhead safely
  const clearPlaybackDom = useCallback(() => {
    litMidiCountsRef.current.clear()
    litPercCountsRef.current.clear()
    const root = rootRef.current
    if (root) {
      for (const el of root.querySelectorAll<HTMLElement>('[data-lit="true"]')) {
        el.removeAttribute('data-lit')
      }
    }
    const svg = svgRef.current
    if (svg) {
      for (const el of svg.querySelectorAll<SVGElement>('[data-playing="true"]')) {
        el.removeAttribute('data-playing')
      }
      const line = svg.querySelector<SVGLineElement>('[data-playhead="true"]')
      if (line) line.setAttribute('opacity', '0')
    }
  }, [])

  const stopDraftPlayback = useCallback(() => {
    band.stop()
    clearPlaybackDom()
    setPlaying(false)
  }, [clearPlaybackDom])

  // Stop audio & sustain cleanly on unmount (C1.6)
  useEffect(() => {
    return () => {
      band.stop()
      audio.setSustain(false)
    }
  }, [])

  // ---- Live recording flush & toggle ----
  const flushAndStopLiveRecording = useCallback(() => {
    if (!liveRecActiveRef.current) return
    const now = performance.now()
    for (const [src, open] of liveOpenNotesRef.current) {
      liveNotesBufRef.current.push({
        midi: open.midi,
        onMs: open.onMs,
        offMs: Math.max(open.onMs + 60, now),
      })
      liveOpenNotesRef.current.delete(src)
    }
    const origin = liveOriginMsRef.current ?? now
    const notes = liveNotesBufRef.current
    const percs = livePercBufRef.current

    liveRecActiveRef.current = false
    liveOriginMsRef.current = null
    liveNotesBufRef.current = []
    livePercBufRef.current = new Map()
    setIsLiveRecording(false)

    let wrote = false
    if (notes.length > 0) {
      wrote = applyLiveMelodyRecording(notes, origin) || wrote
    }
    if (percs.size > 0) {
      wrote = applyLivePercRecording(percs, origin) || wrote
    }
    if (wrote) {
      showToast('Đã ghi bản thu theo tay lên khuông nhạc!', 2000)
    }
  }, [])

  const startLiveRecording = useCallback(() => {
    stopDraftPlayback()
    liveOpenNotesRef.current.clear()
    liveNotesBufRef.current = []
    livePercBufRef.current = new Map()
    liveOriginMsRef.current = null
    liveRecActiveRef.current = true
    setIsLiveRecording(true)
  }, [stopDraftPlayback])

  const handleToggleLiveRecord = useCallback(() => {
    if (liveRecActiveRef.current) {
      flushAndStopLiveRecording()
    } else {
      startLiveRecording()
    }
  }, [flushAndStopLiveRecording, startLiveRecording])

  // Leaving 'live' mode automatically finalizes any active live recording
  useEffect(() => {
    if (playMode !== 'live' && liveRecActiveRef.current) {
      flushAndStopLiveRecording()
    }
  }, [playMode, flushAndStopLiveRecording])

  // ---- Bidirectional Draft Playback (C1.6 — zero React re-renders per note!) ----
  const toggleDraftPlayback = useCallback(() => {
    if (band.playing) {
      stopDraftPlayback()
      return
    }
    if (liveRecActiveRef.current) {
      flushAndStopLiveRecording()
    }
    const currentScore = getInstrumentDraft().score
    if (!draftHasContent(currentScore)) {
      showToast('Bản nháp đang trống — hãy chơi vài nốt trước', 1800)
      return
    }
    void audio.unlock()
    const tl = buildPlayTimeline(currentScore, currentScore.bpm)
    if (tl.totalTicks <= 0) return

    // Resolve true per-hit percussion timbre encoded in `hit.syllable` so all 8 instruments
    // sound with their real timbre and light their exact matching pad during playback.
    const playbackEvents: PlayEvent[] = tl.events.map((ev) =>
      ev.perc && !ev.rest && ev.syllable
        ? { ...ev, perc: resolvePercHitId(ev.syllable, ev.perc) }
        : ev,
    )

    clearPlaybackDom()
    setPlaying(true)

    const updatePlayhead = (ev: PlayEvent) => {
      const svg = svgRef.current
      const lay = layoutRef.current
      if (!svg || !lay) return
      const line = svg.querySelector<SVGLineElement>('[data-playhead="true"]')
      if (!line) return
      let targetX: number | null = null
      let y1 = 0
      let y2 = 0
      for (const sys of lay.systems) {
        if (ev.track === 'melody' && !lay.melodyHidden) {
          const n = sys.notes.find((it) => it.bar === ev.bar && it.index === ev.index)
          if (n) {
            targetX = n.x
            y1 = sys.staff.topY - 10
            y2 = sys.staff.bottomY + 14
            break
          }
        }
        if (ev.perc && lay.melodyHidden) {
          const h = sys.hits.find(
            (it) => it.rowId === ev.track && it.bar === ev.bar && it.index === ev.index,
          )
          if (h) {
            const row = sys.rhythmRows.find((r) => r.rowId === ev.track)
            targetX = h.x
            y1 = (row?.top ?? sys.y) + 6
            y2 = (row ? row.top + row.height : sys.y + sys.height) - 6
            break
          }
        }
      }
      if (targetX !== null) {
        line.setAttribute('x1', String(targetX))
        line.setAttribute('x2', String(targetX))
        line.setAttribute('y1', String(y1))
        line.setAttribute('y2', String(y2))
        line.setAttribute('opacity', '1')
      }
    }

    const setDomLit = (selector: string, lit: boolean) => {
      const root = rootRef.current
      if (!root) return
      for (const el of root.querySelectorAll<HTMLElement>(selector)) {
        if (lit) el.dataset.lit = 'true'
        else el.removeAttribute('data-lit')
      }
    }

    const setStaffItemPlaying = (ev: PlayEvent, active: boolean) => {
      const svg = svgRef.current
      if (!svg) return
      const sel =
        ev.track === 'melody'
          ? `[data-draft-note="${ev.bar}:${ev.index}"]`
          : ev.perc
            ? `[data-draft-hit="${ev.track}:${ev.bar}:${ev.index}"]`
            : null
      if (!sel) return
      const el = svg.querySelector<SVGElement>(sel)
      if (!el) return
      if (active) el.dataset.playing = 'true'
      else el.removeAttribute('data-playing')
    }

    const trackSettings: Record<string, { instrument?: TimbreId; volume?: number }> = {
      melody: {
        instrument: currentScore.melody.instrument,
        volume: currentScore.volumes.melody,
      },
    }
    for (const em of currentScore.extraMelodies) {
      trackSettings[em.id] = {
        instrument: em.instrument,
        volume: currentScore.volumes.rows[em.id] ?? 0.8,
      }
    }
    for (const r of currentScore.rhythm) {
      trackSettings[r.id] = {
        volume: currentScore.volumes.rows[r.id] ?? 0.8,
      }
    }

    band.play({
      events: playbackEvents,
      bpm: currentScore.bpm,
      totalTicks: tl.totalTicks,
      tracks: trackSettings,
      onEvent: (ev) => {
        if (ev.midi !== null && !ev.rest) {
          const nextCount = (litMidiCountsRef.current.get(ev.midi) ?? 0) + 1
          litMidiCountsRef.current.set(ev.midi, nextCount)
          setDomLit(`[data-midi="${ev.midi}"]`, true)
        }
        if (ev.perc && !ev.rest) {
          const nextCount = (litPercCountsRef.current.get(ev.perc) ?? 0) + 1
          litPercCountsRef.current.set(ev.perc, nextCount)
          setDomLit(`[data-perc="${ev.perc}"]`, true)
        }
        setStaffItemPlaying(ev, true)
        updatePlayhead(ev)
      },
      onEventEnd: (ev) => {
        if (ev.midi !== null && !ev.rest) {
          const nextCount = Math.max(0, (litMidiCountsRef.current.get(ev.midi) ?? 1) - 1)
          if (nextCount === 0) {
            litMidiCountsRef.current.delete(ev.midi)
            setDomLit(`[data-midi="${ev.midi}"]`, false)
          } else {
            litMidiCountsRef.current.set(ev.midi, nextCount)
          }
        }
        if (ev.perc && !ev.rest) {
          const nextCount = Math.max(0, (litPercCountsRef.current.get(ev.perc) ?? 1) - 1)
          if (nextCount === 0) {
            litPercCountsRef.current.delete(ev.perc)
            setDomLit(`[data-perc="${ev.perc}"]`, false)
          } else {
            litPercCountsRef.current.set(ev.perc, nextCount)
          }
        }
        setStaffItemPlaying(ev, false)
      },
      onEnd: () => {
        clearPlaybackDom()
        setPlaying(false)
      },
    })
  }, [clearPlaybackDom, flushAndStopLiveRecording, stopDraftPlayback])

  const handleLayoutChange = useCallback((lay: ScoreLayout) => {
    layoutRef.current = lay
  }, [])

  const handlePaletteDrop = useCallback((clientX: number, clientY: number, item: DraftTool) => {
    return dropHandlerRef.current?.(clientX, clientY, item) ?? false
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
      previewPerc(id, true)

      const mode = playModeRef.current
      if (mode === 'step') {
        stepWritePercHit(id)
      } else if (mode === 'live') {
        if (!liveRecActiveRef.current) {
          startLiveRecording()
        }
        const now = performance.now()
        if (liveOriginMsRef.current === null) liveOriginMsRef.current = now
        const list = livePercBufRef.current.get(id) ?? []
        list.push({ onMs: now })
        livePercBufRef.current.set(id, list)
      }
    },
    [startLiveRecording, syncActivePercs],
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
    setSurfaceOverride(null)
    setDraftSurface(next)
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

  // Mode-scoped shortcuts for Nhạc cụ (Space, Ctrl+Z/Y, Delete/Backspace) using shared keyboardTarget guards (C1.5 + A6)
  useEffect(() => {
    let lastPointer = Number.NEGATIVE_INFINITY
    let lastPointerTarget: EventTarget | null = null
    let pointerFocused: EventTarget | null = null

    const onPointer = (e: PointerEvent) => {
      lastPointer = performance.now()
      lastPointerTarget = e.target
    }
    const onFocus = (e: FocusEvent) => {
      const target = e.target as Node | null
      const ptr = lastPointerTarget as Node | null
      const sameControl =
        target !== null && ptr !== null && (target === ptr || target.contains(ptr))
      pointerFocused = performance.now() - lastPointer < 800 && sameControl ? e.target : null
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]')) return
      if (isTypingTarget(e.target) || e.altKey) return
      if (keyBelongsToTarget(e.target, e.key, pointerFocused === e.target)) return
      const mod = e.ctrlKey || e.metaKey
      const k = e.key

      if (mod) {
        if (k === 'z' || k === 'Z') {
          e.preventDefault()
          if (e.shiftKey) redoDraft()
          else undoDraft()
          return
        }
        if (k === 'y' || k === 'Y') {
          e.preventDefault()
          redoDraft()
          return
        }
        return
      }

      if (k === ' ' || e.code === 'Space') {
        e.preventDefault()
        ;(document.activeElement as HTMLElement | null)?.blur?.()
        toggleDraftPlayback()
        return
      }

      if (k === 'Delete' || k === 'Backspace') {
        e.preventDefault()
        deleteDraftTarget()
      }
    }

    window.addEventListener('pointerdown', onPointer, true)
    window.addEventListener('focusin', onFocus, true)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointer, true)
      window.removeEventListener('focusin', onFocus, true)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [toggleDraftPlayback])

  // Melodic surfaces: multitouch pointer + glissando + computer keyboard (A..' / W..P / Z-X)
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
      setLastNote({ midi, seq: seqRef.current })

      const timbre = surfaceIdRef.current as MelodicSurfaceId
      const voice = audio.playNote(timbre, midi, { sustain: sustainRef.current })
      if (voice) heldVoices.set(source, voice)
      onNotePressRef.current?.(midi)

      const mode = playModeRef.current
      if (mode === 'step') {
        stepWriteMidi(midi)
      } else if (mode === 'live') {
        if (!liveRecActiveRef.current) {
          startLiveRecording()
        }
        const now = performance.now()
        if (liveOriginMsRef.current === null) liveOriginMsRef.current = now
        liveOpenNotesRef.current.set(source, { midi, onMs: now })
      }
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
      const openLive = liveOpenNotesRef.current.get(source)
      if (openLive) {
        liveOpenNotesRef.current.delete(source)
        const now = performance.now()
        liveNotesBufRef.current.push({
          midi: openLive.midi,
          onMs: openLive.onMs,
          offMs: Math.max(openLive.onMs + 50, now),
        })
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
      if (document.querySelector('[aria-modal="true"]')) return
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return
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
  }, [surface, startLiveRecording, syncActiveList])

  // Percussion surface: computer keyboard keys 1–8 (Digit1..Digit8 & Numpad1..Numpad8)
  useEffect(() => {
    if (surface !== 'percussion') return

    const onKeyDown = (e: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]')) return
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return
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
      ref={rootRef}
      className="full-piano"
      data-zoom={zoom}
      data-active-surface={surface}
      data-focus-octave={keyFocusOctave}
      data-key-hints={showKeyHints ? 'on' : 'off'}
      data-playing={playing ? 'true' : 'false'}
      style={woodStyle}
    >
      {/* Top Stage Row: Compact Rotary Instrument Wheel (Left) + Real Engraved Score Stage (Right) */}
      <div className="fp-stage-row">
        <InstrumentWheel activeInstrument={surface} onSelect={handleInstrumentPick} />

        <section
          className="fp-score-card"
          data-instrument-score-stage="true"
          aria-label="Khuông nhạc bản nháp"
        >
          <InstrumentToolbar
            playing={playing}
            onTogglePlay={toggleDraftPlayback}
            isLiveRecording={isLiveRecording}
            onToggleLiveRecord={handleToggleLiveRecord}
            onOpenCompose={onOpenCompose}
            onDragPreviewChange={setDragPreview}
            onPaletteDrop={handlePaletteDrop}
          />
          <InstrumentScoreStage
            score={draftScore}
            activeSurface={surface}
            tool={draftTool}
            eraseMode={eraseMode}
            selection={selection}
            labelMode={labelMode}
            emptyPrompt={currentMeta.emptyPrompt}
            isLiveRecording={isLiveRecording}
            onStopLiveRecording={flushAndStopLiveRecording}
            dragPreview={dragPreview}
            svgRef={svgRef}
            onLayoutChange={handleLayoutChange}
            dropHandlerRef={dropHandlerRef}
          />
        </section>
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

      {/* Floating pointer drag-and-drop badge from note palette */}
      {dragPreview && (
        <div
          className="fp-drag-ghost"
          aria-hidden="true"
          style={{
            transform: `translate3d(${dragPreview.clientX - 20}px, ${dragPreview.clientY - 24}px, 0)`,
          }}
        >
          <NoteGlyph
            d={dragPreview.dot ? (dragPreview.base * 3) / 2 : dragPreview.base}
            rest={dragPreview.rest}
            size={24}
          />
        </div>
      )}
    </div>
  )
}
