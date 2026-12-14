import {
  type AccidentalKind,
  MAX_LINE_BARS,
  MAX_SCORE_BARS,
  MAX_WRITTEN_PITCH,
  type MelodyInstrument,
  MIN_WRITTEN_PITCH,
  type PercId,
  type ScoreTimeSig,
} from '@vonhac/contracts'
import {
  addBarToLine,
  addMelodyTrack,
  appendLine,
  barCount,
  barTickX,
  capacityOf,
  clearBar,
  clearRhythmHit,
  duplicateBar,
  type ExtraMelodySystemLayout,
  effectiveLineBars,
  hasPickup,
  hitTestScore,
  ledgerSteps,
  locateInSystem,
  melodyTrackBars,
  midiToStep,
  noteName,
  removeBarFromLine,
  removeLine,
  removeMelodyTrack,
  removeNoteOnTrack,
  type ScoreBarLayout,
  type ScoreHit,
  type ScoreNoteLayout,
  type ScorePageLayout,
  type ScoreSystemLayout,
  setHideMelodyBadge,
  setLineInstrument,
  setMelodyTrackInstrument,
  setNoteDurationOnTrack,
  setTimeSig,
  startTicks,
  toggleTieOnTrack,
} from '@vonhac/core'
import {
  memo,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  apply,
  assembleAll,
  commit,
  FULL_ASSEMBLY,
  getEditor,
  isAssemblyReady,
  onEditorFx,
  type SheetAssembly,
  select,
  setActiveMelody,
  setAssemblyPiece,
  setFocusMode,
  showStaff,
  useEditor,
} from '@/entities/score'
import { DecorLayer, useDecorTool } from '@/features/canvas-decor'
import { hearSelected, NoteHandle, setPitch, toggleNoteAccidental } from '@/features/edit-note'
import { LyricInput, type LyricSlot } from '@/features/lyrics-edit'
import {
  type DragKind,
  landingTick,
  placeAt,
  registerDropTarget,
  subscribeDragKind,
} from '@/features/place-note'
import {
  getPlayback,
  phraseRanges,
  play,
  playPhrase,
  setLiveTrack,
  setLoop,
  setRange,
  stop,
  subscribePlayhead,
  usePlayback,
} from '@/features/playback'
import { addRow, removeRow, setInstrument, snapTick, tapRhythm } from '@/features/rhythm-edit'
import { ART, kodalyHandForMidi } from '@/shared/assets/art'
import { audio, previewPerc } from '@/shared/audio'
import { melodyMeta, percMeta } from '@/shared/lib/bandMeta'
import { showToast } from '@/shared/lib/toast'
import { usePrefs } from '@/shared/settings/prefs'
import { Icon, InstrumentArt } from '@/shared/ui'
import { clearTextCache, type Fit, fitScore, fitScrollableScore, G } from './fit'
import { Accidental, Beam, Clef, Flags, Rest, Tie, TimeSig } from './Glyphs'
import { type LaneBadgeItem, LaneBadgesOverlay, PaperHeader } from './LaneControls'
import './score-view.css'

/** What the page / stage mode needs to know about paging. */
export interface ScorePageInfo {
  pages: number
  perPage: number
  /** Page of each bar. */
  pageOfBar: number[]
}

export interface ScoreViewProps {
  /** Paginated presentation mode (used by Stage/TV mode); false = continuous scrollable notebook. */
  paginated?: boolean
  page?: number
  onPage?: (page: number) => void
  onInfo?: (info: ScorePageInfo) => void
  /** Ref forwarded to the active score SVG so PNG export can capture it cleanly. */
  svgExportRef?: RefObject<SVGSVGElement | null>
  /** Dark stage presentation backdrop (Stage/TV mode). */
  stageDark?: boolean
}

const PAD = 14
const LANE_COL_W_DESKTOP = 116
const LANE_COL_W_COMPACT = 76
const CARD_PAD_X_DESKTOP = 12
const CARD_PAD_X_COMPACT = 8
const LANE_GAP_DESKTOP = 0
const LANE_GAP_COMPACT = 0
const SCROLL_TOP_PAD_PX = 40

/** Shared airy left margins for fallback Phrase Card & tinted Instrument Lane when lane column is hidden. */
function laneGeometry(staffLeft: number): { cardX: number; laneLeft: number } {
  const cardX = Math.max(2, staffLeft - 42)
  const laneLeft = Math.max(cardX + 8, staffLeft - 34)
  return { cardX, laneLeft }
}

/** Real sheet-music staff lead-in left of Treble Clef (`|══ 𝄞`). */
function staffDrawStart(staffLeft: number, paginated: boolean): number {
  return !paginated && staffLeft >= G * 2 ? staffLeft - G * 0.78 : staffLeft
}

interface TrackRowBounds {
  primary: { top: number; bottom: number } | null
  extras: { id: string; instrument: MelodyInstrument; top: number; bottom: number }[]
  rhythms: { rowId: string; instrument: PercId; top: number; bottom: number }[]
  lastRowBottom: number
}

/**
 * Single source of truth for vertical track row bounds `[top, bottom]` (virtual px) shared by
 * Left Instrument Header Cells (`.sv-lane-badge`), Right Staff/Rhythm Track Bands (`.lane-band`),
 * Phrase Card framing, and drag-drop hit detection — guaranteeing 0.00px vertical alignment.
 */
function computeTrackBounds(
  sys: ScoreSystemLayout,
  m: Fit['layout']['metrics'],
  showLyrics: boolean,
  hidden: boolean,
): TrackRowBounds {
  let primary: { top: number; bottom: number } | null = null
  let lastRowBottom = sys.y + sys.height - m.systemGap

  if (!hidden) {
    const top = sys.staff.topY - G * 2.15
    const lastLyric =
      showLyrics && sys.lyricLanes.length > 0
        ? sys.lyricLanes[sys.lyricLanes.length - 1]
        : undefined
    const bottom = lastLyric
      ? lastLyric.y + m.lyricLaneH / 2 + G * 0.35
      : Math.max(sys.staff.bottomY + G * 1.25, sys.staff.zoneBottom + G * 0.2)
    primary = { top, bottom }
    lastRowBottom = bottom
  }

  const extras = hidden
    ? []
    : sys.extraMelodies.map((em) => {
        const top = em.staff.topY - G * 2.0
        const bottom = Math.max(em.staff.bottomY + G * 1.25, em.staff.zoneBottom + G * 0.2)
        lastRowBottom = Math.max(lastRowBottom, bottom)
        return { id: em.id, instrument: em.instrument, top, bottom }
      })

  const rhythms = sys.rhythmRows.map((rl) => {
    const top = rl.top + G * 0.72
    const bottom = rl.top + rl.height
    lastRowBottom = Math.max(lastRowBottom, bottom)
    return { rowId: rl.rowId, instrument: rl.instrument, top, bottom }
  })

  return { primary, extras, rhythms, lastRowBottom }
}

/** Saturated elementary rainbow notehead palette (C..B). */
const V8_NOTE_FILL: Record<number, string> = {
  0: '#ee3b3b', // Đô
  2: '#ff8a1d', // Rê
  4: '#f2c200', // Mi
  5: '#22b14c', // Pha
  7: '#00a8b5', // Son
  9: '#2b75f0', // La
  11: '#8e44ec', // Si
}

/** High-contrast solfège badge ink per pitch class. */
const SOLFEGE_INK: Record<number, string> = {
  0: '#c62828', // Đô
  2: '#c25900', // Rê
  4: '#8a6300', // Mi
  5: '#1b7a38', // Pha
  7: '#007882', // Son
  9: '#1d5bbf', // La
  11: '#6e28b5', // Si
}

/** Soft pastel pill tint behind each solfège badge. */
const SOLFEGE_BG: Record<number, string> = {
  0: '#fff1f1',
  2: '#fff6eb',
  4: '#fefce8',
  5: '#effdf3',
  7: '#ecfeff',
  9: '#eff6ff',
  11: '#f5f3ff',
}

function v8PitchColor(midi: number): string {
  const pc = ((midi % 12) + 12) % 12
  return V8_NOTE_FILL[pc] ?? '#231914'
}

/** True when a verse-0 lyric syllable duplicates the note's Vietnamese solfège name (including Fa/Pha). */
function matchesNoteSolfege(lyric: string | undefined, midi: number): boolean {
  if (!lyric) return false
  const clean = lyric.trim().toLowerCase()
  if (!clean) return false
  const expected = noteName(midi).toLowerCase()
  return clean === expected || (expected === 'pha' && clean === 'fa')
}

type Ghost =
  | {
      kind: 'note'
      x: number
      y: number
      p: number
      rest: boolean
      bar: number
      ledgers: number[]
      staffTopY: number
      staffLeft: number
      staffRight: number
    }
  | { kind: 'slot'; x: number; y: number; w: number; bar: number }
  | { kind: 'lane'; x: number; y: number }
  | null

type DragDropZone =
  | { kind: 'blank-sheet'; label: string }
  | { kind: 'append-zone'; label: string }
  | { kind: 'clef-slot' }
  | { kind: 'timesig-slot'; sig?: ScoreTimeSig }
  | { kind: 'barline-edge'; sysIndex: number }
  | { kind: 'endbar-slot' }
  | {
      kind: 'melody-lane'
      trackId: string
      sysIndex: number
      instrument: MelodyInstrument
      label: string
    }
  | { kind: 'perc-lane'; rowId: string; percId: PercId; label: string }
  | {
      kind: 'modifier-note'
      modifier: 'dot' | 'tie' | AccidentalKind
      bar: number
      index: number
      trackId: string
      x: number
      y: number
      label: string
    }
  | null

const SHORT_SHAPE_LABEL: Record<number, string> = {
  16: 'Tròn',
  8: 'Trắng',
  4: 'Đen',
  2: 'Móc đơn',
  1: 'Móc kép',
}

const REST_SHAPE_LABEL: Record<number, string> = {
  16: 'Lặng tròn',
  8: 'Lặng trắng',
  4: 'Lặng đen',
  2: 'Lặng đơn',
  1: 'Lặng kép',
}

function toggleDottedDuration(d: number): number | null {
  if (d === 4) return 6
  if (d === 6) return 4
  if (d === 8) return 12
  if (d === 12) return 8
  if (d === 2) return 3
  if (d === 3) return 2
  return null
}

interface SparkleBurst {
  id: number
  x: number
  y: number
}

const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

function playSnapChime(baseMidi = 72) {
  void audio.unlock()
  const t = audio.now() + 0.008
  audio.noteWith('xylophone', baseMidi, t, 0.22)
  audio.noteWith('xylophone', baseMidi + 4, t + 0.055, 0.3)
}

function playFanfareChime() {
  void audio.unlock()
  const t = audio.now() + 0.01
  const notes = [72, 76, 79, 84]
  notes.forEach((midi, idx) => {
    audio.noteWith('xylophone', midi, t + idx * 0.07, idx === notes.length - 1 ? 0.55 : 0.26)
  })
}

/** Spiral binding loops along the top edge of the notebook sheet. */
function SpiralBinding() {
  return (
    <div className="sv-spiral" aria-hidden="true">
      <svg
        className="sv-spiral-svg"
        viewBox="0 0 1000 24"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {Array.from({ length: 24 }, (_, i) => {
          const x = 24 + i * 41.4
          return (
            <g key={x}>
              <circle cx={x} cy={17} r={4.2} className="sv-spiral-hole" />
              <path
                d={`M ${x - 4} 17 C ${x - 5} 3, ${x + 5} 3, ${x + 4} 17`}
                className="sv-spiral-wire"
              />
            </g>
          )
        })}
      </svg>
    </div>
  )
}

function BlankStaffIllustration() {
  return (
    <div className="sv-blank-icons" aria-hidden="true">
      <span className="sv-blank-mini-staff">
        <svg width="46" height="28" viewBox="0 0 46 28" aria-hidden="true">
          {[4, 9, 14, 19, 24].map((y) => (
            <line key={y} x1="3" x2="43" y1={y} y2={y} stroke="#475569" strokeWidth="1.4" />
          ))}
        </svg>
      </span>
      <span className="sv-blank-plus">+</span>
      <span className="sv-blank-inst-pill">
        <InstrumentArt id="piano" size={24} />
      </span>
      <span className="sv-blank-inst-pill">
        <InstrumentArt id="sao" size={24} />
      </span>
      <span className="sv-blank-inst-pill">
        <InstrumentArt id="trong" size={24} />
      </span>
    </div>
  )
}

/** Delicate colorful Vietnamese elementary textbook watercolor-style meadow + singing bird footer. */
function TextbookFooterIllustration() {
  return (
    <div className="sv-textbook-footer" aria-hidden="true">
      <svg
        className="sv-textbook-footer-svg"
        viewBox="0 0 1200 76"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 54 C 180 28, 370 66, 590 46 C 820 24, 1020 58, 1200 36 L 1200 76 L 0 76 Z"
          fill="#e7f7df"
          opacity="0.72"
        />
        <path
          d="M0 64 C 240 44, 460 72, 720 54 C 940 38, 1090 62, 1200 50 L 1200 76 L 0 76 Z"
          fill="#d3f0c4"
          opacity="0.78"
        />
      </svg>
      <div className="sv-footer-scenery">
        <svg
          className="sv-footer-flowers"
          viewBox="0 0 140 42"
          width="124"
          height="38"
          aria-hidden="true"
        >
          <path
            d="M22 40 Q20 26 16 18M22 40 Q24 25 29 16"
            stroke="#4d9e3f"
            strokeWidth="2"
            fill="none"
          />
          <circle cx="16" cy="17" r="5.5" fill="#fb7185" />
          <circle cx="16" cy="17" r="2.1" fill="#fde047" />
          <circle cx="29" cy="15" r="5" fill="#38bdf8" />
          <circle cx="29" cy="15" r="2" fill="#fef08a" />
          <path d="M72 40 Q70 28 67 21" stroke="#4d9e3f" strokeWidth="1.9" fill="none" />
          <circle cx="67" cy="19" r="4.8" fill="#facc15" />
          <circle cx="67" cy="19" r="1.9" fill="#ea580c" />
        </svg>

        <div className="sv-footer-bird-wrap">
          <svg
            className="sv-footer-notes"
            viewBox="0 0 44 28"
            width="38"
            height="24"
            aria-hidden="true"
          >
            <g fill="#0284c7" opacity="0.82">
              <ellipse cx="10" cy="20" rx="3.4" ry="2.4" transform="rotate(-22 10 20)" />
              <path d="M12.8 19.5V8l10-2.5v11.5" stroke="#0284c7" strokeWidth="1.8" fill="none" />
              <ellipse cx="20" cy="17.5" rx="3.4" ry="2.4" transform="rotate(-22 20 17.5)" />
            </g>
          </svg>
          <svg
            className="sv-footer-bird"
            viewBox="0 0 56 44"
            width="46"
            height="36"
            aria-hidden="true"
          >
            <ellipse
              cx="27"
              cy="25"
              rx="13"
              ry="10.5"
              fill="#38bdf8"
              stroke="#0369a1"
              strokeWidth="1.5"
            />
            <ellipse cx="29" cy="28" rx="8.5" ry="6" fill="#e0f2fe" />
            <path d="M15 24 C8 20, 7 28, 15 29 Z" fill="#0284c7" />
            <path d="M21 23 C24 18, 31 19, 28 26 Z" fill="#0ea5e9" />
            <circle cx="34" cy="21.5" r="2" fill="#1e293b" />
            <circle cx="34.6" cy="20.9" r="0.7" fill="#ffffff" />
            <path
              d="M39.5 22 L46 20.5 L40.5 25 Z"
              fill="#f59e0b"
              stroke="#b45309"
              strokeWidth="1"
            />
            <path
              d="M24 35 L22 41M30 35 L31 41"
              stroke="#b45309"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
          </svg>
        </div>
      </div>
    </div>
  )
}

/** Pure vector Kodály / Curwen Solfège Hand Sign card rendered directly below pitched notes (SGK p.22). */
function KodalyHandGlyph({ midi, x, y }: { midi: number; x: number; y: number }) {
  const spec = kodalyHandForMidi(midi)
  return (
    <g
      className="kodaly-hand-g"
      data-hand-sign={spec.stickerKind}
      transform={`translate(${x} ${y})`}
      pointerEvents="none"
    >
      <rect
        x={-17}
        y={-13.5}
        width={34}
        height={27}
        rx={8.5}
        fill={spec.softFill}
        stroke={spec.accent}
        strokeWidth={1.35}
      />
      <g
        transform="translate(-14.9 -12.4) scale(0.62)"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: static Ring-0 internal Kodály SVG paths
        dangerouslySetInnerHTML={{ __html: spec.svgInner }}
      />
    </g>
  )
}

/** Crisp textbook mini percussion icon rendered beneath struck rhythm beats (SGK p.28). */
function MiniPercBeatGlyph({ id, x, y }: { id: PercId; x: number; y: number }) {
  return (
    <g
      className="perc-beat-icon"
      data-perc-icon={id}
      transform={`translate(${x} ${y})`}
      pointerEvents="none"
    >
      {id === 'trong' && (
        <>
          <rect
            x={-7}
            y={-4.5}
            width={14}
            height={9.5}
            rx={2.5}
            fill="#ef4444"
            stroke="#991b1b"
            strokeWidth={1.1}
          />
          <ellipse
            cx={0}
            cy={-4.5}
            rx={7}
            ry={2.4}
            fill="#fef3c7"
            stroke="#991b1b"
            strokeWidth={1}
          />
          <path
            d="M-5.5 -8.5L-1 -4.5M5.5 -8.5L1 -4.5"
            stroke="#b45309"
            strokeWidth={1.35}
            strokeLinecap="round"
          />
        </>
      )}
      {id === 'thanh-phach' && (
        <>
          <rect
            x={-8}
            y={-2}
            width={16}
            height={3.6}
            rx={1.6}
            transform="rotate(-26)"
            fill="#b45309"
            stroke="#78350f"
            strokeWidth={1}
          />
          <rect
            x={-8}
            y={-2}
            width={16}
            height={3.6}
            rx={1.6}
            transform="rotate(26)"
            fill="#d97706"
            stroke="#78350f"
            strokeWidth={1}
          />
        </>
      )}
      {id === 'song-loan' && (
        <>
          <circle cx={-1.5} cy={1} r={6.2} fill="#b45309" stroke="#78350f" strokeWidth={1.1} />
          <circle cx={-1.5} cy={1} r={2.1} fill="#fde68a" />
          <path d="M2 -4.5 C6 -6, 8 -2, 6.8 2" stroke="#475569" strokeWidth={1.3} fill="none" />
          <circle cx={6.8} cy={2.4} r={2.2} fill="#78350f" />
        </>
      )}
      {id === 'tambourine' && (
        <>
          <circle cx={0} cy={0} r={6.8} fill="#fef08a" stroke="#0284c7" strokeWidth={2.2} />
          <circle cx={-6.8} cy={0} r={1.5} fill="#f59e0b" />
          <circle cx={6.8} cy={0} r={1.5} fill="#f59e0b" />
          <circle cx={0} cy={-6.8} r={1.5} fill="#f59e0b" />
          <circle cx={0} cy={6.8} r={1.5} fill="#f59e0b" />
        </>
      )}
      {id === 'triangle' && (
        <>
          <path
            d="M0 -7 L7.2 5.8 H-7.2 Z"
            fill="none"
            stroke="#0284c7"
            strokeWidth={1.85}
            strokeLinejoin="round"
          />
          <path d="M4.5 -5.5 L8.5 -1.5" stroke="#64748b" strokeWidth={1.4} strokeLinecap="round" />
        </>
      )}
      {id === 'maracas' && (
        <>
          <g transform="rotate(-24)">
            <ellipse
              cx={-2.5}
              cy={-2.8}
              rx={3.8}
              ry={4.8}
              fill="#2563eb"
              stroke="#1e3a8a"
              strokeWidth={1}
            />
            <path d="M-2.5 2V7.5" stroke="#b45309" strokeWidth={1.7} strokeLinecap="round" />
          </g>
          <g transform="rotate(24)">
            <ellipse
              cx={2.5}
              cy={-2.8}
              rx={3.8}
              ry={4.8}
              fill="#ef4444"
              stroke="#991b1b"
              strokeWidth={1}
            />
            <path d="M2.5 2V7.5" stroke="#b45309" strokeWidth={1.7} strokeLinecap="round" />
          </g>
        </>
      )}
      {(id === 'vo-tay' || id === 'giam-chan') && (
        <circle cx={0} cy={0} r={5.8} fill="#fed7aa" stroke="#ea580c" strokeWidth={1.4} />
      )}
    </g>
  )
}

/**
 * V9 Jigsaw Storybook Sheet Stage:
 * - Clean top playback + teacher popover + labeled Viết/Chọn/Kéo header
 * - Blank-sheet & mid-assembly 5 magnetic drop slots with snap chimes & sparkle bursts
 * - `phraseRanges`-derived clickable Câu N play/stop/loop badges vs Ô M bar labels
 * - Master Column Grid classical engraving with accidentals, rainbow noteheads & Karaoke lyrics.
 */
export function ScoreView({
  paginated = false,
  page = 0,
  onPage,
  onInfo,
  svgExportRef,
  stageDark = false,
}: ScoreViewProps) {
  const score = useEditor((s) => s.score)
  const assembly = useEditor((s) => s.assembly)
  const selection = useEditor((s) => s.selection)
  const tool = useEditor((s) => s.tool)
  const activeMelodyId = useEditor((s) => s.activeMelodyId)
  const eraseMode = useEditor((s) => s.eraseMode)
  const pointerMode = useEditor((s) => s.pointerMode)
  const focusMode = useEditor((s) => s.focusMode)
  const hideStaff = useEditor((s) => s.hideStaff)
  const playing = usePlayback((p) => p.playing)
  const decorTool = useDecorTool()
  const big = usePrefs().staffZoom > 1

  const paperRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const appendDropRef = useRef<HTMLButtonElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const canvasRef = useRef<HTMLDivElement>(null)
  const fxRef = useRef<HTMLDivElement>(null)
  const playheadRef = useRef<HTMLDivElement>(null)

  const [size, setSize] = useState({
    w: 0,
    h: 0,
    vh: 720,
    laneColW: LANE_COL_W_DESKTOP,
    laneGap: LANE_GAP_DESKTOP,
  })
  const [fontsTick, setFontsTick] = useState(0)
  const [ghost, setGhost] = useState<Ghost>(null)
  const [dragZone, setDragZone] = useState<DragDropZone>(null)
  const [activeDragKind, setActiveDragKind] = useState<DragKind | null>(null)
  const [panning, setPanning] = useState(false)
  const [sparkles, setSparkles] = useState<SparkleBurst[]>([])
  const [lyric, setLyric] = useState<LyricSlot | null>(null)
  const [activePhraseIdx, setActivePhraseIdx] = useState<number | null>(null)
  const [loopingPhraseIdx, setLoopingPhraseIdx] = useState<number | null>(null)
  const [barMenu, setBarMenu] = useState<{ bar: number; left: number; top: number } | null>(null)
  const [pitchDrag, setPitchDrag] = useState<{
    y: number
    p: number
    trackId?: string
    staffTopY: number
    staffLeft: number
    staffRight: number
  } | null>(null)
  const lastBar = useRef<number | null>(null)
  const lastSystem = useRef<number>(-1)
  const sparkleSeq = useRef(0)
  const panRef = useRef<{
    id: number
    x: number
    y: number
    scrollLeft: number
    scrollTop: number
  } | null>(null)

  useEffect(() => subscribeDragKind(setActiveDragKind), [])

  useEffect(() => {
    if (!playing) {
      setActivePhraseIdx(null)
      setLoopingPhraseIdx(null)
    }
  }, [playing])

  const effectiveAssembly: SheetAssembly = paginated ? FULL_ASSEMBLY : assembly
  const assemblyReady = isAssemblyReady(effectiveAssembly)
  const effectiveFocusTrackId =
    focusMode && score.extraMelodies.length > 0 ? activeMelodyId : undefined
  const hasAnyAssignedLineInst = Boolean(score.lineInstruments?.some((inst) => inst !== null))
  const hasVisibleBadges =
    score.extraMelodies.length > 0 ||
    score.rhythm.length > 0 ||
    !score.hideMelodyBadge ||
    hasAnyAssignedLineInst ||
    activeDragKind?.kind === 'melody'
  const showLaneColumn = !paginated && !hideStaff && effectiveAssembly.hasStaff && hasVisibleBadges

  const triggerSparkleAtClient = useCallback((clientX: number, clientY: number) => {
    if (reduced()) return
    const paperRect = paperRef.current?.getBoundingClientRect()
    if (!paperRect) return
    const id = ++sparkleSeq.current
    const x = Math.max(24, Math.min(paperRect.width - 24, clientX - paperRect.left))
    const y = Math.max(64, Math.min(paperRect.height - 24, clientY - paperRect.top))
    setSparkles((prev) => [...prev.slice(-3), { id, x, y }])
    window.setTimeout(() => {
      setSparkles((prev) => prev.filter((item) => item.id !== id))
    }, 620)
  }, [])

  const triggerSparkleCenter = useCallback(() => {
    const paperRect = paperRef.current?.getBoundingClientRect()
    if (!paperRect) return
    triggerSparkleAtClient(paperRect.left + paperRect.width * 0.42, paperRect.top + 185)
  }, [triggerSparkleAtClient])

  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      // A1 keep-mounted guard: when hidden via content-visibility:hidden (Art page), keep prior valid size!
      if (r.width < 10 || r.height < 10) return
      const compact = window.innerWidth <= 900
      const laneColW = compact ? LANE_COL_W_COMPACT : LANE_COL_W_DESKTOP
      const laneGap = showLaneColumn ? (compact ? LANE_GAP_COMPACT : LANE_GAP_DESKTOP) : 0
      const laneReserve = showLaneColumn ? laneColW + laneGap : 0
      if (paginated) {
        setSize({
          w: Math.max(320, r.width - 80 - laneReserve),
          h: Math.max(180, r.height - 64),
          vh: window.innerHeight,
          laneColW,
          laneGap,
        })
      } else {
        const horizPad = compact ? 14 : 30
        const innerPad = compact ? 24 : 68
        const sheetW = Math.min(Math.max(320, r.width - horizPad), 1640)
        setSize({
          w: Math.max(300, sheetW - innerPad - laneReserve),
          h: Math.max(180, r.height - 20),
          vh: window.innerHeight,
          laneColW,
          laneGap,
        })
      }
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [paginated, showLaneColumn])

  useEffect(() => {
    const f = document.fonts
    if (!f) return
    let live = true
    void Promise.all([
      f.load('600 20px "Be Vietnam Pro"'),
      f.load('700 15px "Be Vietnam Pro"'),
    ]).then(() => {
      if (!live) return
      clearTextCache()
      setFontsTick((t) => t + 1)
    })
    return () => {
      live = false
    }
  }, [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: fontsTick re-measures lyric widths
  const fit: Fit | null = useMemo(() => {
    if (size.w <= 0) return null
    if (paginated) {
      return fitScore(score, size.w, size.h, size.vh, big, hideStaff, effectiveFocusTrackId)
    }
    return fitScrollableScore(score, size.w, 'medium', {
      hideMelody: hideStaff,
      focusTrackId: effectiveFocusTrackId,
    })
  }, [score, size, fontsTick, paginated, big, hideStaff, effectiveFocusTrackId])

  const layout = fit?.layout
  const pages = layout?.pages.length ?? 1
  const shown = paginated ? Math.max(0, Math.min(page, pages - 1)) : 0

  // Bind export SVG ref to the currently active score SVG element
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-bind ref whenever layout or page changes
  useEffect(() => {
    if (!svgExportRef) return
    const svgEl =
      canvasRef.current?.querySelector<SVGSVGElement>('.sv-page[data-active] .score-svg') ??
      canvasRef.current?.querySelector<SVGSVGElement>('.score-svg') ??
      null
    svgExportRef.current = svgEl
  }, [svgExportRef, layout, shown, assembly.hasStaff])

  useEffect(() => {
    if (!layout || !onInfo) return
    onInfo({
      pages: layout.pages.length,
      perPage: layout.systemsPerPage,
      pageOfBar: layout.bars.map((b) => b?.page ?? 0),
    })
  }, [layout, onInfo])

  useEffect(() => {
    if (paginated && onPage && page !== shown) onPage(shown)
  }, [paginated, page, shown, onPage])

  // Follow selection to its page in paginated mode
  const followed = useRef(selection)
  useEffect(() => {
    if (followed.current === selection) return
    followed.current = selection
    if (!paginated || !layout || !selection || !onPage || getPlayback().playing) return
    const p = layout.bars[selection.bar]?.page
    if (p !== undefined && p !== shown) onPage(p)
  }, [paginated, selection, layout, shown, onPage])

  // ---- Zero-React-Render Playback Sync (DOM attributes + GPU translate3d only!) ----
  const barHiMapRef = useRef<Map<number, Element>>(new Map())
  const noteMapRef = useRef<Map<string, Element>>(new Map())
  const lyricMapRef = useRef<Map<string, Element[]>>(new Map())
  const hitMapRef = useRef<Map<string, { x: number; y: number; inst: PercId }>>(new Map())
  const badgeMapRef = useRef<Map<string, HTMLElement[]>>(new Map())

  const rebuildDomCaches = useCallback(() => {
    const canvas = canvasRef.current
    const barMap = new Map<number, Element>()
    const noteMap = new Map<string, Element>()
    const lyricMap = new Map<string, Element[]>()
    const hitMap = new Map<string, { x: number; y: number; inst: PercId }>()
    const badgeMap = new Map<string, HTMLElement[]>()

    if (canvas) {
      for (const el of canvas.querySelectorAll('.bar-hi[data-hi]')) {
        barMap.set(Number(el.getAttribute('data-hi')), el)
      }
      for (const el of canvas.querySelectorAll('.note[data-n]')) {
        const k = el.getAttribute('data-n')
        if (k) noteMap.set(k, el)
      }
      for (const el of canvas.querySelectorAll('.lyric[data-lyric]')) {
        const k = el.getAttribute('data-lyric')
        if (!k) continue
        const list = lyricMap.get(k)
        if (list) list.push(el)
        else lyricMap.set(k, [el])
      }
      for (const el of canvas.querySelectorAll('.hit[data-h]')) {
        const k = el.getAttribute('data-h')
        const x = Number(el.getAttribute('data-px'))
        const y = Number(el.getAttribute('data-py'))
        const inst = el.getAttribute('data-inst') as PercId | null
        if (k && inst && Number.isFinite(x) && Number.isFinite(y)) {
          hitMap.set(k, { x, y, inst })
        }
      }
    }
    if (stageRef.current) {
      for (const el of stageRef.current.querySelectorAll<HTMLElement>('[data-track-badge]')) {
        const id = el.dataset.trackBadge
        if (!id) continue
        const list = badgeMap.get(id)
        if (list) list.push(el)
        else badgeMap.set(id, [el])
      }
    }
    barHiMapRef.current = barMap
    noteMapRef.current = noteMap
    lyricMapRef.current = lyricMap
    hitMapRef.current = hitMap
    badgeMapRef.current = badgeMap
  }, [])

  const placeHi = useCallback(() => {
    for (const el of barHiMapRef.current.values()) {
      if (el.hasAttribute('data-on')) el.removeAttribute('data-on')
    }
    const bar = lastBar.current
    if (bar !== null) {
      barHiMapRef.current.get(bar)?.setAttribute('data-on', 'true')
    }
  }, [])

  // biome-ignore lint/correctness/useExhaustiveDependencies: rebuild DOM caches when staff visibility changes
  useLayoutEffect(() => {
    if (layout) {
      rebuildDomCaches()
      placeHi()
    }
  }, [layout, assembly.hasStaff, rebuildDomCaches, placeHi])

  useEffect(() => {
    let lastBeamH = -1
    let lastBeamX = Number.NaN
    let lastBeamY = Number.NaN
    let beamVisible = false
    let burstCursor = 0
    const soundingCounts = new Map<string, number>()

    const pool: HTMLDivElement[] = []
    if (fxRef.current) {
      for (let i = 0; i < 6; i++) {
        const d = document.createElement('div')
        d.className = 'pic-burst'
        fxRef.current.appendChild(d)
        pool.push(d)
      }
    }

    const setTrackSounding = (trackId: string, delta: 1 | -1) => {
      const prev = soundingCounts.get(trackId) ?? 0
      const next = Math.max(0, prev + delta)
      soundingCounts.set(trackId, next)
      if (prev > 0 === next > 0) return
      const badges = badgeMapRef.current.get(trackId)
      if (!badges) return
      const curSys = String(Math.max(0, lastSystem.current))
      for (const badge of badges) {
        if (next > 0 && badge.dataset.sysBadge === curSys) badge.dataset.sounding = 'true'
        else if (badge.hasAttribute('data-sounding')) badge.removeAttribute('data-sounding')
      }
    }

    let scrollRafId: number | null = null
    let pendingScrollSys: { y: number; height: number } | null = null

    const cancelPendingScroll = () => {
      pendingScrollSys = null
      if (scrollRafId !== null) {
        cancelAnimationFrame(scrollRafId)
        scrollRafId = null
      }
    }

    const scheduleSystemScroll = (sysLayout: { y: number; height: number }) => {
      pendingScrollSys = sysLayout
      if (scrollRafId !== null) return
      scrollRafId = requestAnimationFrame(() => {
        scrollRafId = null
        const target = pendingScrollSys
        pendingScrollSys = null
        const sc = scrollRef.current
        if (!target || !sc || !fit || sc.clientHeight === 0) return
        if (stageRef.current?.closest('[aria-hidden="true"], [inert]')) return
        const top = Math.max(0, target.y * fit.s)
        const bottom = SCROLL_TOP_PAD_PX + (target.y + target.height) * fit.s
        if (top < sc.scrollTop || bottom > sc.scrollTop + sc.clientHeight - 32) {
          sc.scrollTo({ top, behavior: reduced() ? 'auto' : 'smooth' })
        }
      })
    }

    const unsub = subscribePlayhead((ev) => {
      const beam = playheadRef.current
      if (ev.kind === 'bar') {
        lastBar.current = ev.bar
        placeHi()
        const barLayout = layout?.bars[ev.bar]
        if (paginated && onPage && barLayout && barLayout.page !== shown) {
          onPage(barLayout.page)
        } else if (!paginated && barLayout && barLayout.system !== lastSystem.current) {
          lastSystem.current = barLayout.system
          const sysLayout = layout?.systems[barLayout.system]
          if (sysLayout && fit) {
            scheduleSystemScroll(sysLayout)
          }
        }
        return
      }
      if (ev.kind === 'start' || ev.kind === 'stop') {
        cancelPendingScroll()
        lastBar.current = null
        lastSystem.current = -1
        lastBeamH = -1
        lastBeamX = Number.NaN
        lastBeamY = Number.NaN
        soundingCounts.clear()
        for (const el of noteMapRef.current.values()) {
          if (el.hasAttribute('data-on')) el.removeAttribute('data-on')
        }
        for (const list of lyricMapRef.current.values()) {
          for (const el of list) {
            if (el.hasAttribute('data-on')) el.removeAttribute('data-on')
          }
        }
        for (const list of badgeMapRef.current.values()) {
          for (const el of list) el.removeAttribute('data-sounding')
        }
        if (beam && beamVisible) {
          beam.style.opacity = '0'
          beamVisible = false
        }
        placeHi()
        return
      }
      const e = ev.e

      if (ev.kind === 'on' && beam && layout && fit) {
        const barLayout = layout.bars[e.bar]
        const sysLayout = barLayout ? layout.systems[barLayout.system] : undefined
        if (barLayout && sysLayout && (!paginated || barLayout.page === shown)) {
          const tickInBar = Math.max(0, Math.min(barLayout.ticks, e.tick - barLayout.startTick))
          const vx = barLayout.innerX + layout.metrics.headInset + barTickX(barLayout, tickInBar)
          const pxX = Math.round(vx * fit.s)
          const bandTop = layout.melodyHidden
            ? sysLayout.y + G * 0.5
            : Math.max(sysLayout.y + G * 1.5, sysLayout.staff.topY - G * 2.15)
          const pxY = Math.round(bandTop * fit.s)
          const pxH = Math.round(
            Math.max(40, sysLayout.y + sysLayout.height - layout.metrics.systemGap - bandTop) *
              fit.s,
          )
          if (pxH !== lastBeamH) {
            beam.style.height = `${pxH}px`
            lastBeamH = pxH
          }
          if (pxX !== lastBeamX || pxY !== lastBeamY) {
            beam.style.transform = `translate3d(${pxX - 13}px, ${pxY}px, 0)`
            lastBeamX = pxX
            lastBeamY = pxY
          }
          if (!beamVisible) {
            beam.style.opacity = '1'
            beamVisible = true
          }
        }
      }

      if (!e.rest) {
        setTrackSounding(e.track, ev.kind === 'on' ? 1 : -1)
      }

      if (e.midi !== null || e.track === 'melody' || e.track.startsWith('m')) {
        if (e.rest) return
        const key = e.track === 'melody' ? `${e.bar}:${e.index}` : `${e.track}:${e.bar}:${e.index}`
        const el = noteMapRef.current.get(key)
        if (ev.kind === 'on') el?.setAttribute('data-on', 'true')
        else el?.removeAttribute('data-on')
        if (e.track === 'melody') {
          const lyricEls = lyricMapRef.current.get(`${e.bar}:${e.index}`)
          if (lyricEls) {
            for (const le of lyricEls) {
              if (ev.kind === 'on') le.setAttribute('data-on', 'true')
              else le.removeAttribute('data-on')
            }
          }
        }
        return
      }

      if (ev.kind !== 'on' || e.rest || reduced() || !fit || pool.length === 0) return
      const hit = hitMapRef.current.get(`${e.track}:${e.bar}:${e.index}`)
      if (!hit) return
      const fx = pool[burstCursor % pool.length] as HTMLDivElement
      burstCursor += 1
      const cx = Math.round(hit.x * fit.s - 14)
      const cy = Math.round(hit.y * fit.s - 14)
      fx.animate(
        [
          { transform: `translate3d(${cx}px, ${cy}px, 0) scale(0.7)`, opacity: 0.9 },
          { transform: `translate3d(${cx}px, ${cy}px, 0) scale(1.65)`, opacity: 0 },
        ],
        { duration: 240, easing: 'ease-out' },
      )
    })

    return () => {
      cancelPendingScroll()
      unsub()
      for (const d of pool) d.remove()
    }
  }, [layout, shown, onPage, placeHi, fit, paginated])

  // ---- fx: pop on place, wiggle on refusal ----
  useEffect(() => {
    return onEditorFx((fx) => {
      if (reduced()) return
      requestAnimationFrame(() => {
        const svg = canvasRef.current
        if (!svg) return
        if (fx.kind === 'placed') {
          const sel = fx.row
            ? `[data-h="${fx.row}:${fx.bar}:${fx.index}"] .pop`
            : fx.trackId && fx.trackId !== 'melody'
              ? `[data-n="${fx.trackId}:${fx.bar}:${fx.index}"] .pop`
              : `[data-n="${fx.bar}:${fx.index}"] .pop`
          svg
            .querySelector(sel)
            ?.animate(
              [
                { transform: 'scale(0.4)', opacity: 0.2 },
                { transform: 'scale(1.15)', opacity: 1 },
                { transform: 'scale(1)' },
              ],
              { duration: 240, easing: 'ease-out' },
            )
        } else if (fx.bar !== null) {
          for (const el of svg.querySelectorAll(`[data-bar="${fx.bar}"]`)) {
            el.animate(
              [
                { transform: 'translateX(0)' },
                { transform: 'translateX(-5px)' },
                { transform: 'translateX(5px)' },
                { transform: 'translateX(-3px)' },
                { transform: 'translateX(0)' },
              ],
              { duration: 300 },
            )
          }
        }
      })
    })
  }, [])

  // ---- pointer: place, select, erase, drag pitch, rhythm taps, lyrics ----
  const toVirtual = useCallback(
    (clientX: number, clientY: number) => {
      const r = svgRef.current?.getBoundingClientRect()
      if (!r || !fit) return null
      return {
        x: (clientX - r.left) / fit.s,
        y: (clientY - r.top) / fit.s,
        inside: clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom,
      }
    },
    [fit],
  )

  const hitAt = useCallback(
    (clientX: number, clientY: number): ScoreHit | null => {
      const v = toVirtual(clientX, clientY)
      if (!v || !layout || !v.inside) return null
      return hitTestScore(layout, shown, v.x, v.y)
    },
    [toVirtual, layout, shown],
  )

  const ghostFor = useCallback(
    (h: ScoreHit | null, kind: DragKind = { kind: 'value' }): Ghost => {
      if (!h || !layout || eraseMode) return null
      const m = layout.metrics
      const s = getEditor().score
      if (h.kind === 'staff-position' && kind.kind === 'value') {
        const bar = layout.bars[h.bar] as ScoreBarLayout
        const sys = layout.systems[h.system] as ScoreSystemLayout
        const tid = h.trackId ?? 'melody'
        const em = h.trackId ? sys.extraMelodies.find((x) => x.id === h.trackId) : undefined
        const staff = em ? em.staff : sys.staff
        const bottomY = staff.bottomY
        const land = landingTick(s, h.bar, h.tick, tid)
        const x = bar.innerX + m.headInset + barTickX(bar, land.tick)
        const t = getEditor().tool
        const rest = t.rest
        const step = midiToStep(h.pitch) ?? 0
        const y = rest ? bottomY - 2 * G : bottomY - (step * G) / 2
        return {
          kind: 'note',
          x,
          y,
          p: h.pitch,
          rest,
          bar: h.bar,
          ledgers: rest ? [] : ledgerSteps(step).map((st) => bottomY - (st * G) / 2),
          staffTopY: staff.topY,
          staffLeft: staff.left,
          staffRight: staff.right,
        }
      }
      if (h.kind === 'rhythm') {
        const bar = layout.bars[h.bar] as ScoreBarLayout
        const sys = layout.systems[h.system] as ScoreSystemLayout
        const rl = sys.rhythmRows.find((r) => r.rowId === h.row)
        if (!rl) return null
        if (kind.kind === 'perc') {
          return {
            kind: 'slot',
            x: bar.x,
            y: rl.top + G * 0.2,
            w: sys.staff.right - sys.header.startX,
            bar: h.bar,
          }
        }
        const d = getEditor().tool
        const dd = d.dot ? (d.base * 3) / 2 : d.base
        const t = snapTick(capacityOf(s, h.bar), h.tick, dd)
        const x0 = bar.innerX + m.headInset + barTickX(bar, t) - G * 0.7
        const x1 = bar.innerX + m.headInset + barTickX(bar, Math.min(bar.ticks, t + dd)) - G * 0.7
        return {
          kind: 'slot',
          x: x0,
          y: rl.top + G * 0.2,
          w: Math.max(G * 1.2, x1 - x0),
          bar: h.bar,
        }
      }
      if (h.kind === 'lyric') {
        const sys = layout.systems[h.system] as ScoreSystemLayout
        const n = sys.notes.find((x) => x.bar === h.bar && x.index === h.index)
        const lane = sys.lyricLanes[h.verse]
        if (!n || !lane) return null
        return { kind: 'lane', x: n.x, y: lane.y }
      }
      return null
    },
    [layout, eraseMode],
  )

  const handleAppendSystem = useCallback(() => {
    const cur = getEditor().score
    const r = appendLine(cur, 4)
    if (apply(r)) {
      const lines = effectiveLineBars(r.ok ? r.score : cur)
      playSnapChime(72)
      showToast(`Đã thêm Câu ${lines.length} (+4 ô nhịp)!`, 1800)
    }
  }, [])

  const handleRemoveBadge = useCallback((item: LaneBadgeItem) => {
    const cur = getEditor().score
    if (item.kind === 'rhythm') {
      removeRow(item.id)
      playSnapChime(64)
      showToast('Đã bỏ dòng bộ gõ', 1500)
      return
    }
    if (item.id !== 'melody') {
      const r = removeMelodyTrack(cur, item.id)
      if (apply(r)) {
        setActiveMelody('melody')
        playSnapChime(64)
        showToast('Đã bỏ dòng nhạc cụ phụ', 1500)
      }
      return
    }
    if (cur.lineInstruments && cur.lineInstruments[item.sysIndex] !== undefined) {
      const r = setLineInstrument(cur, item.sysIndex, null)
      if (apply(r)) {
        playSnapChime(64)
        showToast(`Đã gỡ nhạc cụ khỏi Câu ${item.sysIndex + 1}`, 1500)
      }
      return
    }
    commit(setHideMelodyBadge(cur, true))
    playSnapChime(64)
    showToast('Đã ẩn nhãn nhạc cụ mặc định', 1500)
  }, [])

  const press = useRef<{
    id: number
    x: number
    y: number
    hit: ScoreHit
    dragging: boolean
  } | null>(null)

  const onScrollPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (paginated || pointerMode !== 'hand' || e.button !== 0) return
    const target = e.target as Element | null
    if (target?.closest('button, input, textarea, select')) return
    const sc = scrollRef.current
    if (!sc) return
    panRef.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      scrollLeft: sc.scrollLeft,
      scrollTop: sc.scrollTop,
    }
    setPanning(true)
    sc.setPointerCapture?.(e.pointerId)
    e.preventDefault()
  }

  const onScrollPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panRef.current
    if (!pan || pan.id !== e.pointerId) return
    const sc = scrollRef.current
    if (!sc) return
    sc.scrollLeft = pan.scrollLeft - (e.clientX - pan.x)
    sc.scrollTop = pan.scrollTop - (e.clientY - pan.y)
  }

  const onScrollPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const pan = panRef.current
    if (!pan || pan.id !== e.pointerId) return
    panRef.current = null
    setPanning(false)
    try {
      const sc = scrollRef.current
      if (sc?.hasPointerCapture?.(e.pointerId)) sc.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || playing || paginated || pointerMode === 'hand') return
    if (barMenu) setBarMenu(null)
    const h = hitAt(e.clientX, e.clientY)
    if (!h) {
      if (pointerMode === 'select') select(null)
      return
    }
    if (lyric && h.kind !== 'lyric') setLyric(null)

    if (pointerMode === 'select') {
      if (h.kind === 'note') {
        press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, hit: h, dragging: false }
        ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
        const sel = h.trackId
          ? { kind: 'note' as const, bar: h.bar, index: h.index, trackId: h.trackId }
          : { kind: 'note' as const, bar: h.bar, index: h.index }
        select(sel)
        hearSelected()
      } else if (h.kind === 'lyric') {
        select(null)
        setLyric({ verse: h.verse, bar: h.bar, index: h.index })
      } else {
        select(null)
      }
      return
    }

    if (eraseMode) {
      if (h.kind === 'note') {
        const tid = h.trackId ?? 'melody'
        apply(removeNoteOnTrack(getEditor().score, tid, h.bar, h.index), {
          bar: h.bar,
          select: null,
        })
      } else if (h.kind === 'rhythm') {
        const row = getEditor().score.rhythm.find((r) => r.id === h.row)
        const hits = row?.bars[h.bar] ?? []
        const starts = startTicks(hits)
        const idx = h.index
        const tick = idx !== undefined ? starts[idx] : h.tick
        if (tick !== undefined) {
          apply(clearRhythmHit(getEditor().score, h.row, h.bar, tick), { bar: h.bar, select: null })
        }
      }
      return
    }

    press.current = { id: e.pointerId, x: e.clientX, y: e.clientY, hit: h, dragging: false }
    ;(e.currentTarget as Element).setPointerCapture?.(e.pointerId)
    if (h.kind === 'note') {
      const sel = h.trackId
        ? { kind: 'note' as const, bar: h.bar, index: h.index, trackId: h.trackId }
        : { kind: 'note' as const, bar: h.bar, index: h.index }
      select(sel)
      hearSelected()
    }
  }

  const onPointerMove = (e: React.PointerEvent) => {
    if (paginated || pointerMode === 'hand') return
    const pr = press.current
    if (pr && pr.id === e.pointerId) {
      if (pr.hit.kind === 'note') {
        if (!pr.dragging && Math.abs(e.clientY - pr.y) > 6) pr.dragging = true
        if (pr.dragging && layout) {
          const v = toVirtual(e.clientX, e.clientY)
          if (!v) return
          const sys = layout.systems[pr.hit.system]
          if (!sys) return
          const tid = pr.hit.trackId
          const em = tid ? sys.extraMelodies.find((x) => x.id === tid) : undefined
          // M2 explicit opt-in: vertical pitch drag covers full C3..C6 (48..84), while staff tap stays 57..79
          const dragLayout = {
            ...layout,
            tapPitchRange: { min: MIN_WRITTEN_PITCH, max: MAX_WRITTEN_PITCH },
          }
          const t = locateInSystem(dragLayout, pr.hit.system, v.x, v.y, tid)
          const notes = em ? em.notes : sys.notes
          const n = notes.find(
            (x) =>
              x.bar === (pr.hit as { bar: number }).bar &&
              x.index === (pr.hit as { index: number }).index,
          )
          if (t && n && n.p !== null) {
            const staff = em ? em.staff : sys.staff
            const y = staff.bottomY - (t.step * G) / 2
            setPitchDrag((cur) =>
              cur && cur.p === t.midi
                ? cur
                : {
                    y,
                    p: t.midi,
                    trackId: tid,
                    staffTopY: staff.topY,
                    staffLeft: staff.left,
                    staffRight: staff.right,
                  },
            )
          }
        }
      }
      return
    }
    if (e.pointerType === 'touch' || playing || pointerMode !== 'write') {
      setGhost(null)
      return
    }
    const g = ghostFor(hitAt(e.clientX, e.clientY))
    setGhost((cur) => (sameGhost(cur, g) ? cur : g))
  }

  const onPointerUp = (e: React.PointerEvent) => {
    if (paginated || pointerMode === 'hand') return
    const pr = press.current
    press.current = null
    if (!pr || pr.id !== e.pointerId) return
    const h = pr.hit
    if (h.kind === 'note') {
      if (pitchDrag) {
        setPitch(pitchDrag.p)
        setPitchDrag(null)
      }
      return
    }
    if (pointerMode !== 'write') return
    if (Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > 12) return
    if (h.kind === 'staff-position') {
      if (!isAssemblyReady(getEditor().assembly)) assembleAll()
      placeAt(h.bar, h.tick, h.pitch, h.trackId ?? 'melody')
    } else if (h.kind === 'rhythm') {
      tapRhythm(h.row, h.bar, h.tick)
    } else if (h.kind === 'lyric') {
      select(null)
      setLyric({ verse: h.verse, bar: h.bar, index: h.index })
    } else {
      select(null)
    }
    if (e.pointerType !== 'touch') setGhost(ghostFor(hitAt(e.clientX, e.clientY)))
  }

  // Detect if client (x, y) is over an existing melody lane badge or magnetic socket
  const findMelodyBadgeAt = useCallback(
    (clientX: number, clientY: number): { trackId: string; sysIndex: number } | null => {
      const root = paperRef.current
      if (!root) return null
      for (const el of root.querySelectorAll<HTMLElement>(
        '[data-lane-badge-track][data-lane-kind="melody"]',
      )) {
        const r = el.getBoundingClientRect()
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
          const trackId = el.dataset.laneBadgeTrack
          if (!trackId) continue
          const rawSys =
            el.dataset.sysDropMelody ??
            el.dataset.sysBadge ??
            el.closest<HTMLElement>('[data-sys-index]')?.dataset.sysIndex ??
            '0'
          const sysIndex = Number(rawSys)
          return { trackId, sysIndex: Number.isFinite(sysIndex) ? sysIndex : 0 }
        }
      }
      return null
    },
    [],
  )

  // Detect if client (x, y) is directly over any melody staff lane anywhere across its width
  const findMelodyLaneAt = useCallback(
    (clientX: number, clientY: number): { trackId: string; sysIndex: number } | null => {
      const v = toVirtual(clientX, clientY)
      if (!v?.inside || !layout || layout.melodyHidden) return null
      const pageLayout = layout.pages[shown]
      if (!pageLayout) return null
      const primTid =
        layout.focusedTrackId && layout.focusedTrackId !== 'melody'
          ? layout.focusedTrackId
          : 'melody'
      const showLyrics = getEditor().score.showLyrics
      for (const sys of pageLayout.systems) {
        const lastB = sys.bars[sys.bars.length - 1]
        const left = showLaneColumn ? 0 : laneGeometry(sys.staff.left).laneLeft
        const right = (lastB ? lastB.x + lastB.width : sys.staff.right) + 12
        if (v.x < left || v.x > right) continue
        const bounds = computeTrackBounds(sys, layout.metrics, showLyrics, layout.melodyHidden)
        if (bounds.primary && v.y >= bounds.primary.top && v.y <= bounds.primary.bottom) {
          return { trackId: primTid, sysIndex: sys.index }
        }
        for (const em of bounds.extras) {
          if (v.y >= em.top && v.y <= em.bottom) {
            return { trackId: em.id, sysIndex: sys.index }
          }
        }
      }
      return null
    },
    [toVirtual, layout, shown, showLaneColumn],
  )

  // Find which system line (Câu) a dragged barline piece is targeting
  const findBarlineSystemAt = useCallback(
    (clientX: number, clientY: number): number => {
      const pageLayout = layout?.pages[shown]
      if (!pageLayout || pageLayout.systems.length === 0) return 0
      const v = toVirtual(clientX, clientY)
      if (!v) return pageLayout.systems.length - 1
      let bestSys = pageLayout.systems[pageLayout.systems.length - 1]?.index ?? 0
      let bestDist = Number.POSITIVE_INFINITY
      for (const sys of pageLayout.systems) {
        const cy = sys.staff.topY + 2 * G
        const d = Math.abs(v.y - cy)
        if (d < bestDist) {
          bestDist = d
          bestSys = sys.index
        }
      }
      return bestSys
    },
    [toVirtual, layout, shown],
  )

  // Detect if client (x, y) is directly over any existing percussion lane
  const findPercLaneAt = useCallback(
    (clientX: number, clientY: number): string | null => {
      const v = toVirtual(clientX, clientY)
      if (!v?.inside || !layout) return null
      const pageLayout = layout.pages[shown]
      if (!pageLayout) return null
      for (const sys of pageLayout.systems) {
        const lastB = sys.bars[sys.bars.length - 1]
        const left = layout.melodyHidden
          ? sys.header.startX - G * 0.4 - 10
          : showLaneColumn
            ? 0
            : laneGeometry(sys.staff.left).laneLeft
        const right = (lastB ? lastB.x + lastB.width : sys.staff.right) + 12
        if (v.x < left || v.x > right) continue
        for (const rl of sys.rhythmRows) {
          if (v.y >= rl.top && v.y <= rl.top + rl.height) {
            return rl.rowId
          }
        }
      }
      return null
    },
    [toVirtual, layout, shown, showLaneColumn],
  )

  // Locate an existing melody note within a 30px magnetic snap radius for draggable modifiers & accidentals
  const findNoteAt = useCallback(
    (
      clientX: number,
      clientY: number,
      pitchedOnly = false,
    ): {
      bar: number
      index: number
      trackId: string
      x: number
      y: number
      p: number | null
    } | null => {
      const h = hitAt(clientX, clientY)
      if (h?.kind === 'note' && layout) {
        const sys = layout.systems[h.system]
        if (sys) {
          const trackId = h.trackId ?? 'melody'
          const em =
            layout.focusedTrackId === trackId
              ? undefined
              : trackId === 'melody'
                ? undefined
                : sys.extraMelodies.find((x) => x.id === trackId)
          const notes = em ? em.notes : sys.notes
          const n = notes.find((x) => x.bar === h.bar && x.index === h.index)
          if (n && (!pitchedOnly || n.p !== null)) {
            return { bar: h.bar, index: h.index, trackId, x: n.x, y: n.y, p: n.p }
          }
        }
      }
      // Magnetic proximity snap within 30 CSS px around noteheads
      const v = toVirtual(clientX, clientY)
      const sScale = fit?.s ?? 1
      const pageLayout = layout?.pages[shown]
      if (!v || !layout || !pageLayout) return null
      const radiusV = 30 / Math.max(0.4, sScale)
      const primTid =
        layout.focusedTrackId && layout.focusedTrackId !== 'melody'
          ? layout.focusedTrackId
          : 'melody'
      let best: {
        bar: number
        index: number
        trackId: string
        x: number
        y: number
        p: number | null
        dist: number
      } | null = null
      for (const sys of pageLayout.systems) {
        for (const n of sys.notes) {
          if (pitchedOnly && n.p === null) continue
          const d = Math.hypot(v.x - n.x, v.y - n.y)
          if (d <= radiusV && (!best || d < best.dist)) {
            best = { bar: n.bar, index: n.index, trackId: primTid, x: n.x, y: n.y, p: n.p, dist: d }
          }
        }
        for (const em of sys.extraMelodies) {
          for (const n of em.notes) {
            if (pitchedOnly && n.p === null) continue
            const d = Math.hypot(v.x - n.x, v.y - n.y)
            if (d <= radiusV && (!best || d < best.dist)) {
              best = { bar: n.bar, index: n.index, trackId: em.id, x: n.x, y: n.y, p: n.p, dist: d }
            }
          }
        }
      }
      if (!best) return null
      return {
        bar: best.bar,
        index: best.index,
        trackId: best.trackId,
        x: best.x,
        y: best.y,
        p: best.p,
      }
    },
    [hitAt, toVirtual, fit, layout, shown],
  )

  // Silky drag-and-drop target for ALL DragKinds (jigsaw pieces, notes, modifiers, melody & perc instruments!)
  useEffect(() => {
    if (paginated) return
    const insidePaper = (x: number, y: number) => {
      const r = paperRef.current?.getBoundingClientRect()
      if (!r) return false
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    }
    const insideAppendDrop = (x: number, y: number) => {
      const r = appendDropRef.current?.getBoundingClientRect()
      if (!r) return false
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    }

    return registerDropTarget({
      hover: (x, y, kind) => {
        if (!insidePaper(x, y)) {
          setGhost(null)
          setDragZone(null)
          return false
        }
        const ed = getEditor()
        const hasStaff = ed.assembly.hasStaff

        if (kind.kind === 'piece') {
          setGhost(null)
          if (kind.piece === 'staff') {
            setDragZone(
              hasStaff
                ? { kind: 'append-zone', label: 'Thả để thêm Câu mới (+4 ô nhịp)' }
                : { kind: 'blank-sheet', label: 'Thả Khuông nhạc vào đây để bắt đầu Câu 1' },
            )
            return true
          }
          if (kind.piece === 'clef') {
            setDragZone(
              hasStaff
                ? { kind: 'clef-slot' }
                : { kind: 'blank-sheet', label: 'Thả để đặt Khóa Son trên Khuông nhạc' },
            )
            return true
          }
          if (kind.piece === 'timesig') {
            setDragZone(
              hasStaff
                ? { kind: 'timesig-slot', sig: kind.sig }
                : { kind: 'blank-sheet', label: `Thả để đặt nhịp ${kind.sig ?? '2/4'}` },
            )
            return true
          }
          if (kind.piece === 'barline') {
            setDragZone(
              hasStaff
                ? { kind: 'barline-edge', sysIndex: findBarlineSystemAt(x, y) }
                : { kind: 'blank-sheet', label: 'Thả để thêm Ô nhịp' },
            )
            return true
          }
          if (kind.piece === 'endbar') {
            setDragZone(
              hasStaff
                ? { kind: 'endbar-slot' }
                : { kind: 'blank-sheet', label: 'Thả để đặt Vạch kết ||' },
            )
            return true
          }
        }

        if (kind.kind === 'modifier' || kind.kind === 'accidental') {
          setGhost(null)
          if (!hasStaff) {
            setDragZone(null)
            return false
          }
          const isAcc = kind.kind === 'accidental'
          const found = findNoteAt(x, y, isAcc)
          if (!found) {
            setDragZone(null)
            return false
          }
          const mod = isAcc ? kind.accidental : kind.modifier
          const label =
            mod === 'dot'
              ? 'Chấm dôi •'
              : mod === 'tie'
                ? 'Dấu nối ⌒'
                : mod === 'sharp'
                  ? 'Thăng ♯'
                  : mod === 'flat'
                    ? 'Giáng ♭'
                    : 'Bình ♮'
          setDragZone({
            kind: 'modifier-note',
            modifier: mod,
            bar: found.bar,
            index: found.index,
            trackId: found.trackId,
            x: found.x,
            y: found.y,
            label,
          })
          return true
        }

        if (kind.kind === 'melody') {
          setGhost(null)
          const meta = melodyMeta(kind.instrument)
          if (!hasStaff) {
            setDragZone({ kind: 'blank-sheet', label: `Thả để bắt đầu với ${meta.shortName}` })
            return true
          }
          if (insideAppendDrop(x, y)) {
            setDragZone({ kind: 'append-zone', label: `Thả để thêm dòng ${meta.shortName}` })
            return true
          }
          const target = findMelodyBadgeAt(x, y) ?? findMelodyLaneAt(x, y)
          if (target) {
            const perLine = ed.score.extraMelodies.length === 0 && target.trackId === 'melody'
            setDragZone({
              kind: 'melody-lane',
              trackId: target.trackId,
              sysIndex: target.sysIndex,
              instrument: kind.instrument,
              label: perLine
                ? `Gắn ${meta.shortName} cho Câu ${target.sysIndex + 1}`
                : `Đổi dòng này thành ${meta.shortName}`,
            })
            return true
          }
          setDragZone({ kind: 'append-zone', label: `Thả để thêm dòng ${meta.shortName}` })
          return true
        }

        if (kind.kind === 'perc') {
          const percId = kind.id as PercId
          const meta = percMeta(percId)
          setGhost(null)
          if (!hasStaff) {
            setDragZone({ kind: 'blank-sheet', label: `Thả để thêm ${meta.shortName}` })
            return true
          }
          if (insideAppendDrop(x, y)) {
            setDragZone({ kind: 'append-zone', label: `Thả để thêm dòng ${meta.shortName}` })
            return true
          }
          const targetRow = findPercLaneAt(x, y)
          if (targetRow) {
            setDragZone({
              kind: 'perc-lane',
              rowId: targetRow,
              percId,
              label: `Đổi dòng này thành ${meta.shortName}`,
            })
            return true
          }
          setDragZone({ kind: 'append-zone', label: `Thả để thêm dòng ${meta.shortName}` })
          return true
        }

        // kind.kind === 'value'
        if (!hasStaff) {
          setGhost(null)
          setDragZone({ kind: 'blank-sheet', label: 'Thả nốt để tự dựng khung nhạc và đặt nốt!' })
          return true
        }
        setDragZone(null)
        const h = hitAt(x, y)
        const g = ghostFor(h, kind)
        setGhost((cur) => (sameGhost(cur, g) ? cur : g))
        return g !== null && g.kind !== 'lane'
      },

      drop: (x, y, kind) => {
        setGhost(null)
        setDragZone(null)
        if (!insidePaper(x, y)) return false
        const ed = getEditor()
        const wasReady = isAssemblyReady(ed.assembly)

        if (kind.kind === 'piece') {
          if (kind.piece === 'staff') {
            if (!ed.assembly.hasStaff) {
              setAssemblyPiece('hasStaff', true)
              playSnapChime(67)
              triggerSparkleAtClient(x, y)
              showToast('Đã đặt Khuông nhạc!', 1800)
            } else {
              handleAppendSystem()
              triggerSparkleAtClient(x, y)
            }
            return true
          }
          if (kind.piece === 'clef') {
            setAssemblyPiece('hasClef', true)
            triggerSparkleAtClient(x, y)
            if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
            else playSnapChime(69)
            showToast('Đã đặt Khóa Son!', 1800)
            return true
          }
          if (kind.piece === 'timesig') {
            const sig = kind.sig ?? ed.score.timeSig
            apply(setTimeSig(getEditor().score, sig))
            setAssemblyPiece('hasTimeSig', true)
            triggerSparkleAtClient(x, y)
            if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
            else playSnapChime(71)
            showToast(`Đã chọn nhịp ${sig}!`, 1800)
            return true
          }
          if (kind.piece === 'barline') {
            setAssemblyPiece('hasStaff', true)
            const targetSys = findBarlineSystemAt(x, y)
            const r = addBarToLine(getEditor().score, targetSys)
            if (apply(r)) {
              playSnapChime(65)
              triggerSparkleAtClient(x, y)
              showToast(`Đã thêm 1 Ô nhịp vào Câu ${targetSys + 1}!`, 1800)
            }
            return true
          }
          if (kind.piece === 'endbar') {
            setAssemblyPiece('hasEndBar', true)
            triggerSparkleAtClient(x, y)
            if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
            else playSnapChime(72)
            showToast('Đã đặt Vạch kết ||!', 1800)
            return true
          }
        }

        if (kind.kind === 'modifier') {
          const found = findNoteAt(x, y)
          if (!found) return false
          const bars = melodyTrackBars(ed.score, found.trackId)
          const old = bars?.[found.bar]?.[found.index]
          if (!old) return false
          const sel =
            found.trackId === 'melody'
              ? { kind: 'note' as const, bar: found.bar, index: found.index }
              : {
                  kind: 'note' as const,
                  bar: found.bar,
                  index: found.index,
                  trackId: found.trackId,
                }
          select(sel)
          if (kind.modifier === 'dot') {
            const nextD = toggleDottedDuration(old.d)
            if (nextD === null) {
              showToast('Nốt tròn và móc kép không dùng chấm dôi', 1800)
              return false
            }
            if (
              apply(
                setNoteDurationOnTrack(ed.score, found.trackId, found.bar, found.index, nextD),
                {
                  bar: found.bar,
                },
              )
            ) {
              playSnapChime(74)
              triggerSparkleAtClient(x, y)
              const addedDot = nextD > old.d
              showToast(addedDot ? 'Đã thêm chấm dôi •!' : 'Đã bỏ chấm dôi!', 1600)
              return true
            }
            return false
          }
          if (
            apply(toggleTieOnTrack(ed.score, found.trackId, found.bar, found.index), {
              bar: found.bar,
            })
          ) {
            playSnapChime(76)
            triggerSparkleAtClient(x, y)
            showToast(old.tie ? 'Đã bỏ dấu nối!' : 'Đã thêm dấu nối ⌒!', 1600)
            return true
          }
          return false
        }

        if (kind.kind === 'accidental') {
          const found = findNoteAt(x, y, true)
          if (!found) return false
          const sel =
            found.trackId === 'melody'
              ? { kind: 'note' as const, bar: found.bar, index: found.index }
              : {
                  kind: 'note' as const,
                  bar: found.bar,
                  index: found.index,
                  trackId: found.trackId,
                }
          select(sel)
          toggleNoteAccidental(kind.accidental)
          playSnapChime(75)
          triggerSparkleAtClient(x, y)
          const accLabel =
            kind.accidental === 'sharp'
              ? 'Dấu thăng ♯'
              : kind.accidental === 'flat'
                ? 'Dấu giáng ♭'
                : 'Dấu bình ♮'
          showToast(`Đã gắn ${accLabel}!`, 1500)
          return true
        }

        if (kind.kind === 'melody') {
          const meta = melodyMeta(kind.instrument)
          void audio.unlock()
          audio.noteWith(kind.instrument, 72, audio.now() + 0.01, 0.45)
          triggerSparkleAtClient(x, y)
          if (!ed.assembly.hasStaff) {
            const r = setLineInstrument(ed.score, 0, kind.instrument)
            if (r.ok) commit(r.score)
            else apply(setMelodyTrackInstrument(ed.score, 'melody', kind.instrument))
            setLiveTrack('melody', { instrument: kind.instrument })
            assembleAll()
            playFanfareChime()
            showToast(`Đã dựng khung với ${meta.shortName}!`, 1800)
            return true
          }
          const target = insideAppendDrop(x, y)
            ? null
            : (findMelodyBadgeAt(x, y) ?? findMelodyLaneAt(x, y))
          if (target) {
            if (ed.score.extraMelodies.length === 0 && target.trackId === 'melody') {
              const r = setLineInstrument(ed.score, target.sysIndex, kind.instrument)
              if (apply(r)) {
                playSnapChime(72)
                showToast(`Đã gắn ${meta.shortName} cho Câu ${target.sysIndex + 1}!`, 1800)
              }
              return true
            }
            if (apply(setMelodyTrackInstrument(ed.score, target.trackId, kind.instrument))) {
              setLiveTrack(target.trackId, { instrument: kind.instrument })
              playSnapChime(72)
              showToast(`Đã đổi dòng này thành ${meta.shortName}!`, 1800)
            }
            return true
          }
          const beforeIds = new Set(ed.score.extraMelodies.map((m) => m.id))
          const res = addMelodyTrack(ed.score, kind.instrument)
          if (apply(res) && res.ok) {
            showStaff()
            const added = res.score.extraMelodies.find((m) => !beforeIds.has(m.id))
            if (added) setActiveMelody(added.id)
            showToast(`Đã thêm dòng ${meta.shortName}!`, 1800)
          }
          return true
        }

        if (kind.kind === 'perc') {
          const percId = kind.id as PercId
          previewPerc(percId, true)
          triggerSparkleAtClient(x, y)
          if (!ed.assembly.hasStaff) {
            assembleAll()
            addRow(percId)
            showToast(`Đã thêm ${percMeta(percId).shortName}!`, 1800)
            return true
          }
          const targetRow = insideAppendDrop(x, y) ? null : findPercLaneAt(x, y)
          if (targetRow) {
            setInstrument(targetRow, percId)
            playSnapChime(69)
            showToast(`Đã đổi dòng này thành ${percMeta(percId).shortName}!`, 1800)
            return true
          }
          if (addRow(percId)) {
            showToast(`Đã thêm dòng ${percMeta(percId).shortName}!`, 1800)
          }
          return true
        }

        // kind.kind === 'value'
        if (!ed.assembly.hasStaff) {
          assembleAll()
          playFanfareChime()
          triggerSparkleAtClient(x, y)
          return placeAt(0, 0, 60, 'melody')
        }
        const h = hitAt(x, y)
        if (!h) return false
        if (!wasReady) assembleAll()
        if (h.kind === 'staff-position') {
          triggerSparkleAtClient(x, y)
          return placeAt(h.bar, h.tick, h.pitch, h.trackId ?? 'melody')
        }
        if (h.kind === 'rhythm') {
          triggerSparkleAtClient(x, y)
          return tapRhythm(h.row, h.bar, h.tick)
        }
        return false
      },

      leave: () => {
        setGhost(null)
        setDragZone(null)
      },
    })
  }, [
    hitAt,
    ghostFor,
    paginated,
    findMelodyBadgeAt,
    findMelodyLaneAt,
    findBarlineSystemAt,
    findPercLaneAt,
    findNoteAt,
    handleAppendSystem,
    triggerSparkleAtClient,
  ])

  const totalNotes = useMemo(() => {
    let n = 0
    for (const b of score.melody.bars) n += b.length
    for (const em of score.extraMelodies) for (const b of em.bars) n += b.length
    return n
  }, [score.melody.bars, score.extraMelodies])

  const totalHits = useMemo(() => {
    let n = 0
    for (const r of score.rhythm) for (const b of r.bars) n += b.length
    return n
  }, [score.rhythm])

  const isEmptyScore = totalNotes === 0 && totalHits === 0
  const normalBars = barCount(score) - (hasPickup(score) ? 1 : 0)
  const phrases = useMemo(() => phraseRanges(score), [score])
  const pgForAnchors = layout?.pages[shown]
  const scaleForAnchors = fit?.s ?? 1

  const cardPadX = size.laneColW <= LANE_COL_W_COMPACT ? CARD_PAD_X_COMPACT : CARD_PAD_X_DESKTOP

  // Map each line/phrase onto exact bar & system coordinates in the dedicated top header shelf!
  const phraseAnchors = useMemo(() => {
    if (!layout || !pgForAnchors) return []
    if (score.lineBars && score.lineBars.length > 0) {
      return pgForAnchors.systems.flatMap((sys, idx) => {
        const firstBar = sys.bars[0]
        const lastBar = sys.bars[sys.bars.length - 1]
        if (!firstBar || !lastBar) return []
        const { laneLeft } = laneGeometry(sys.staff.left)
        const leftPx = showLaneColumn
          ? -(size.laneColW - cardPadX)
          : Math.max(12, laneLeft * scaleForAnchors)
        const topPx = Math.round(sys.y * scaleForAnchors) + 7
        return [
          {
            idx,
            sysIndex: sys.index,
            from: firstBar.index,
            to: lastBar.index,
            barIndex: firstBar.index,
            leftPx,
            topPx,
          },
        ]
      })
    }
    return phrases.flatMap((pr, idx) => {
      const startBar = layout.bars[pr.from]
      if (!startBar) return []
      const sys = pgForAnchors.systems.find((sy) => sy.index === startBar.system)
      if (!sys) return []
      const isFirstInSys = sys.bars[0]?.index === startBar.index
      const { laneLeft } = laneGeometry(sys.staff.left)
      const leftPx = isFirstInSys
        ? showLaneColumn
          ? -(size.laneColW - cardPadX)
          : Math.max(12, laneLeft * scaleForAnchors)
        : (startBar.x + 8) * scaleForAnchors
      const topPx = Math.round(sys.y * scaleForAnchors) + 7
      return [
        {
          idx,
          sysIndex: sys.index,
          from: pr.from,
          to: pr.to,
          barIndex: startBar.index,
          leftPx,
          topPx,
        },
      ]
    })
  }, [
    layout,
    pgForAnchors,
    phrases,
    score.lineBars,
    scaleForAnchors,
    showLaneColumn,
    size.laneColW,
    cardPadX,
  ])

  if (!fit || !layout) {
    return <div ref={stageRef} className="sv-stage" data-paginated={paginated ? 'true' : 'false'} />
  }

  const s = fit.s
  const pg = layout.pages[shown]
  const m = layout.metrics
  const pxW = fit.pageW * s
  const pxH = fit.pageH * s
  const decorActive = !paginated && decorTool.mode !== 'off'
  const hoverBarIdx = ghost && (ghost.kind === 'note' || ghost.kind === 'slot') ? ghost.bar : null

  const primaryTrackId =
    layout.focusedTrackId && layout.focusedTrackId !== 'melody' ? layout.focusedTrackId : 'melody'
  const singleMelodyMode = score.extraMelodies.length === 0 && primaryTrackId === 'melody'
  const resolveSysPrimaryInst = (sysIndex: number): MelodyInstrument | null => {
    if (!singleMelodyMode) {
      return primaryTrackId === 'melody'
        ? score.melody.instrument
        : (score.extraMelodies.find((em) => em.id === primaryTrackId)?.instrument ??
            score.melody.instrument)
    }
    const perLine = score.lineInstruments?.[sysIndex]
    if (perLine !== undefined) return perLine
    return score.hideMelodyBadge ? null : score.melody.instrument
  }

  // Unified Integrated Track Row Header Cells sharing exact [topPx, heightPx] with Right Track Bands
  const laneBadges: LaneBadgeItem[] = []
  if (showLaneColumn && pg) {
    for (const sys of pg.systems) {
      const bounds = computeTrackBounds(sys, m, score.showLyrics, layout.melodyHidden)
      if (bounds.primary) {
        const topPx = Math.round(bounds.primary.top * s)
        const heightPx = Math.max(32, Math.round(bounds.primary.bottom * s) - topPx)
        const sysInst = resolveSysPrimaryInst(sys.index)
        if (sysInst !== null) {
          laneBadges.push({
            key: `${sys.index}:${primaryTrackId}`,
            sysIndex: sys.index,
            id: primaryTrackId,
            kind: 'melody',
            instrument: sysInst,
            topPx,
            heightPx,
            isPrimary: primaryTrackId === 'melody',
            removable: singleMelodyMode,
          })
        } else if (activeDragKind?.kind === 'melody') {
          laneBadges.push({
            key: `${sys.index}:${primaryTrackId}`,
            sysIndex: sys.index,
            id: primaryTrackId,
            kind: 'melody',
            instrument: score.melody.instrument,
            topPx,
            heightPx,
            isPrimary: true,
            unassigned: true,
          })
        }
      }
      for (const em of bounds.extras) {
        const topPx = Math.round(em.top * s)
        const heightPx = Math.max(32, Math.round(em.bottom * s) - topPx)
        laneBadges.push({
          key: `${sys.index}:${em.id}`,
          sysIndex: sys.index,
          id: em.id,
          kind: 'melody',
          instrument: em.instrument,
          topPx,
          heightPx,
          isPrimary: false,
          removable: true,
        })
      }
      for (const rl of bounds.rhythms) {
        const topPx = Math.round(rl.top * s)
        const heightPx = Math.max(32, Math.round(rl.bottom * s) - topPx)
        laneBadges.push({
          key: `${sys.index}:${rl.rowId}`,
          sysIndex: sys.index,
          id: rl.rowId,
          kind: 'rhythm',
          instrument: rl.instrument,
          topPx,
          heightPx,
          isPrimary: false,
          removable: true,
        })
      }
    }
  }

  // Smart NoteHandle anchor
  let handle: { left: number; top: number; below: boolean; valuesBelow: boolean } | null = null
  if (
    !paginated &&
    effectiveAssembly.hasStaff &&
    selection?.kind === 'note' &&
    !playing &&
    !lyric &&
    !decorActive
  ) {
    const selTid = selection.trackId ?? 'melody'
    const halfW = 148
    const scrollTop = scrollRef.current?.scrollTop ?? 0
    for (const sys of pg?.systems ?? []) {
      const em =
        layout.focusedTrackId && layout.focusedTrackId === selTid
          ? undefined
          : selTid === 'melody'
            ? undefined
            : sys.extraMelodies.find((x) => x.id === selTid)
      const notes = em ? em.notes : sys.notes
      const n = notes.find((x) => x.bar === selection.bar && x.index === selection.index)
      if (!n) continue
      const staff = em ? em.staff : sys.staff
      const aboveVirtualY = Math.min(staff.topY, n.y - m.headRy, n.stemEndY ?? n.y) - G * 0.75
      const topClearancePx = SCROLL_TOP_PAD_PX + aboveVirtualY * s - scrollTop
      const belowIt = topClearancePx < 56
      const clampedLeft = Math.max(halfW + 12, Math.min(pxW - halfW - 12, n.x * s))
      handle = belowIt
        ? {
            left: clampedLeft,
            top: (staff.solfegeY + G * 0.9) * s,
            below: true,
            valuesBelow: true,
          }
        : {
            left: clampedLeft,
            top: aboveVirtualY * s,
            below: false,
            valuesBelow: topClearancePx < 118,
          }
    }
  }

  let lyricPos: { left: number; top: number } | null = null
  if (!paginated && effectiveAssembly.hasStaff && lyric) {
    for (const sys of pg?.systems ?? []) {
      const n = sys.notes.find((x) => x.bar === lyric.bar && x.index === lyric.index)
      const lane = sys.lyricLanes[lyric.verse]
      if (n && lane) lyricPos = { left: n.x * s, top: lane.y * s }
    }
  }

  const allMelodies = [
    { id: 'melody', instrument: score.melody.instrument },
    ...score.extraMelodies.map((em) => ({ id: em.id, instrument: em.instrument })),
  ]

  const firstSys = pg?.systems[0]
  const lastSys = pg?.systems[pg.systems.length - 1]
  const lastBarOfSheet = lastSys?.bars[lastSys.bars.length - 1]
  const draggingAnyPiece = activeDragKind?.kind === 'piece'

  // Paginated presentation mode (Stage / TV)
  if (paginated) {
    return (
      <div
        ref={stageRef}
        className="sv-stage sv-stage-paginated"
        data-stage-dark={stageDark ? 'true' : 'false'}
      >
        <div
          className="sv-paper sv-paper-paginated"
          style={{ width: pxW + PAD * 2, height: pxH + PAD * 2 }}
        >
          <div
            ref={canvasRef}
            className="sv-canvas"
            style={{ width: pxW, height: pxH }}
            data-page={shown}
            role="img"
            aria-label={`Bản nhạc trình chiếu, trang ${shown + 1} / ${pages}`}
          >
            {layout.pages.map((p) => (
              <PageView
                key={p.index}
                page={p}
                pos={p.index === shown ? 'on' : p.index < shown ? 'before' : 'after'}
                live={p.index === shown || p.index === shown + 1}
                pxW={pxW}
                pxH={pxH}
                vw={fit.pageW}
                vh={fit.pageH}
                metrics={m}
                selection={null}
                dragging={false}
                hidden={layout.melodyHidden}
                activeMelodyId={activeMelodyId}
                focusedTrackId={layout.focusedTrackId}
                showNoteNames={score.showNoteNames}
                showHandSigns={Boolean(score.showHandSigns)}
                showPercIcons={score.showPercIcons !== false}
                isEmptyScore={false}
                assembly={FULL_ASSEMBLY}
                dragZone={null}
                activeDragKind={null}
                paginated={true}
              />
            ))}
            <div ref={fxRef} className="sv-fx" aria-hidden="true">
              <div ref={playheadRef} className="band-playhead" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  // V8 Scrollable Spiral Storybook Sheet
  return (
    <div ref={stageRef} className="sv-stage sv-stage-scroll">
      <div ref={paperRef} className="notebook-sheet sv-paper">
        <SpiralBinding />

        {/* Subtle corner florals strictly at bottom corners */}
        <img className="sv-flora sv-flora-bl" src={ART.corners.bl} alt="" aria-hidden="true" />
        <img className="sv-flora sv-flora-br" src={ART.corners.br} alt="" aria-hidden="true" />

        {/* Game-like snap sparkle bursts (CSS transform/opacity only) */}
        {sparkles.map((sp) => (
          <div
            key={sp.id}
            className="sv-snap-sparkle"
            style={{ left: sp.x, top: sp.y }}
            aria-hidden="true"
          >
            <span className="sv-sp-ring" />
            <span className="sv-sp-star sv-sp-1" />
            <span className="sv-sp-star sv-sp-2" />
            <span className="sv-sp-star sv-sp-3" />
            <span className="sv-sp-star sv-sp-4" />
          </div>
        ))}

        {/* Ultra-clean V8 Top Sheet Strip (Play, Dừng từng câu, Tốc độ·Điệu nền popover, + Trang trắng, + Câu mới) */}
        <PaperHeader onAppendPhrase={handleAppendSystem} />

        {/* Focus-mode instrument switcher strip (ONLY when Chỉ 1 dòng is active) */}
        {focusMode && score.extraMelodies.length > 0 && (
          <div className="sv-focus-strip" role="tablist" aria-label="Chọn nhạc cụ để viết">
            {allMelodies.map((tr) => {
              const meta = melodyMeta(tr.instrument)
              const active = activeMelodyId === tr.id
              return (
                <button
                  key={tr.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  className="sv-focus-pill"
                  onClick={() => setActiveMelody(tr.id)}
                >
                  <InstrumentArt id={tr.instrument} size={20} />
                  <span>{meta.shortName}</span>
                </button>
              )
            })}
            <button type="button" className="sv-focus-all" onClick={() => setFocusMode(false)}>
              Xem tất cả
            </button>
          </div>
        )}

        <div
          ref={scrollRef}
          className="notebook-scroll"
          data-pointer-mode={pointerMode}
          data-panning={panning ? 'true' : undefined}
          onPointerDown={onScrollPointerDown}
          onPointerMove={onScrollPointerMove}
          onPointerUp={onScrollPointerEnd}
          onPointerCancel={onScrollPointerEnd}
        >
          {/* Friendly blue guidance pill while sheet assembly is incomplete */}
          {!assemblyReady && !playing && (
            <div className="sv-guide-pill" role="status">
              <span className="sv-guide-dot" aria-hidden="true" />
              <span>Kéo mảnh ghép từ khay bên trái thả vào trang để dựng khung nhạc</span>
            </div>
          )}

          {/* BLANK-PAGE JIGSAW CANVAS (!assembly.hasStaff) */}
          {!effectiveAssembly.hasStaff ? (
            <div className="sv-blank-stage">
              <button
                type="button"
                className="sv-blank-drop"
                data-drag-over={dragZone?.kind === 'blank-sheet' ? 'true' : undefined}
                data-drag-beacon={
                  activeDragKind &&
                  (activeDragKind.kind === 'piece' ||
                    activeDragKind.kind === 'melody' ||
                    activeDragKind.kind === 'perc')
                    ? 'true'
                    : undefined
                }
                onClick={() => {
                  setAssemblyPiece('hasStaff', true)
                  playSnapChime(67)
                  triggerSparkleCenter()
                  showToast('Đã đặt Khuông nhạc!', 1800)
                }}
              >
                <BlankStaffIllustration />
                <span className="sv-blank-title">
                  {dragZone?.kind === 'blank-sheet'
                    ? dragZone.label
                    : 'Kéo "Khuông nhạc (5 dòng)" vào đây để bắt đầu Câu 1'}
                </span>
                <span className="sv-blank-sub">
                  Hoặc bấm &ldquo;Tạo khung nhanh&rdquo; ở khay bên trái để bắt đầu ngay
                </span>
              </button>
            </div>
          ) : (
            <>
              {assemblyReady && isEmptyScore && !playing && (
                <div className="sv-empty-banner" role="status">
                  <Icon name="not-nhac" size={16} />
                  <span>Chạm khuông hoặc kéo nốt từ tab Nốt để viết nhạc</span>
                </div>
              )}

              {layout.melodyHidden && !playing && (
                <button
                  type="button"
                  className="staff-add"
                  aria-label="Hiện khuông nhạc"
                  title="Hiện khuông nhạc"
                  onClick={showStaff}
                >
                  <svg width="34" height="28" viewBox="0 0 34 28" aria-hidden="true">
                    {[4, 9, 14, 19, 24].map((y) => (
                      <line key={y} x1="1" x2="22" y1={y} y2={y} />
                    ))}
                    <path d="M28 7v10M23 12h10" className="plus" />
                  </svg>
                </button>
              )}

              <div
                className="sv-sheet-row"
                style={{
                  width: pxW + (showLaneColumn ? size.laneColW + size.laneGap : 0),
                  minHeight: pxH,
                }}
              >
                {showLaneColumn && (
                  <div className="sv-lane-col" style={{ width: size.laneColW }}>
                    <LaneBadgesOverlay
                      items={laneBadges}
                      dropHoverKey={
                        dragZone?.kind === 'melody-lane'
                          ? `${dragZone.sysIndex}:${dragZone.trackId}`
                          : null
                      }
                      onRemoveBadge={handleRemoveBadge}
                    />
                  </div>
                )}

                <div
                  ref={canvasRef}
                  className="sv-canvas sheet-canvas"
                  style={{ width: pxW, height: pxH }}
                  data-page={0}
                  data-decor-active={decorActive ? 'true' : 'false'}
                  data-erase={eraseMode ? 'true' : 'false'}
                  data-pointer-mode={pointerMode}
                  role="img"
                  aria-label={`Bản nhạc ${score.title || 'Trang chưa đặt tên'}`}
                >
                  {/* Static HTML Phrase Cards & Unified Integrated Track Bands behind the notation SVG (0ms SVG repaint cost!) */}
                  {pg && (
                    <div className="sv-cards-bg" aria-hidden="true">
                      {pg.systems.map((sys) => {
                        const lastB = sys.bars[sys.bars.length - 1]
                        const staffRightEdge = lastB ? lastB.x + lastB.width : sys.staff.right
                        const bounds = computeTrackBounds(
                          sys,
                          m,
                          score.showLyrics,
                          layout.melodyHidden,
                        )
                        const fallbackGeom = laneGeometry(sys.staff.left)
                        const cardLeftPx = showLaneColumn
                          ? -size.laneColW
                          : Math.round(fallbackGeom.cardX * s)
                        const laneLeftPx = showLaneColumn
                          ? 0
                          : Math.round(
                              (layout.melodyHidden
                                ? sys.header.startX - G * 0.4
                                : fallbackGeom.laneLeft) * s,
                            )
                        const laneRightPx = Math.round((staffRightEdge + 12) * s)
                        const cardRightPx = laneRightPx + cardPadX
                        const cardW = Math.max(0, cardRightPx - cardLeftPx)
                        const cardTopPx = Math.round(sys.y * s)
                        const cardBottomPx = Math.round(
                          Math.max(
                            sys.y + sys.height - m.systemGap + 12,
                            bounds.lastRowBottom + 12,
                          ) * s,
                        )
                        const cardH = Math.max(0, cardBottomPx - cardTopPx)
                        const laneW = Math.max(0, laneRightPx - laneLeftPx)

                        const multiMelodies = sys.extraMelodies.length > 0
                        const isPrimaryActive = multiMelodies && activeMelodyId === primaryTrackId
                        const isPrimaryInactive = multiMelodies && activeMelodyId !== primaryTrackId
                        const resolvedPrimaryInst = resolveSysPrimaryInst(sys.index)
                        const hasPrimaryBadge =
                          showLaneColumn &&
                          (resolvedPrimaryInst !== null || activeDragKind?.kind === 'melody')
                        const primLaneLeftPx = hasPrimaryBadge
                          ? 0
                          : Math.round(fallbackGeom.laneLeft * s)
                        const primLaneW = Math.max(0, laneRightPx - primLaneLeftPx)

                        return (
                          <div
                            key={`card-${sys.index}`}
                            className="phrase-card"
                            data-sys-card={sys.index}
                            style={{
                              left: cardLeftPx,
                              top: cardTopPx,
                              width: cardW,
                              height: cardH,
                            }}
                          >
                            {bounds.primary &&
                              (() => {
                                const topPx = Math.round(bounds.primary.top * s)
                                const heightPx = Math.max(
                                  32,
                                  Math.round(bounds.primary.bottom * s) - topPx,
                                )
                                return (
                                  <div
                                    className="lane-band"
                                    data-lane-inst={resolvedPrimaryInst ?? 'reading'}
                                    data-band-track={primaryTrackId}
                                    data-band-sys={sys.index}
                                    data-connected={hasPrimaryBadge ? 'true' : undefined}
                                    data-active={isPrimaryActive ? 'true' : undefined}
                                    data-inactive={isPrimaryInactive ? 'true' : undefined}
                                    style={{
                                      left: primLaneLeftPx - cardLeftPx,
                                      top: topPx - cardTopPx,
                                      width: primLaneW,
                                      height: heightPx,
                                    }}
                                  />
                                )
                              })()}
                            {bounds.extras.map((em) => {
                              const isActive = activeMelodyId === em.id
                              const topPx = Math.round(em.top * s)
                              const heightPx = Math.max(32, Math.round(em.bottom * s) - topPx)
                              return (
                                <div
                                  key={`band-${em.id}`}
                                  className="lane-band"
                                  data-lane-inst={em.instrument}
                                  data-band-track={em.id}
                                  data-band-sys={sys.index}
                                  data-connected={showLaneColumn ? 'true' : undefined}
                                  data-active={isActive ? 'true' : undefined}
                                  data-inactive={!isActive ? 'true' : undefined}
                                  style={{
                                    left: laneLeftPx - cardLeftPx,
                                    top: topPx - cardTopPx,
                                    width: laneW,
                                    height: heightPx,
                                  }}
                                />
                              )
                            })}
                            {bounds.rhythms.map((rl) => {
                              const topPx = Math.round(rl.top * s)
                              const heightPx = Math.max(32, Math.round(rl.bottom * s) - topPx)
                              return (
                                <div
                                  key={`rband-${rl.rowId}`}
                                  className="lane-band rrow-band"
                                  data-lane-inst="perc"
                                  data-band-track={rl.rowId}
                                  data-band-sys={sys.index}
                                  data-connected={showLaneColumn ? 'true' : undefined}
                                  style={{
                                    left: laneLeftPx - cardLeftPx,
                                    top: topPx - cardTopPx,
                                    width: laneW,
                                    height: heightPx,
                                  }}
                                />
                              )
                            })}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Layer 2 & 3: Watercolor strokes & real .webp stickers strictly BEHIND the staff */}
                  <div className="sv-decor-host">
                    <DecorLayer />
                  </div>

                  {/* Layer 4: Staff & Notes SVG */}
                  <div className="sv-score-wrap">
                    {layout.pages.map((p) => (
                      <PageView
                        key={p.index}
                        page={p}
                        pos="on"
                        live={true}
                        pxW={pxW}
                        pxH={pxH}
                        vw={fit.pageW}
                        vh={fit.pageH}
                        metrics={m}
                        selection={selection}
                        dragging={pitchDrag !== null}
                        hidden={layout.melodyHidden}
                        activeMelodyId={activeMelodyId}
                        focusedTrackId={layout.focusedTrackId}
                        showNoteNames={score.showNoteNames}
                        showHandSigns={Boolean(score.showHandSigns)}
                        showPercIcons={score.showPercIcons !== false}
                        isEmptyScore={isEmptyScore && assemblyReady}
                        assembly={effectiveAssembly}
                        dragZone={dragZone}
                        activeDragKind={activeDragKind}
                        paginated={false}
                      />
                    ))}

                    <svg
                      ref={svgRef}
                      className="sv-overlay"
                      width={pxW}
                      height={pxH}
                      viewBox={`0 0 ${fit.pageW} ${fit.pageH}`}
                      aria-hidden="true"
                    >
                      {/* Soft hover tint highlighting the exact measure compartment */}
                      {hoverBarIdx !== null &&
                        (() => {
                          const hb = layout.bars[hoverBarIdx]
                          const hs = hb ? layout.systems[hb.system] : undefined
                          if (!hb || !hs || layout.melodyHidden) return null
                          return (
                            <rect
                              className="sv-hover-bar"
                              x={hb.x + 1.5}
                              y={hs.staff.topY - G * 0.45}
                              width={Math.max(0, hb.width - 3)}
                              height={4 * G + G * 0.9}
                              rx={6}
                              pointerEvents="none"
                            />
                          )
                        })()}

                      {pitchDrag && (
                        <PitchGhost
                          x={handleX(pg?.systems, selection, layout.focusedTrackId)}
                          y={pitchDrag.y}
                          p={pitchDrag.p}
                          staffTopY={pitchDrag.staffTopY}
                          staffLeft={pitchDrag.staffLeft}
                          staffRight={pitchDrag.staffRight}
                        />
                      )}
                      {ghost && <GhostView g={ghost} tool={tool} metrics={m} />}
                      {dragZone?.kind === 'modifier-note' && (
                        <g className="sv-mod-drop" pointerEvents="none">
                          <circle
                            className={`sv-mod-ring sv-mod-ring-${dragZone.modifier}`}
                            cx={dragZone.x}
                            cy={dragZone.y}
                            r={G * 1.25}
                          />
                          <g
                            transform={`translate(${dragZone.x} ${Math.max(18, dragZone.y - G * 1.9)})`}
                          >
                            <rect
                              className={`sv-mod-pill sv-mod-pill-${dragZone.modifier}`}
                              x={-68}
                              y={-12}
                              width={136}
                              height={24}
                              rx={12}
                            />
                            <text className="sv-mod-pill-txt" x={0} y={4.5} textAnchor="middle">
                              {dragZone.label}
                            </text>
                          </g>
                        </g>
                      )}
                      <rect
                        className="sv-hit"
                        x={0}
                        y={0}
                        width={fit.pageW}
                        height={fit.pageH}
                        onPointerDown={onPointerDown}
                        onPointerMove={onPointerMove}
                        onPointerUp={onPointerUp}
                        onPointerCancel={() => {
                          press.current = null
                          setPitchDrag(null)
                        }}
                        onPointerLeave={() => setGhost(null)}
                      />
                    </svg>
                  </div>

                  {/* Interactive clickable Mid-Assembly Slots + 5 Magnetic Drop Beacons */}
                  {!playing && !decorActive && !layout.melodyHidden && firstSys && (
                    <div className="sv-slot-layer">
                      {(!effectiveAssembly.hasClef || draggingAnyPiece) && (
                        <button
                          type="button"
                          className="sv-slot-btn sv-slot-clef"
                          data-drop-slot="clef"
                          data-hot={dragZone?.kind === 'clef-slot' ? 'true' : undefined}
                          data-beacon={
                            activeDragKind?.kind === 'piece' && activeDragKind.piece === 'clef'
                              ? 'true'
                              : undefined
                          }
                          data-guide={
                            draggingAnyPiece &&
                            !(activeDragKind?.kind === 'piece' && activeDragKind.piece === 'clef')
                              ? 'true'
                              : undefined
                          }
                          style={{
                            left: (firstSys.header.clefX - 4) * s,
                            top: (firstSys.staff.topY - G * 0.65) * s,
                            width: (m.clefW - 12) * s,
                            height: (4 * G + G * 1.3) * s,
                          }}
                          title="Kéo hoặc bấm để đặt Khóa Son"
                          onClick={(e) => {
                            const wasReady = isAssemblyReady(getEditor().assembly)
                            setAssemblyPiece('hasClef', true)
                            triggerSparkleAtClient(e.clientX, e.clientY)
                            if (!wasReady && isAssemblyReady(getEditor().assembly))
                              playFanfareChime()
                            else playSnapChime(69)
                            showToast('Đã đặt Khóa Son!', 1600)
                          }}
                        >
                          <span className="sv-slot-pill sv-slot-pill-coral">
                            {activeDragKind?.kind === 'piece' && activeDragKind.piece === 'clef'
                              ? 'Thả Khóa Son'
                              : 'Khóa Son'}
                          </span>
                        </button>
                      )}

                      {(!effectiveAssembly.hasTimeSig || draggingAnyPiece) && (
                        <button
                          type="button"
                          className="sv-slot-btn sv-slot-timesig"
                          data-drop-slot="timesig"
                          data-hot={dragZone?.kind === 'timesig-slot' ? 'true' : undefined}
                          data-beacon={
                            activeDragKind?.kind === 'piece' && activeDragKind.piece === 'timesig'
                              ? 'true'
                              : undefined
                          }
                          data-guide={
                            draggingAnyPiece &&
                            !(
                              activeDragKind?.kind === 'piece' && activeDragKind.piece === 'timesig'
                            )
                              ? 'true'
                              : undefined
                          }
                          style={{
                            left:
                              ((firstSys.header.sigX ?? firstSys.header.clefX + m.clefW) -
                                m.sigW * 0.36) *
                              s,
                            top: (firstSys.staff.topY - G * 0.3) * s,
                            width: m.sigW * 0.92 * s,
                            height: (4 * G + G * 0.6) * s,
                          }}
                          title="Kéo hoặc bấm để đặt Nhịp điệu"
                          onClick={(e) => {
                            const wasReady = isAssemblyReady(getEditor().assembly)
                            setAssemblyPiece('hasTimeSig', true)
                            triggerSparkleAtClient(e.clientX, e.clientY)
                            if (!wasReady && isAssemblyReady(getEditor().assembly))
                              playFanfareChime()
                            else playSnapChime(71)
                            showToast(`Đã chọn nhịp ${score.timeSig}!`, 1600)
                          }}
                        >
                          <span className="sv-slot-pill sv-slot-pill-blue">
                            {activeDragKind?.kind === 'piece' && activeDragKind.piece === 'timesig'
                              ? `Thả nhịp ${activeDragKind.sig ?? score.timeSig}`
                              : dragZone?.kind === 'timesig-slot'
                                ? `Thả nhịp ${dragZone.sig ?? score.timeSig}`
                                : 'Nhịp'}
                          </span>
                        </button>
                      )}

                      {draggingAnyPiece &&
                        pg?.systems.map((sys) => {
                          const sysLastBar = sys.bars[sys.bars.length - 1]
                          if (!sysLastBar) return null
                          const isBarlineDrag =
                            activeDragKind?.kind === 'piece' && activeDragKind.piece === 'barline'
                          const isHot =
                            dragZone?.kind === 'barline-edge' && dragZone.sysIndex === sys.index
                          return (
                            <div
                              key={`slot-bar-${sys.index}`}
                              className="sv-slot-btn sv-slot-barline"
                              data-drop-slot="barline"
                              data-barline-sys={sys.index}
                              data-hot={isHot ? 'true' : undefined}
                              data-beacon={isBarlineDrag ? 'true' : undefined}
                              data-guide={!isBarlineDrag ? 'true' : undefined}
                              style={{
                                left: (sysLastBar.x + sysLastBar.width - G * 0.5) * s,
                                top: (sys.staff.topY - G * 0.35) * s,
                                width: G * 1.15 * s,
                                height: (4 * G + G * 0.7) * s,
                              }}
                            >
                              <span className="sv-slot-pill sv-slot-pill-blue">+ Ô nhịp</span>
                            </div>
                          )
                        })}

                      {(!effectiveAssembly.hasEndBar || draggingAnyPiece) &&
                        lastSys &&
                        lastBarOfSheet && (
                          <button
                            type="button"
                            className="sv-slot-btn sv-slot-endbar"
                            data-drop-slot="endbar"
                            data-hot={dragZone?.kind === 'endbar-slot' ? 'true' : undefined}
                            data-beacon={
                              activeDragKind?.kind === 'piece' && activeDragKind.piece === 'endbar'
                                ? 'true'
                                : undefined
                            }
                            data-guide={
                              draggingAnyPiece &&
                              !(
                                activeDragKind?.kind === 'piece' &&
                                activeDragKind.piece === 'endbar'
                              )
                                ? 'true'
                                : undefined
                            }
                            style={{
                              left: (lastBarOfSheet.x + lastBarOfSheet.width - G * 0.85) * s,
                              top: (lastSys.staff.topY - G * 0.35) * s,
                              width: G * 1.25 * s,
                              height: (4 * G + G * 0.7) * s,
                            }}
                            title="Kéo hoặc bấm để đặt Vạch kết thúc"
                            onClick={(e) => {
                              setAssemblyPiece('hasEndBar', true)
                              triggerSparkleAtClient(e.clientX, e.clientY)
                              playSnapChime(72)
                              showToast('Đã đặt Vạch kết thúc!', 1600)
                            }}
                          >
                            <span className="sv-slot-end-tag">
                              {activeDragKind?.kind === 'piece' && activeDragKind.piece === 'endbar'
                                ? 'Thả Vạch kết thúc'
                                : 'Kết thúc'}
                            </span>
                          </button>
                        )}
                    </div>
                  )}

                  {/* Playback FX & vertical golden playhead beam */}
                  <div ref={fxRef} className="sv-fx" aria-hidden="true">
                    <div ref={playheadRef} className="band-playhead" />
                  </div>

                  {/* Phrase badges (derived from phraseRanges — A4) + Bar labels (Ô 1, Ô 2...) + Spatial +/− bar edge buttons */}
                  {!decorActive && !layout.melodyHidden && (
                    <div
                      className="sv-bar-triggers"
                      data-playing={playing ? 'true' : undefined}
                      aria-hidden={(playing && activePhraseIdx === null) || undefined}
                    >
                      {phraseAnchors.map((pa) => {
                        const isPlayingThis = playing && activePhraseIdx === pa.idx
                        const isLoopingThis = playing && loopingPhraseIdx === pa.idx
                        return (
                          <div
                            key={`phrase-${pa.idx}`}
                            className="sv-phrase-group"
                            data-sys-index={pa.sysIndex}
                            data-active-phrase={isPlayingThis ? 'true' : undefined}
                            style={{ left: pa.leftPx, top: pa.topPx }}
                          >
                            <button
                              type="button"
                              className="sv-phrase-btn"
                              data-phrase-index={pa.idx}
                              data-phrase-alt={pa.idx % 2 === 1 ? 'true' : undefined}
                              data-playing={isPlayingThis ? 'true' : undefined}
                              aria-label={
                                isPlayingThis ? `Dừng Câu ${pa.idx + 1}` : `Nghe Câu ${pa.idx + 1}`
                              }
                              title={
                                isPlayingThis
                                  ? `Bấm để dừng Câu ${pa.idx + 1}`
                                  : `Bấm để nghe riêng Câu ${pa.idx + 1}`
                              }
                              onClick={(e) => {
                                e.stopPropagation()
                                if (isPlayingThis) {
                                  stop()
                                  setActivePhraseIdx(null)
                                  setLoopingPhraseIdx(null)
                                  return
                                }
                                setActivePhraseIdx(pa.idx)
                                setLoopingPhraseIdx(null)
                                playPhrase(pa.from, pa.to)
                              }}
                            >
                              <Icon name={isPlayingThis ? 'dung' : 'phat'} size={11} />
                              <span>Câu {pa.idx + 1}</span>
                            </button>
                            <button
                              type="button"
                              className="sv-phrase-loop-btn"
                              aria-label={`Lặp Câu ${pa.idx + 1}`}
                              aria-pressed={isLoopingThis}
                              title={`Lặp lại riêng Câu ${pa.idx + 1}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                if (isLoopingThis) {
                                  stop()
                                  setRange(null)
                                  setLoop(false)
                                  setActivePhraseIdx(null)
                                  setLoopingPhraseIdx(null)
                                  return
                                }
                                setActivePhraseIdx(pa.idx)
                                setLoopingPhraseIdx(pa.idx)
                                setRange({ from: pa.from, to: pa.to })
                                setLoop(true)
                                play()
                              }}
                            >
                              <Icon name="lap-lai" size={11} />
                            </button>
                          </div>
                        )
                      })}

                      {/* Per-line right-edge + / − / Xóa dòng controls beside EVERY staff line */}
                      {pg?.systems.map((sys) => {
                        const sysLastBar = sys.bars[sys.bars.length - 1]
                        if (!sysLastBar) return null
                        const normalInSys = sys.bars.filter((b) => !b.isPickup).length
                        const canAddInSys =
                          normalBars < MAX_SCORE_BARS && normalInSys < MAX_LINE_BARS
                        const multiLines = pg.systems.length > 1
                        return (
                          <div
                            key={`edge-${sys.index}`}
                            className="sv-edge-bar-cluster"
                            data-sys-edge={sys.index}
                            style={{
                              left:
                                Math.round((sysLastBar.x + sysLastBar.width + 12) * s) +
                                cardPadX +
                                10,
                              top: (sys.staff.topY + 2 * G) * s,
                            }}
                          >
                            <button
                              type="button"
                              className="sv-edge-bar-btn sv-edge-add"
                              data-sys-add-bar={sys.index}
                              disabled={!canAddInSys}
                              aria-label="Thêm 1 ô nhịp"
                              title={`Thêm 1 ô nhịp vào Câu ${sys.index + 1} (đang có ${normalInSys} ô)`}
                              onClick={(e) => {
                                e.stopPropagation()
                                const r = addBarToLine(getEditor().score, sys.index)
                                if (apply(r)) {
                                  playSnapChime(69)
                                  triggerSparkleAtClient(e.clientX, e.clientY)
                                  showToast(
                                    `Câu ${sys.index + 1}: ${normalInSys + 1} ô nhịp!`,
                                    1400,
                                  )
                                }
                              }}
                            >
                              <svg
                                width="15"
                                height="15"
                                viewBox="0 0 16 16"
                                fill="none"
                                aria-hidden="true"
                              >
                                <path
                                  d="M8 3.2v9.6M3.2 8h9.6"
                                  stroke="currentColor"
                                  strokeWidth="2.4"
                                  strokeLinecap="round"
                                />
                              </svg>
                            </button>

                            {barCount(score) > 1 && (
                              <button
                                type="button"
                                className="sv-edge-bar-btn sv-edge-remove"
                                data-sys-remove-bar={sys.index}
                                aria-label="Bớt 1 ô nhịp"
                                title={
                                  normalInSys > 1
                                    ? `Bớt 1 ô nhịp ở Câu ${sys.index + 1}`
                                    : `Xóa ô cuối của Câu ${sys.index + 1}`
                                }
                                onClick={(e) => {
                                  e.stopPropagation()
                                  const cur = getEditor().score
                                  if (barCount(cur) <= 1) return
                                  const r = removeBarFromLine(cur, sys.index)
                                  if (apply(r)) {
                                    playSnapChime(64)
                                    showToast(`Đã bớt 1 ô ở Câu ${sys.index + 1}`, 1400)
                                  }
                                }}
                              >
                                <svg
                                  width="12"
                                  height="12"
                                  viewBox="0 0 16 16"
                                  fill="none"
                                  aria-hidden="true"
                                >
                                  <path
                                    d="M3.5 8h9"
                                    stroke="currentColor"
                                    strokeWidth="2.4"
                                    strokeLinecap="round"
                                  />
                                </svg>
                              </button>
                            )}

                            {multiLines && (
                              <button
                                type="button"
                                className="sv-edge-bar-btn sv-edge-del-line"
                                data-sys-delete-line={sys.index}
                                aria-label={`Xóa Câu ${sys.index + 1}`}
                                title={`Xóa toàn bộ Câu ${sys.index + 1}`}
                                onClick={(e) => {
                                  e.stopPropagation()
                                  const r = removeLine(getEditor().score, sys.index)
                                  if (apply(r, { select: null })) {
                                    playSnapChime(62)
                                    showToast(`Đã xóa Câu ${sys.index + 1}`, 1500)
                                  }
                                }}
                              >
                                <Icon name="xoa" size={12} />
                              </button>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Contextual per-bar actions popover (Nghe ô / Nhân đôi / Xoá ô) */}
                  {barMenu && !playing && (
                    <div
                      className="sv-bar-actions"
                      style={{ left: barMenu.left, top: barMenu.top }}
                      role="toolbar"
                      aria-label={`Ô nhịp ${barMenu.bar + 1}`}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="sv-bar-act"
                        onClick={() => {
                          const b = barMenu.bar
                          setBarMenu(null)
                          setRange({ from: b, to: b })
                          play()
                        }}
                      >
                        <Icon name="phat" size={14} />
                        <span>Nghe ô</span>
                      </button>
                      <button
                        type="button"
                        className="sv-bar-act"
                        onClick={() => {
                          apply(duplicateBar(getEditor().score, barMenu.bar), { bar: barMenu.bar })
                          setBarMenu(null)
                        }}
                      >
                        <Icon name="sao-chep" size={14} />
                        <span>Nhân đôi</span>
                      </button>
                      <button
                        type="button"
                        className="sv-bar-act sv-bar-act-danger"
                        onClick={() => {
                          apply(clearBar(getEditor().score, barMenu.bar), {
                            bar: barMenu.bar,
                            select: null,
                          })
                          setBarMenu(null)
                        }}
                      >
                        <Icon name="xoa" size={14} />
                        <span>Xoá ô</span>
                      </button>
                    </div>
                  )}

                  {/* Layer 5: Smart Contextual Note Handle & Inline Lyric Input */}
                  {handle && (
                    <NoteHandle
                      left={handle.left}
                      top={handle.top}
                      below={handle.below}
                      valuesBelow={handle.valuesBelow}
                    />
                  )}
                  {lyric && lyricPos && (
                    <LyricInput
                      slot={lyric}
                      left={lyricPos.left}
                      top={lyricPos.top}
                      fontPx={Math.max(14, (m.lyricFontPx * s) | 0)}
                      onMove={setLyric}
                    />
                  )}
                </div>
              </div>

              {/* Magnetic drop zone shown ONLY while dragging a staff or instrument piece */}
              {normalBars < MAX_SCORE_BARS &&
                !playing &&
                Boolean(
                  activeDragKind &&
                    ((activeDragKind.kind === 'piece' && activeDragKind.piece === 'staff') ||
                      activeDragKind.kind === 'melody' ||
                      activeDragKind.kind === 'perc'),
                ) && (
                  <div className="sv-footer-add">
                    <button
                      ref={appendDropRef}
                      type="button"
                      className="sv-append-drop"
                      data-drag-over={dragZone?.kind === 'append-zone' ? 'true' : undefined}
                      data-drag-beacon="true"
                      onClick={handleAppendSystem}
                    >
                      <BlankStaffIllustration />
                      <span className="sv-append-title">
                        {dragZone?.kind === 'append-zone'
                          ? dragZone.label
                          : '+ Thả vào đây để thêm Câu / dòng nhạc mới'}
                      </span>
                    </button>
                  </div>
                )}
            </>
          )}

          {/* Full-height warm textbook footer illustration so 1-line drafts never look cut short */}
          <TextbookFooterIllustration />
        </div>
      </div>
    </div>
  )
}

const PageView = memo(function PageView({
  page,
  pos,
  live,
  pxW,
  pxH,
  vw,
  vh,
  metrics,
  selection,
  dragging,
  hidden,
  activeMelodyId,
  focusedTrackId,
  showNoteNames,
  showHandSigns,
  showPercIcons,
  isEmptyScore,
  assembly,
  dragZone,
  activeDragKind,
  paginated = false,
}: {
  page: ScorePageLayout
  pos: 'on' | 'before' | 'after'
  live: boolean
  pxW: number
  pxH: number
  vw: number
  vh: number
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  hidden: boolean
  activeMelodyId: string
  focusedTrackId: string | null
  showNoteNames: boolean
  showHandSigns: boolean
  showPercIcons: boolean
  isEmptyScore: boolean
  assembly: SheetAssembly
  dragZone: DragDropZone
  activeDragKind: DragKind | null
  paginated?: boolean
}) {
  return (
    <div
      className="sv-page"
      data-page={page.index}
      data-pos={pos}
      data-active={pos === 'on' ? 'true' : undefined}
      data-live={live ? 'true' : undefined}
    >
      <svg
        className="score-svg"
        width={pxW}
        height={pxH}
        viewBox={`0 0 ${vw} ${vh}`}
        aria-hidden="true"
      >
        {page.systems.map((sys) => (
          <System
            key={sys.index}
            sys={sys}
            metrics={metrics}
            selection={selection}
            dragging={dragging}
            hidden={hidden}
            activeMelodyId={activeMelodyId}
            focusedTrackId={focusedTrackId}
            showNoteNames={showNoteNames}
            showHandSigns={showHandSigns}
            showPercIcons={showPercIcons}
            isEmptyScore={isEmptyScore}
            assembly={assembly}
            dragZone={dragZone}
            activeDragKind={activeDragKind}
            paginated={paginated}
          />
        ))}
      </svg>
    </div>
  )
})

function handleX(
  systems: ScoreSystemLayout[] | undefined,
  sel: ReturnType<typeof getEditor>['selection'],
  focusedTrackId: string | null,
): number {
  if (sel?.kind !== 'note') return 0
  const tid = sel.trackId ?? 'melody'
  for (const sys of systems ?? []) {
    const notes =
      focusedTrackId === tid
        ? sys.notes
        : tid === 'melody'
          ? sys.notes
          : (sys.extraMelodies.find((x) => x.id === tid)?.notes ?? [])
    const n = notes.find((x) => x.bar === sel.bar && x.index === sel.index)
    if (n) return n.x
  }
  return 0
}

function sameGhost(a: Ghost, b: Ghost): boolean {
  if (a === b) return true
  if (!a || !b || a.kind !== b.kind) return false
  if (a.kind === 'note' && b.kind === 'note') return a.x === b.x && a.p === b.p && a.rest === b.rest
  return a.x === b.x && a.y === b.y
}

function PitchGhost({
  x,
  y,
  p,
  staffTopY,
  staffLeft,
  staffRight,
}: {
  x: number
  y: number
  p: number
  staffTopY: number
  staffLeft: number
  staffRight: number
}) {
  return (
    <g className="ghost" pointerEvents="none">
      <ellipse
        cx={x}
        cy={y}
        rx={G * 0.65}
        ry={G * 0.48}
        transform={`rotate(-24 ${x} ${y})`}
        style={{ fill: v8PitchColor(p) }}
        className="ghost-head"
      />
      <NameTag
        x={x}
        y={y}
        p={p}
        staffTopY={staffTopY}
        staffLeft={staffLeft}
        staffRight={staffRight}
      />
    </g>
  )
}

/** Floating hover/drag pitch + shape bubble (`Son · Đen`, `La · Móc đơn`, `Lặng đen`) above the ghost. */
function NameTag({
  x,
  y,
  p,
  staffTopY,
  staffLeft,
  staffRight,
  text,
  fillOverride,
}: {
  x: number
  y: number
  p: number
  staffTopY: number
  staffLeft: number
  staffRight: number
  text?: string
  fillOverride?: string
}) {
  const label = text ?? `${noteName(p)} ♪`
  const w = Math.max(G * 2.4, G * 0.44 * label.length + G * 1.1)
  const h = G * 1.3
  const flipBelow = y <= staffTopY + G * 0.5
  const cy = flipBelow ? y + G * 1.75 : y - G * 1.75
  const minCx = staffLeft + w / 2 + 4
  const maxCx = Math.max(minCx, staffRight - w / 2 - 4)
  const cx = Math.max(minCx, Math.min(maxCx, x))
  const fill = fillOverride ?? v8PitchColor(p)
  const isLight = !fillOverride && ((p % 12) + 12) % 12 === 4

  return (
    <g className="name-tag" transform={`translate(${cx} ${cy})`}>
      <rect
        className="name-tag-pill"
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={h / 2}
        style={{ fill }}
      />
      <text
        x={0}
        y={G * 0.34}
        textAnchor="middle"
        className="name-tag-text"
        data-light={isLight ? 'true' : 'false'}
      >
        {label}
      </text>
    </g>
  )
}

function GhostView({
  g,
  tool,
  metrics: m,
}: {
  g: NonNullable<Ghost>
  tool: { base: number; dot: boolean; rest: boolean }
  metrics: Fit['layout']['metrics']
}) {
  if (g.kind === 'note') {
    const showDot = tool.dot && tool.base !== 1 && tool.base !== 16
    if (g.rest) {
      const restLabel = `${REST_SHAPE_LABEL[tool.base] ?? 'Dấu lặng'}${showDot ? ' •' : ''}`
      return (
        <g className="ghost" pointerEvents="none">
          <Rest base={tool.base} x={g.x} midY={g.y} />
          {showDot && (
            <circle
              className="ink-fill"
              cx={g.x + m.headRx + G * 0.55}
              cy={g.y - G * 0.45}
              r={G * 0.17}
            />
          )}
          <NameTag
            x={g.x}
            y={g.y}
            p={g.p}
            staffTopY={g.staffTopY}
            staffLeft={g.staffLeft}
            staffRight={g.staffRight}
            text={restLabel}
            fillOverride="#7c3aed"
          />
        </g>
      )
    }
    const col = v8PitchColor(g.p)
    const step = midiToStep(g.p) ?? 0
    const stemUp = step < 4
    const stemX = g.x + (stemUp ? m.headRx - 1 : -(m.headRx - 1))
    const stemEndY = tool.base < 16 ? g.y + (stemUp ? -G * 3.6 : G * 3.6) : null
    const flags = tool.base === 2 ? 1 : tool.base === 1 ? 2 : 0
    const open = tool.base >= 8
    const shapeLabel = SHORT_SHAPE_LABEL[tool.base] ?? 'Đen'
    const tagText = `${noteName(g.p)} · ${shapeLabel}${showDot ? ' •' : ''}`

    return (
      <g className="ghost" pointerEvents="none">
        {g.ledgers.map((ly) => (
          <line key={ly} x1={g.x - G} x2={g.x + G} y1={ly} y2={ly} className="ledger" />
        ))}
        <circle cx={g.x} cy={g.y} r={G * 0.98} className="ghost-ring" style={{ stroke: col }} />
        {stemEndY !== null && (
          <line className="stem" x1={stemX} x2={stemX} y1={g.y + (stemUp ? -2 : 2)} y2={stemEndY} />
        )}
        {flags > 0 && stemEndY !== null && <Flags it={{ stemX, stemEndY, stemUp }} count={flags} />}
        {open ? (
          <>
            <ellipse
              className="head-outer-dark"
              cx={g.x}
              cy={g.y}
              rx={m.headRx * 1.08 + 1.4}
              ry={m.headRy * 1.08 + 1.4}
              transform={`rotate(-24 ${g.x} ${g.y})`}
            />
            <ellipse
              cx={g.x}
              cy={g.y}
              rx={m.headRx * 1.04}
              ry={m.headRy * 1.04}
              transform={`rotate(-24 ${g.x} ${g.y})`}
              className="ghost-head"
              style={{
                fill: '#fffefb',
                stroke: col,
                strokeWidth: 4.1,
              }}
            />
          </>
        ) : (
          <>
            <ellipse
              cx={g.x}
              cy={g.y}
              rx={m.headRx}
              ry={m.headRy}
              transform={`rotate(-24 ${g.x} ${g.y})`}
              className="ghost-head"
              style={{
                fill: col,
                stroke: '#231914',
                strokeWidth: 1.6,
              }}
            />
            <ellipse
              className="head-gloss"
              cx={g.x - m.headRx * 0.24}
              cy={g.y - m.headRy * 0.28}
              rx={m.headRx * 0.42}
              ry={m.headRy * 0.22}
              transform={`rotate(-24 ${g.x - m.headRx * 0.24} ${g.y - m.headRy * 0.28})`}
            />
          </>
        )}
        {showDot && (
          <circle
            className="ink-fill"
            cx={g.x + m.headRx + G * 0.48}
            cy={step % 2 === 0 ? g.y - G / 2 : g.y}
            r={G * 0.17}
          />
        )}
        <NameTag
          x={g.x}
          y={g.y}
          p={g.p}
          staffTopY={g.staffTopY}
          staffLeft={g.staffLeft}
          staffRight={g.staffRight}
          text={tagText}
        />
      </g>
    )
  }
  if (g.kind === 'slot') {
    return (
      <rect
        className="ghost-slot"
        x={g.x}
        y={g.y}
        width={g.w}
        height={G * 2.7}
        rx={G * 0.4}
        pointerEvents="none"
      />
    )
  }
  return (
    <rect
      className="ghost-lane"
      x={g.x - G * 1.3}
      y={g.y - G * 0.75}
      width={G * 2.6}
      height={G * 1.5}
      rx={G * 0.3}
      pointerEvents="none"
    />
  )
}

/** Classical engraved notes with plump -24° rainbow heads, glossy sheen, tall stems & solfège pills! */
function MelodyNotesLayer({
  notes,
  trackId,
  bottomY,
  solfegeY,
  metrics: m,
  selection,
  dragging,
  showNoteNames,
  showHandSigns,
  magnetBeacon,
}: {
  notes: readonly ScoreNoteLayout[]
  trackId: string
  bottomY: number
  solfegeY: number
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  showNoteNames: boolean
  showHandSigns: boolean
  magnetBeacon?: 'modifier' | 'accidental' | null
}) {
  const midY = bottomY - 2 * G
  const handY = showNoteNames ? solfegeY + G * 1.16 : solfegeY + G * 0.25

  return (
    <>
      {notes.map((n) => {
        const dataN =
          trackId === 'melody' ? `${n.bar}:${n.index}` : `${trackId}:${n.bar}:${n.index}`
        const sel =
          selection?.kind === 'note' &&
          selection.bar === n.bar &&
          selection.index === n.index &&
          (selection.trackId ?? 'melody') === trackId
        const pc = n.p !== null ? ((n.p % 12) + 12) % 12 : -1
        const color = n.p !== null ? v8PitchColor(n.p) : undefined
        const open = n.head === 'open' || n.head === 'whole'
        const solfegeInk = pc >= 0 ? (SOLFEGE_INK[pc] ?? '#231914') : '#231914'
        const solfegeBg = pc >= 0 ? (SOLFEGE_BG[pc] ?? '#ffffff') : '#ffffff'
        const label = n.p !== null ? noteName(n.p) : ''
        const pillW = Math.max(G * 1.55, label.length * 8.2 + 12)
        const pillH = G * 1.04
        const showMagnet =
          magnetBeacon === 'modifier' || (magnetBeacon === 'accidental' && n.p !== null)

        return (
          <g
            key={dataN}
            className="note"
            data-n={dataN}
            data-bar={n.bar}
            data-track={trackId}
            data-selected={sel ? 'true' : undefined}
            data-dragging={sel && dragging ? 'true' : undefined}
          >
            {sel && <circle className="sel-ring" cx={n.x} cy={n.y} r={G * 1.15} />}
            {showMagnet && (
              <circle
                className="sv-note-magnet-beacon"
                cx={n.x}
                cy={n.rest ? midY : n.y}
                r={G * 0.96}
              />
            )}
            {n.ledgers.map((ly) => (
              <line
                key={ly}
                className="ledger"
                x1={n.x - m.headRx * 1.75}
                x2={n.x + m.headRx * 1.75}
                y1={ly}
                y2={ly}
              />
            ))}
            {n.rest ? (
              <g className="pop">
                <Rest base={n.restBase ?? 4} x={n.x} midY={midY} />
              </g>
            ) : (
              <>
                {n.accidental && n.accidentalX !== undefined && (
                  <Accidental kind={n.accidental} x={n.accidentalX} y={n.y} />
                )}
                {n.stemEndY !== null && (
                  <line
                    className="stem"
                    x1={n.stemX}
                    x2={n.stemX}
                    y1={n.y + (n.stemUp ? -2.2 : 2.2)}
                    y2={n.stemEndY}
                  />
                )}
                {!n.beamed && <Flags it={n} count={n.flags} />}
                <circle className="halo" cx={n.x} cy={n.y} r={G * 1.1} style={{ fill: color }} />
                {/* Pure classical tilted -24° notehead with glossy highlight / crisp hollow counter */}
                <g className="pop head-wrap">
                  {open ? (
                    <>
                      <ellipse
                        className="head-outer-dark"
                        cx={n.x}
                        cy={n.y}
                        rx={m.headRx * 1.08 + 1.5}
                        ry={m.headRy * 1.08 + 1.5}
                        transform={`rotate(-24 ${n.x} ${n.y})`}
                      />
                      <ellipse
                        className="head"
                        data-open="true"
                        cx={n.x}
                        cy={n.y}
                        rx={m.headRx * 1.04}
                        ry={m.headRy * 1.04}
                        transform={`rotate(-24 ${n.x} ${n.y})`}
                        style={{ stroke: color }}
                      />
                    </>
                  ) : (
                    <>
                      <ellipse
                        className="head"
                        data-open="false"
                        cx={n.x}
                        cy={n.y}
                        rx={m.headRx}
                        ry={m.headRy}
                        transform={`rotate(-24 ${n.x} ${n.y})`}
                        style={{ fill: color }}
                      />
                      <ellipse
                        className="head-gloss"
                        cx={n.x - m.headRx * 0.24}
                        cy={n.y - m.headRy * 0.28}
                        rx={m.headRx * 0.42}
                        ry={m.headRy * 0.22}
                        transform={`rotate(-24 ${n.x - m.headRx * 0.24} ${n.y - m.headRy * 0.28})`}
                      />
                    </>
                  )}
                </g>

                {/* Pitch-colored rounded solfège pill cleanly below the staff */}
                {showNoteNames && n.p !== null && (
                  <g className="solfege-pill-g" transform={`translate(${n.x} ${solfegeY - 4})`}>
                    <rect
                      className="solfege-pill-bg"
                      x={-pillW / 2}
                      y={-pillH / 2}
                      width={pillW}
                      height={pillH}
                      rx={pillH / 2}
                      style={{
                        fill: sel ? color : solfegeBg,
                        stroke: color,
                      }}
                    />
                    <text
                      className="solfege-below"
                      x={0}
                      y={4.5}
                      style={{
                        fill: sel ? (pc === 4 ? '#3a2600' : '#ffffff') : solfegeInk,
                      }}
                    >
                      {label}
                    </text>
                  </g>
                )}

                {/* Official SGK Kodály / Curwen Solfège Hand Sign below pitched notes */}
                {showHandSigns && n.p !== null && <KodalyHandGlyph midi={n.p} x={n.x} y={handY} />}
              </>
            )}
            {Array.from({ length: n.dots }, (_, k) => (
              <circle
                // biome-ignore lint/suspicious/noArrayIndexKey: dots have no identity
                key={k}
                className="ink-fill"
                cx={n.x + m.headRx + G * 0.48 + k * G * 0.42}
                cy={
                  n.rest ? midY - G * 0.5 : n.step !== null && n.step % 2 === 0 ? n.y - G / 2 : n.y
                }
                r={G * 0.17}
              />
            ))}
          </g>
        )
      })}
    </>
  )
}

/** Floating pill + dashed highlight when dragging an instrument over a staff/percussion lane. */
function LaneDropOverlay({
  x,
  y,
  w,
  h,
  hot,
  label,
}: {
  x: number
  y: number
  w: number
  h: number
  hot: boolean
  label?: string
}) {
  const pillW = label ? Math.max(150, label.length * 7.6 + 24) : 0
  return (
    <g className="lane-drop-overlay" pointerEvents="none">
      <rect
        className="lane-drop-highlight"
        data-hot={hot ? 'true' : undefined}
        x={x}
        y={y}
        width={w}
        height={h}
        rx={10}
      />
      {hot && label && (
        <g transform={`translate(${x + w / 2} ${y + 16})`}>
          <rect
            className="lane-drop-pill"
            x={-pillW / 2}
            y={-12}
            width={pillW}
            height={24}
            rx={12}
          />
          <text className="lane-drop-pill-txt" x={0} y={4.5} textAnchor="middle">
            {label}
          </text>
        </g>
      )}
    </g>
  )
}

/** Extra melodic staff inside a multi-instrument ensemble system. */
function ExtraMelodyLane({
  em,
  sys,
  metrics: m,
  selection,
  dragging,
  isActive,
  showNoteNames,
  showHandSigns,
  magnetBeacon,
  assembly,
  laneLeft,
  laneW,
  dropHot,
  dropBeacon,
  dropLabel,
  paginated,
}: {
  em: ExtraMelodySystemLayout
  sys: ScoreSystemLayout
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  isActive: boolean
  showNoteNames: boolean
  showHandSigns: boolean
  magnetBeacon?: 'modifier' | 'accidental' | null
  assembly: SheetAssembly
  laneLeft: number
  laneW: number
  dropHot: boolean
  dropBeacon: boolean
  dropLabel?: string
  paginated: boolean
}) {
  const bottomY = em.staff.bottomY
  const topY = em.staff.topY
  const lines = [0, 1, 2, 3, 4].map((k) => bottomY - k * G)
  const staffLeftDraw = staffDrawStart(em.staff.left, paginated)
  const bandTop = topY - G * 2.0
  const bandBottom = Math.max(bottomY + G * 1.25, em.staff.zoneBottom + G * 0.2)
  const bandH = Math.max(4 * G + G * 2, bandBottom - bandTop)

  return (
    <g
      className="extra-melody-lane"
      data-track-lane={em.id}
      data-lane-inst={em.instrument}
      data-active={isActive ? 'true' : undefined}
      data-inactive={!isActive ? 'true' : undefined}
    >
      {lines.map((y) => (
        <line key={y} className="staff-line" x1={staffLeftDraw} x2={em.staff.right} y1={y} y2={y} />
      ))}
      <line
        className="barline staff-open-barline"
        x1={staffLeftDraw}
        x2={staffLeftDraw}
        y1={topY}
        y2={bottomY}
      />
      {assembly.hasClef && <Clef x={sys.header.clefX} bottomY={bottomY} />}
      {assembly.hasClef &&
        em.keyGlyphs.map((k) => (
          <Accidental key={`${k.kind}${k.step}`} kind={k.kind} x={k.x} y={k.y} />
        ))}
      {assembly.hasTimeSig && sys.timeSig && (
        <TimeSig x={sys.timeSig.x} bottomY={bottomY} num={sys.timeSig.num} den={sys.timeSig.den} />
      )}
      {em.bars.map((b) =>
        b.end === 'final' && assembly.hasEndBar ? (
          <g key={b.index}>
            <line
              className="barline"
              x1={b.x + b.width - 8}
              x2={b.x + b.width - 8}
              y1={topY}
              y2={bottomY}
            />
            <line
              className="barline-thick"
              x1={b.x + b.width - 2.5}
              x2={b.x + b.width - 2.5}
              y1={topY}
              y2={bottomY}
            />
          </g>
        ) : (
          <line
            key={b.index}
            className="barline"
            x1={b.x + b.width}
            x2={b.x + b.width}
            y1={topY}
            y2={bottomY}
          />
        ),
      )}

      {em.bars.map((b) => (
        <rect
          key={`ez${b.index}`}
          className="zone"
          data-bar-zone={`${em.id}:${b.index}`}
          x={b.x}
          y={topY}
          width={b.width}
          height={4 * G}
        />
      ))}

      {em.ties.map((t) => (
        <Tie key={`${t.from.bar}:${t.from.index}:${t.open ?? ''}`} t={t} />
      ))}
      {em.beams.map((b) => (
        <Beam key={`${b.items[0]?.bar}:${b.items[0]?.index}`} b={b} thick={m.beamThickness} />
      ))}
      <MelodyNotesLayer
        notes={em.notes}
        trackId={em.id}
        bottomY={bottomY}
        solfegeY={em.staff.solfegeY}
        metrics={m}
        selection={selection}
        dragging={dragging}
        showNoteNames={showNoteNames}
        showHandSigns={showHandSigns}
        magnetBeacon={magnetBeacon}
      />

      {(dropBeacon || dropHot) && (
        <LaneDropOverlay
          x={laneLeft}
          y={bandTop}
          w={laneW}
          h={bandH}
          hot={dropHot}
          label={dropLabel}
        />
      )}
    </g>
  )
}

/** Rhythm-only view: short barlines through the rows, and the time signature beside them. */
function RhythmFrame({ sys }: { sys: ScoreSystemLayout }) {
  const rows = sys.rhythmRows
  const first = rows[0]
  const lastRow = rows[rows.length - 1]
  if (!first || !lastRow) return null
  const y1 = first.top + G * 0.2
  const y2 = lastRow.top + lastRow.height - G * 0.1
  const xs = [sys.header.startX - G * 0.4, ...sys.bars.map((b) => b.x + b.width)]
  return (
    <g className="rframe">
      {xs.map((x) => (
        <line key={x} className="barline" x1={x} x2={x} y1={y1} y2={y2} />
      ))}
      {sys.timeSig && (
        <TimeSig
          x={sys.timeSig.x}
          bottomY={(y1 + y2) / 2 + 2 * G}
          num={sys.timeSig.num}
          den={sys.timeSig.den}
        />
      )}
    </g>
  )
}

const System = memo(SystemImpl)

function SystemImpl({
  sys,
  metrics: m,
  selection,
  dragging,
  hidden,
  activeMelodyId,
  focusedTrackId,
  showNoteNames,
  showHandSigns,
  showPercIcons,
  isEmptyScore,
  assembly,
  dragZone,
  activeDragKind,
  paginated,
}: {
  sys: ScoreSystemLayout
  metrics: Fit['layout']['metrics']
  selection: ReturnType<typeof getEditor>['selection']
  dragging: boolean
  hidden: boolean
  activeMelodyId: string
  focusedTrackId: string | null
  showNoteNames: boolean
  showHandSigns: boolean
  showPercIcons: boolean
  isEmptyScore: boolean
  assembly: SheetAssembly
  dragZone: DragDropZone
  activeDragKind: DragKind | null
  paginated: boolean
}) {
  const score = useEditor((s) => s.score)
  const bottomY = sys.staff.bottomY
  const topY = sys.staff.topY
  const midY = bottomY - 2 * G
  const lines = [0, 1, 2, 3, 4].map((k) => bottomY - k * G)
  const last = sys.bars[sys.bars.length - 1]
  const staffLeftDraw = staffDrawStart(sys.staff.left, paginated)

  const primaryTrackId = focusedTrackId && focusedTrackId !== 'melody' ? focusedTrackId : 'melody'
  const primaryInst: MelodyInstrument =
    primaryTrackId === 'melody'
      ? score.melody.instrument
      : (score.extraMelodies.find((em) => em.id === primaryTrackId)?.instrument ??
        score.melody.instrument)
  const primaryBars = melodyTrackBars(score, primaryTrackId) ?? score.melody.bars
  const firstEmptyIndex = primaryBars.findIndex((b) => b.length === 0)
  const firstEmpty = sys.bars.find((b) => b.index === firstEmptyIndex && !b.isPickup)

  const multiMelodies = sys.extraMelodies.length > 0
  const isPrimaryActive = multiMelodies && activeMelodyId === primaryTrackId
  const isPrimaryInactive = multiMelodies && activeMelodyId !== primaryTrackId
  const totalLanes = (hidden ? 0 : 1) + sys.extraMelodies.length + sys.rhythmRows.length

  const lastRhythm = sys.rhythmRows[sys.rhythmRows.length - 1]
  const lastExtra = sys.extraMelodies[sys.extraMelodies.length - 1]
  const ensembleTopY = hidden && sys.rhythmRows[0] ? sys.rhythmRows[0].top + G * 0.2 : topY
  const ensembleBottomY = lastRhythm
    ? lastRhythm.top + lastRhythm.height - G * 0.2
    : lastExtra
      ? lastExtra.staff.bottomY
      : bottomY

  // Shared horizontal lane alignment for drop overlays & rhythm bars
  const staffRightEdge = last ? last.x + last.width : sys.staff.right
  const fallbackGeom = laneGeometry(sys.staff.left)
  const laneLeft = !paginated && !hidden ? 0 : fallbackGeom.laneLeft
  const laneRight = staffRightEdge + 12
  const laneW = Math.max(0, laneRight - laneLeft)
  const bracketInner = fallbackGeom.laneLeft - 2
  const bracketOuter = Math.max(fallbackGeom.cardX + 2, fallbackGeom.laneLeft - 8)

  const bounds = computeTrackBounds(sys, m, score.showLyrics, hidden)
  const primBandTop = bounds.primary ? bounds.primary.top : topY - G * 1.65
  const primBandBottom = bounds.primary ? bounds.primary.bottom : bottomY + G * 1.25
  const primBandH = Math.max(4 * G + G * 2.2, primBandBottom - primBandTop)
  const barHiTop = hidden ? sys.y + G * 0.5 : primBandTop

  const melodyBeacon = activeDragKind?.kind === 'melody'
  const percBeacon = activeDragKind?.kind === 'perc'
  const magnetBeacon =
    activeDragKind?.kind === 'modifier'
      ? 'modifier'
      : activeDragKind?.kind === 'accidental'
        ? 'accidental'
        : null
  const primaryDropHot =
    dragZone?.kind === 'melody-lane' &&
    dragZone.trackId === primaryTrackId &&
    (score.extraMelodies.length > 0 || dragZone.sysIndex === sys.index)

  const notePitchByKey = useMemo(() => {
    const map = new Map<string, number>()
    for (const n of sys.notes) {
      if (n.p !== null) map.set(`${n.bar}:${n.index}`, n.p)
    }
    return map
  }, [sys.notes])

  const visibleLyrics = useMemo(() => {
    if (!score.showLyrics) return []
    if (!showNoteNames) return sys.lyrics
    return sys.lyrics.filter((l) => {
      if (l.verse !== 0) return true
      const p = notePitchByKey.get(`${l.bar}:${l.index}`)
      return p === undefined || !matchesNoteSolfege(l.text, p)
    })
  }, [score.showLyrics, showNoteNames, sys.lyrics, notePitchByKey])

  return (
    <g className="system" data-system={sys.index}>
      {/* Whole-bar ensemble playback highlight across ALL lanes */}
      {sys.bars.map((b) => (
        <rect
          key={`hi${b.index}`}
          className="bar-hi"
          data-hi={b.index}
          rx={G * 0.4}
          x={b.x + 2}
          y={barHiTop}
          width={b.width - 4}
          height={Math.max(0, bounds.lastRowBottom - barHiTop)}
        />
      ))}

      {/* Curved walnut-gold Ensemble Bracket ONLY in paginated Stage/TV mode (Phrase Cards + connected tracks replace it in Compose) */}
      {paginated && totalLanes >= 2 && (
        <path
          className="ensemble-bracket"
          d={`M ${bracketInner} ${ensembleTopY - 4} Q ${bracketOuter} ${ensembleTopY - 4} ${bracketOuter} ${ensembleTopY + 6} L ${bracketOuter} ${ensembleBottomY - 6} Q ${bracketOuter} ${ensembleBottomY + 4} ${bracketInner} ${ensembleBottomY + 4}`}
        />
      )}

      {/* Primary melodic staff with real sheet-music lead-in before Treble Clef (|══ 𝄞) */}
      {!hidden && (
        <g
          className="primary-melody-lane"
          data-track-lane={primaryTrackId}
          data-lane-inst={primaryInst}
          data-active={isPrimaryActive ? 'true' : undefined}
          data-inactive={isPrimaryInactive ? 'true' : undefined}
        >
          {lines.map((y) => (
            <line
              key={y}
              className="staff-line"
              x1={staffLeftDraw}
              x2={sys.staff.right}
              y1={y}
              y2={y}
            />
          ))}
          <line
            className="barline staff-open-barline"
            x1={staffLeftDraw}
            x2={staffLeftDraw}
            y1={topY}
            y2={bottomY}
          />

          {/* Clef shown ONLY when assembly.hasClef */}
          {assembly.hasClef && <Clef x={sys.header.clefX} bottomY={bottomY} />}
          {assembly.hasClef &&
            sys.keyGlyphs.map((k) => (
              <Accidental key={`${k.kind}${k.step}`} kind={k.kind} x={k.x} y={k.y} />
            ))}

          {/* TimeSig shown ONLY when assembly.hasTimeSig */}
          {assembly.hasTimeSig && sys.timeSig && (
            <TimeSig
              x={sys.timeSig.x}
              bottomY={bottomY}
              num={sys.timeSig.num}
              den={sys.timeSig.den}
            />
          )}

          {/* Crisp vertical barlines (thick double endbar ONLY when assembly.hasEndBar) */}
          {sys.bars.map((b) =>
            b.end === 'final' && assembly.hasEndBar ? (
              <g key={b.index}>
                <line
                  className="barline"
                  x1={b.x + b.width - 8}
                  x2={b.x + b.width - 8}
                  y1={topY}
                  y2={bottomY}
                />
                <line
                  className="barline-thick"
                  x1={b.x + b.width - 2.5}
                  x2={b.x + b.width - 2.5}
                  y1={topY}
                  y2={bottomY}
                />
              </g>
            ) : (
              <line
                key={b.index}
                className="barline"
                x1={b.x + b.width}
                x2={b.x + b.width}
                y1={topY}
                y2={bottomY}
              />
            ),
          )}

          {/* Highlight right edge when dragging Ô nhịp | onto this system */}
          {dragZone?.kind === 'barline-edge' && dragZone.sysIndex === sys.index && last && (
            <rect
              className="sv-barline-drop-hi"
              x={last.x + last.width - 6}
              y={topY - 6}
              width={12}
              height={4 * G + 12}
              rx={5}
            />
          )}
        </g>
      )}
      {hidden && <RhythmFrame sys={sys} />}

      {/* Invisible hit/test zones */}
      {!hidden &&
        sys.bars.map((b) => (
          <rect
            key={`z${b.index}`}
            className="zone"
            data-bar-zone={b.index}
            x={b.x}
            y={topY}
            width={b.width}
            height={4 * G}
          />
        ))}
      {sys.lyricLanes.map((l) => (
        <rect
          key={`l${l.verse}`}
          className="zone"
          data-lane={l.verse}
          x={sys.header.startX}
          y={l.y - m.lyricLaneH / 2}
          width={sys.staff.right - sys.header.startX}
          height={m.lyricLaneH}
        />
      ))}
      {sys.rhythmRows.flatMap((rl) =>
        sys.bars.map((b) => (
          <rect
            key={`r${rl.rowId}:${b.index}`}
            className="zone"
            data-row-zone={`${rl.rowId}:${b.index}`}
            x={b.x}
            y={rl.top}
            width={b.width}
            height={rl.height}
          />
        )),
      )}

      {/* Lyric lane verse numbers ONLY when score.showLyrics === true */}
      {score.showLyrics &&
        score.verses > 1 &&
        sys.lyricLanes.map((l) => (
          <text
            key={l.verse}
            className="verse-num-svg"
            x={sys.header.clefX + G * 0.6}
            y={l.y + G * 0.35}
          >
            {l.verse + 1}.
          </text>
        ))}

      {/* Primary melody notes, ties, beams */}
      {sys.ties.map((t) => (
        <Tie key={`${t.from.bar}:${t.from.index}:${t.open ?? ''}`} t={t} />
      ))}
      {sys.beams.map((b) => (
        <Beam key={`${b.items[0]?.bar}:${b.items[0]?.index}`} b={b} thick={m.beamThickness} />
      ))}
      <MelodyNotesLayer
        notes={sys.notes}
        trackId={primaryTrackId}
        bottomY={bottomY}
        solfegeY={sys.staff.solfegeY}
        metrics={m}
        selection={selection}
        dragging={dragging}
        showNoteNames={showNoteNames}
        showHandSigns={showHandSigns}
        magnetBeacon={magnetBeacon}
      />

      {/* Primary lane drop beacon & hover pill when dragging melodic instrument */}
      {!hidden && (melodyBeacon || primaryDropHot) && (
        <LaneDropOverlay
          x={laneLeft}
          y={primBandTop}
          w={laneW}
          h={primBandH}
          hot={primaryDropHot}
          label={primaryDropHot ? dragZone.label : undefined}
        />
      )}

      {/* Quiet hollow note silhouette ONLY when assembled & empty */}
      {!hidden && isEmptyScore && firstEmpty && sys.index === 0 && (
        <ellipse
          className="hint-head"
          cx={firstEmpty.innerX + m.headInset + G * 0.35}
          cy={midY}
          rx={m.headRx}
          ry={m.headRy}
          transform={`rotate(-24 ${firstEmpty.innerX + m.headInset + G * 0.35} ${midY})`}
        />
      )}

      {/* Clean Textbook Karaoke Lyrics (ZERO box clutter; DOM data-on highlight during playback) */}
      {visibleLyrics.map((l) => (
        <text
          key={`${l.verse}:${l.bar}:${l.index}`}
          className="lyric"
          data-lyric={`${l.bar}:${l.index}`}
          data-verse={l.verse}
          x={l.x}
          y={l.y + m.lyricFontPx * 0.36}
          fontSize={m.lyricFontPx}
        >
          {l.text}
        </text>
      ))}

      {/* Extra simultaneous melodic lanes */}
      {!hidden &&
        sys.extraMelodies.map((em) => {
          const dropHot = dragZone?.kind === 'melody-lane' && dragZone.trackId === em.id
          return (
            <ExtraMelodyLane
              key={em.id}
              em={em}
              sys={sys}
              metrics={m}
              selection={selection}
              dragging={dragging}
              isActive={activeMelodyId === em.id}
              showNoteNames={showNoteNames}
              showHandSigns={showHandSigns}
              magnetBeacon={magnetBeacon}
              assembly={assembly}
              laneLeft={laneLeft}
              laneW={laneW}
              dropHot={dropHot}
              dropBeacon={melodyBeacon}
              dropLabel={dropHot ? dragZone.label : undefined}
              paginated={paginated}
            />
          )
        })}

      {/* Clean 1-Line Textbook Percussion Notation + Mini Percussion Beat Icons (SGK p.28) */}
      {sys.rhythmRows.map((rl) => {
        const row = score.rhythm.find((r) => r.id === rl.rowId)
        if (!row) return null
        const accent = percMeta(row.instrument).accent
        const head = rl.headY
        const restMidY = rl.top + rl.height * 0.44
        const percIconY = head + G * 0.82
        const sylY = rl.top + rl.height * 0.905
        const hits = sys.hits.filter((h) => h.rowId === rl.rowId)
        const lineLeft = hidden ? sys.header.startX - G * 0.4 : staffLeftDraw
        const bandX = hidden ? sys.header.startX - G * 0.4 : laneLeft
        const bandW = hidden ? Math.max(0, staffRightEdge - bandX) : laneW
        const rBounds = bounds.rhythms.find((rb) => rb.rowId === rl.rowId)
        const bandTop = rBounds ? rBounds.top : rl.top + G * 0.55
        const bandBottom = rBounds ? rBounds.bottom : rl.top + rl.height
        const bandH = bandBottom - bandTop
        const rBarTop = bandTop + G * 0.45
        const rBarBottom = head + G * 0.52
        const percDropHot = dragZone?.kind === 'perc-lane' && dragZone.rowId === rl.rowId
        return (
          <g key={rl.rowId} className="rrow" data-row={rl.rowId}>
            <line
              className="rrow-line"
              x1={lineLeft}
              x2={Math.max(lineLeft, staffRightEdge)}
              y1={head}
              y2={head}
            />
            {!hidden && (
              <line
                className="rrow-barline"
                x1={lineLeft}
                x2={lineLeft}
                y1={rBarTop}
                y2={rBarBottom}
              />
            )}
            {sys.bars.map((b) => (
              <line
                key={`rb${b.index}`}
                className="rrow-barline"
                x1={b.end === 'final' ? b.x + b.width - 2.5 : b.x + b.width}
                x2={b.end === 'final' ? b.x + b.width - 2.5 : b.x + b.width}
                y1={rBarTop}
                y2={rBarBottom}
              />
            ))}
            {sys.bars.map((b) => (
              <BeatSlots key={b.index} bar={b} hits={row.bars[b.index] ?? []} y={head} m={m} />
            ))}
            {sys.hitBeams
              .filter((b) => b.items[0]?.rowId === rl.rowId)
              .map((b) => (
                <Beam
                  key={`${b.items[0]?.bar}:${b.items[0]?.index}`}
                  b={b}
                  thick={m.beamThickness * 0.88}
                />
              ))}
            {hits.map((h) => {
              const open = h.head !== 'filled'
              return (
                <g
                  key={`${h.bar}:${h.index}`}
                  data-h={`${rl.rowId}:${h.bar}:${h.index}`}
                  data-bar={h.bar}
                  data-inst={row.instrument}
                  className="hit"
                  data-px={h.x}
                  data-py={head}
                >
                  {h.rest ? (
                    <g className="pop" data-rest-glyph="true">
                      <Rest base={h.restBase ?? 4} x={h.x} midY={restMidY} scale={0.74} />
                    </g>
                  ) : (
                    <>
                      {h.stemEndY !== null && (
                        <line
                          className="stem"
                          x1={h.stemX}
                          x2={h.stemX}
                          y1={head - 2.2}
                          y2={h.stemEndY}
                        />
                      )}
                      {!h.beamed && <Flags it={h} count={h.flags} />}
                      <g className="pop">
                        <ellipse
                          className="rhead"
                          data-open={open ? 'true' : 'false'}
                          cx={h.x}
                          cy={head}
                          rx={m.headRx * 0.94}
                          ry={m.headRy * 0.94}
                          transform={`rotate(-24 ${h.x} ${head})`}
                          style={open ? { stroke: accent } : { fill: accent }}
                        />
                        {!open && (
                          <ellipse
                            className="head-gloss"
                            cx={h.x - m.headRx * 0.22}
                            cy={head - m.headRy * 0.25}
                            rx={m.headRx * 0.36}
                            ry={m.headRy * 0.19}
                            transform={`rotate(-24 ${h.x - m.headRx * 0.22} ${head - m.headRy * 0.25})`}
                          />
                        )}
                      </g>
                      {showPercIcons && (
                        <MiniPercBeatGlyph id={row.instrument} x={h.x} y={percIconY} />
                      )}
                    </>
                  )}
                  {h.dots > 0 && (
                    <circle
                      className="ink-fill"
                      cx={h.x + m.headRx + G * 0.45}
                      cy={head - G * 0.25}
                      r={G * 0.15}
                    />
                  )}
                  {h.syllable && (
                    <text className="syllable" x={h.x} y={sylY} fontSize={m.syllableFontPx}>
                      {h.syllable}
                    </text>
                  )}
                </g>
              )
            })}

            {(percBeacon || percDropHot) && (
              <LaneDropOverlay
                x={bandX}
                y={bandTop}
                w={bandW}
                h={bandH}
                hot={percDropHot}
                label={percDropHot ? dragZone.label : undefined}
              />
            )}
          </g>
        )
      })}
    </g>
  )
}

/** Faint dots on the beats of a rhythm row that nothing covers yet (where a tap will land). */
function BeatSlots({
  bar,
  hits,
  y,
  m,
}: {
  bar: ScoreBarLayout
  hits: readonly { d: number; rest?: true }[]
  y: number
  m: Fit['layout']['metrics']
}) {
  const starts = startTicks(hits)
  const covered = (t: number) =>
    hits.some((h, i) => t >= (starts[i] as number) && t < (starts[i] as number) + h.d)
  const dots = []
  for (let t = 0; t < bar.ticks; t += 4) {
    if (covered(t)) continue
    dots.push(
      <circle
        key={t}
        className="beat-slot"
        cx={bar.innerX + m.headInset + barTickX(bar, t)}
        cy={y}
        r={4.5}
      />,
    )
  }
  return <>{dots}</>
}
