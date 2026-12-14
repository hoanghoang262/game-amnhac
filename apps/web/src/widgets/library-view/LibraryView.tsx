import type { MelodyInstrument, PercId, Score } from '@vonhac/contracts'
import {
  barCount,
  barStartTick,
  isRhythmOnly,
  listMusicPages,
  noteColor,
  soundingMidi,
} from '@vonhac/core'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { byNewest, peekScore, useEditor, useLibrary } from '@/entities/score'
import {
  createScore,
  deleteScore,
  duplicateScore,
  EXAMPLES,
  exportStored,
  importFile,
  openExample,
  openScore,
  renameScore,
} from '@/features/library'
import { ART } from '@/shared/assets/art'
import logo128 from '@/shared/assets/brand/logo-128.webp'
import { audio, previewPerc } from '@/shared/audio'
import { percMeta } from '@/shared/lib/bandMeta'
import { Icon, type IconName, InstrumentArt } from '@/shared/ui'
import './library-view.css'

export interface LibraryViewProps {
  onOpened?: () => void
}

type LibraryFilter = 'all' | 'mine' | 'examples' | 'rhythm'
type CardTint = 'amber' | 'mint' | 'sky' | 'peach' | 'lavender'

const CARD_TINTS: readonly CardTint[] = ['amber', 'mint', 'sky', 'peach', 'lavender']

const TINT_CONTOUR: Record<CardTint, { staff: string; ribbon: string; watermark: string }> = {
  amber: { staff: '#e7c97a', ribbon: '#d97706', watermark: '#b45309' },
  mint: { staff: '#7bd4ac', ribbon: '#059669', watermark: '#047857' },
  sky: { staff: '#7ec5ef', ribbon: '#0284c7', watermark: '#0369a1' },
  peach: { staff: '#f2b184', ribbon: '#ea580c', watermark: '#c2410c' },
  lavender: { staff: '#b8a2f2', ribbon: '#7c3aed', watermark: '#6d28d9' },
}

const MAX_AUDITION_MS = 3100
const MAX_MELODY_AUDITION_NOTES = 8
const MAX_PERC_AUDITION_HITS = 10

type AuditionEvent =
  | {
      atMs: number
      kind: 'melody'
      timbre: MelodyInstrument
      midi: number
      durSec: number
    }
  | {
      atMs: number
      kind: 'perc'
      perc: PercId
      accent: boolean
    }

interface AuditionPlan {
  events: AuditionEvent[]
  totalMs: number
}

/** Build a crisp ~3-second audition sequence of the first ~8 sounding notes or rhythm hits. */
function buildAuditionPlan(score: Score): AuditionPlan {
  const bpm = Math.max(88, Math.min(138, score.bpm || 100))
  const secPerTick = 60 / bpm / 4
  const melodyEvents: (Extract<AuditionEvent, { kind: 'melody' }> & { tick: number })[] = []

  for (let b = 0; b < score.melody.bars.length; b++) {
    const bar = score.melody.bars[b] ?? []
    let tick = barStartTick(score, b)
    for (const n of bar) {
      if (n.p !== null) {
        const midi = soundingMidi(n.p, score.key, score.transpose)
        const durSec = Math.max(0.14, Math.min(0.62, n.d * secPerTick * 0.92))
        melodyEvents.push({
          tick,
          atMs: 0,
          kind: 'melody',
          timbre: score.melody.instrument,
          midi,
          durSec,
        })
        if (melodyEvents.length >= MAX_MELODY_AUDITION_NOTES) break
      }
      tick += n.d
    }
    if (melodyEvents.length >= MAX_MELODY_AUDITION_NOTES) break
  }

  if (melodyEvents.length > 0) {
    const firstTick = melodyEvents[0]?.tick ?? 0
    const events: AuditionEvent[] = []
    let lastEndMs = 0
    let lastTick = firstTick

    for (const ev of melodyEvents) {
      const relMs = Math.round((ev.tick - firstTick) * secPerTick * 1000)
      if (relMs > MAX_AUDITION_MS) break
      const atMs = relMs + 16
      events.push({
        atMs,
        kind: 'melody',
        timbre: ev.timbre,
        midi: ev.midi,
        durSec: ev.durSec,
      })
      lastTick = ev.tick
      lastEndMs = Math.max(lastEndMs, atMs + Math.round(ev.durSec * 1000))
    }

    // Lightly layer the first percussion row during the same window for lively band previews.
    const leadRow = score.rhythm[0]
    if (leadRow) {
      let percAdded = 0
      for (let b = 0; b < leadRow.bars.length && percAdded < MAX_PERC_AUDITION_HITS; b++) {
        const bar = leadRow.bars[b] ?? []
        let tick = barStartTick(score, b)
        const barStart = tick
        for (const h of bar) {
          if (!h.rest && tick >= firstTick && tick <= lastTick) {
            const relMs = Math.round((tick - firstTick) * secPerTick * 1000)
            if (relMs <= MAX_AUDITION_MS) {
              events.push({
                atMs: relMs + 16,
                kind: 'perc',
                perc: leadRow.instrument,
                accent: tick === barStart,
              })
              percAdded += 1
              if (percAdded >= MAX_PERC_AUDITION_HITS) break
            }
          }
          tick += h.d
        }
      }
    }

    events.sort((a, b) => a.atMs - b.atMs)
    return { events, totalMs: Math.min(3500, Math.max(650, lastEndMs + 180)) }
  }

  // Rhythm-only piece: audition up to 2 rhythm rows across the opening bars.
  const rawPerc: { tick: number; perc: PercId; accent: boolean }[] = []
  for (const row of score.rhythm.slice(0, 2)) {
    let rowCount = 0
    for (let b = 0; b < Math.min(4, row.bars.length) && rowCount < MAX_PERC_AUDITION_HITS; b++) {
      const bar = row.bars[b] ?? []
      let tick = barStartTick(score, b)
      const barStart = tick
      for (const h of bar) {
        if (!h.rest) {
          rawPerc.push({ tick, perc: row.instrument, accent: tick === barStart })
          rowCount += 1
          if (rowCount >= MAX_PERC_AUDITION_HITS) break
        }
        tick += h.d
      }
    }
  }

  if (rawPerc.length === 0) return { events: [], totalMs: 0 }
  rawPerc.sort((a, b) => a.tick - b.tick)
  const firstTick = rawPerc[0]?.tick ?? 0
  const events: AuditionEvent[] = []
  let maxAtMs = 0

  for (const hit of rawPerc) {
    const relMs = Math.round((hit.tick - firstTick) * secPerTick * 1000)
    if (relMs > MAX_AUDITION_MS) break
    const atMs = relMs + 16
    events.push({ atMs, kind: 'perc', perc: hit.perc, accent: hit.accent })
    maxAtMs = Math.max(maxAtMs, atMs)
  }

  return { events, totalMs: Math.min(3500, Math.max(700, maxAtMs + 360)) }
}

function hasAuditionableContent(score: Score | null): boolean {
  if (!score) return false
  if (score.melody.bars.some((b) => b.some((n) => n.p !== null))) return true
  return score.rhythm.some((r) => r.bars.some((b) => b.some((h) => !h.rest)))
}

/** Crisp decorative beamed musical note SVG for the storybook hero banner (zero OS emoji). */
function HeroNoteSvg({
  color,
  size = 24,
  variant = 'beamed',
}: {
  color: string
  size?: number
  variant?: 'beamed' | 'eighth'
}) {
  return (
    <svg viewBox="0 0 28 28" width={size} height={size} aria-hidden="true" focusable="false">
      {variant === 'eighth' ? (
        <g fill={color}>
          <path d="M13 5 L13 19.5" stroke={color} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M13 5 C18 6.5 22 9.5 20.5 14.2 C19.4 11.4 16.5 9.8 13 9.4 Z" />
          <ellipse cx="10.2" cy="20.4" rx="4.4" ry="3.3" transform="rotate(-18 10.2 20.4)" />
        </g>
      ) : (
        <g fill={color}>
          <path
            d="M10 19.5 L10 7.5 L22 5.2 L22 17"
            fill="none"
            stroke={color}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M9.5 7.2 L22.5 4.8 L22.5 8.8 L9.5 11.2 Z" />
          <ellipse cx="7.6" cy="20.4" rx="4" ry="3" transform="rotate(-18 7.6 20.4)" />
          <ellipse cx="19.6" cy="18.1" rx="4" ry="3" transform="rotate(-18 19.6 18.1)" />
        </g>
      )}
    </svg>
  )
}

/** Clean 4-point sparkle badge SVG (zero OS emoji). */
function SparkleSvg({ color = '#f59e0b', size = 15 }: { color?: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <path
        d="M12 1.8 C13.2 7.8 16.2 10.8 22.2 12 C16.2 13.2 13.2 16.2 12 22.2 C10.8 16.2 7.8 13.2 1.8 12 C7.8 10.8 10.8 7.8 12 1.8 Z"
        fill={color}
      />
    </svg>
  )
}

/** Subtle decorative treble clef watermark for melody cards. */
function TrebleWatermarkSvg({ color }: { color: string }) {
  return (
    <svg
      className="lv-watermark lv-watermark-clef"
      viewBox="0 0 48 80"
      width={36}
      height={60}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M27 72 C20 75 14 70 15 64 C16 59 22 58 24 62 C25 65 22 68 19 67 M24 68 L27 14 C27 7 21 5 18 10 C15 16 20 24 27 30 C35 37 38 46 33 54 C28 61 15 60 12 51 C9 42 17 33 27 31 C33 30 37 35 35 41 C33 46 27 48 23 45 C20 42 21 37 25 36"
        fill="none"
        stroke={color}
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Subtle decorative classroom drum watermark for rhythm cards. */
function DrumWatermarkSvg({ color }: { color: string }) {
  return (
    <svg
      className="lv-watermark lv-watermark-drum"
      viewBox="0 0 64 56"
      width={46}
      height={40}
      aria-hidden="true"
      focusable="false"
    >
      <line x1="12" y1="8" x2="34" y2="20" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="35" cy="20.5" r="3.4" fill={color} />
      <line x1="52" y1="8" x2="30" y2="20" stroke={color} strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="29" cy="20.5" r="3.4" fill={color} />
      <ellipse cx="32" cy="25" rx="20" ry="7" fill="none" stroke={color} strokeWidth="3" />
      <path
        d="M12 25 V42 C12 47 21 50 32 50 C43 50 52 47 52 42 V25"
        fill="none"
        stroke={color}
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path
        d="M16 30 L24 46 L32 32 L40 46 L48 30"
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Vector play / stop + animated equalizer bars for the 1-click audition button. */
function AuditionGlyph({ playing }: { playing: boolean }) {
  if (playing) {
    return (
      <span className="lv-audition-glyph" aria-hidden="true">
        <svg viewBox="0 0 12 12" width={10} height={10} aria-hidden="true" focusable="false">
          <rect x="2" y="2" width="8" height="8" rx="1.8" fill="currentColor" />
        </svg>
        <span className="lv-wave-bars">
          <span className="lv-wave-bar lv-wave-bar-1" />
          <span className="lv-wave-bar lv-wave-bar-2" />
          <span className="lv-wave-bar lv-wave-bar-3" />
        </span>
      </span>
    )
  }
  return (
    <svg
      className="lv-play-tri"
      viewBox="0 0 14 14"
      width={11}
      height={11}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M3 2.1 L12 7 L3 11.9 Z" fill="currentColor" />
    </svg>
  )
}

/** Taller 76px rainbow pitch-dot contour (or colorful rhythm beat-dot wave) preview SVG. */
function MelodyContour({
  score,
  tint,
  playing,
}: {
  score: Score | null
  tint: CardTint
  playing: boolean
}) {
  const uid = useId().replace(/:/g, '')
  const palette = TINT_CONTOUR[tint]

  const dots = useMemo(() => {
    if (!score) return []
    const pitched: { p: number; color: string }[] = []
    for (const bar of score.melody.bars) {
      for (const n of bar) {
        if (n.p !== null) {
          pitched.push({ p: n.p, color: noteColor(n.p) ?? '#e6a817' })
          if (pitched.length >= 16) break
        }
      }
      if (pitched.length >= 16) break
    }
    if (pitched.length === 0) return []
    const minP = Math.min(...pitched.map((d) => d.p))
    const maxP = Math.max(...pitched.map((d) => d.p))
    const span = Math.max(4, maxP - minP)
    return pitched.map((d, i) => ({
      x: pitched.length === 1 ? 110 : 20 + (i / (pitched.length - 1)) * 184,
      y: 60 - ((d.p - minP) / span) * 42,
      color: d.color,
    }))
  }, [score])

  const rhythmRows = useMemo(() => {
    if (!score || dots.length > 0 || score.rhythm.length === 0) return []
    return score.rhythm.slice(0, 2).map((row) => {
      const color = percMeta(row.instrument).accent
      const hits: { rest: boolean; d: number }[] = []
      for (const bar of row.bars.slice(0, 4)) {
        for (const h of bar) {
          hits.push({ rest: h.rest === true, d: h.d })
          if (hits.length >= 12) break
        }
        if (hits.length >= 12) break
      }
      return { id: row.id, color, hits }
    })
  }, [score, dots.length])

  if (dots.length === 0 && rhythmRows.length > 0) {
    const laneYs = rhythmRows.length === 1 ? [38] : [23, 53]
    return (
      <svg
        className="lv-contour lv-rhythm-preview"
        data-playing={playing ? 'true' : undefined}
        viewBox="0 0 220 76"
        aria-hidden="true"
      >
        {rhythmRows.map((row, ri) => {
          const y = laneYs[ri] ?? 38
          const count = Math.max(1, row.hits.length)
          return (
            <g key={row.id}>
              <line
                x1="14"
                x2="206"
                y1={y}
                y2={y}
                stroke={palette.staff}
                strokeWidth="2"
                strokeLinecap="round"
                strokeOpacity="0.65"
              />
              {row.hits.map((h, hi) => {
                const x = count === 1 ? 110 : 22 + (hi / (count - 1)) * 176
                const beatBarH = h.d >= 8 ? 20 : h.d <= 2 ? 10 : 15
                return h.rest ? (
                  <circle
                    // biome-ignore lint/suspicious/noArrayIndexKey: static preview beats
                    key={hi}
                    cx={x}
                    cy={y}
                    r={2.8}
                    fill={palette.staff}
                    opacity={0.8}
                  />
                ) : (
                  <g
                    // biome-ignore lint/suspicious/noArrayIndexKey: static preview beats
                    key={hi}
                    className="lv-contour-dot"
                    style={{ animationDelay: `${hi * 65}ms` }}
                  >
                    <rect
                      x={x - 3}
                      y={y - beatBarH / 2}
                      width={6}
                      height={beatBarH}
                      rx={3}
                      fill={row.color}
                      opacity={0.22}
                    />
                    <circle
                      cx={x}
                      cy={y}
                      r={h.d >= 8 ? 6.4 : h.d <= 2 ? 4.4 : 5.4}
                      fill={h.d >= 8 ? '#ffffff' : row.color}
                      stroke={h.d >= 8 ? row.color : '#ffffff'}
                      strokeWidth={h.d >= 8 ? 2.4 : 1.6}
                    />
                  </g>
                )
              })}
            </g>
          )
        })}
      </svg>
    )
  }

  if (dots.length === 0) {
    return (
      <svg className="lv-contour" viewBox="0 0 220 76" aria-hidden="true">
        {[18, 28, 38, 48, 58].map((y) => (
          <line
            key={y}
            x1="14"
            x2="206"
            y1={y}
            y2={y}
            stroke={palette.staff}
            strokeWidth="1.25"
            strokeOpacity="0.58"
          />
        ))}
      </svg>
    )
  }

  const pts = dots.map((d) => `${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(' ')
  const areaPts = `${dots[0]?.x.toFixed(1)},68 ${pts} ${dots[dots.length - 1]?.x.toFixed(1)},68`
  const gradId = `lv-area-${uid}`

  return (
    <svg
      className="lv-contour"
      data-playing={playing ? 'true' : undefined}
      viewBox="0 0 220 76"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={palette.ribbon} stopOpacity="0.22" />
          <stop offset="100%" stopColor={palette.ribbon} stopOpacity="0" />
        </linearGradient>
      </defs>
      {[18, 28, 38, 48, 58].map((y) => (
        <line
          key={y}
          x1="14"
          x2="206"
          y1={y}
          y2={y}
          stroke={palette.staff}
          strokeWidth="1.15"
          strokeOpacity="0.48"
        />
      ))}
      {dots.length > 1 && (
        <>
          <polygon points={areaPts} fill={`url(#${gradId})`} />
          <polyline
            points={pts}
            fill="none"
            stroke={palette.ribbon}
            strokeOpacity="0.48"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}
      {dots.map((d, i) => (
        <circle
          // biome-ignore lint/suspicious/noArrayIndexKey: static preview dots
          key={i}
          className="lv-contour-dot"
          style={{ animationDelay: `${i * 55}ms` }}
          cx={d.x}
          cy={d.y}
          r={5.4}
          fill={d.color}
          stroke="#ffffff"
          strokeWidth="1.8"
        />
      ))}
    </svg>
  )
}

/**
 * Mode 3 (`Thư viện`): Vibrant Elementary Storybook Music Gallery of user scores
 * (`Bài của bạn`) and curated multi-instrument pieces (`Bài mẫu sáng tạo`), with live 3s audio preview.
 */
export function LibraryView({ onOpened }: LibraryViewProps) {
  const lib = useLibrary()
  const openId = useEditor((s) => s.id)
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<LibraryFilter>('all')
  const [sortBy, setSortBy] = useState<'newest' | 'az'>('newest')
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [playingKey, setPlayingKey] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const renameInputRef = useRef<HTMLInputElement>(null)
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([])
  const auditionIdRef = useRef<string | null>(null)

  const stopAudition = useCallback(() => {
    for (const id of timersRef.current) clearTimeout(id)
    timersRef.current = []
    if (auditionIdRef.current !== null) {
      auditionIdRef.current = null
      audio.allOff()
    }
    setPlayingKey(null)
  }, [])

  useEffect(() => {
    return () => {
      for (const id of timersRef.current) clearTimeout(id)
      timersRef.current = []
      if (auditionIdRef.current !== null) {
        auditionIdRef.current = null
        audio.allOff()
      }
    }
  }, [])

  const toggleAudition = useCallback(
    (key: string, score: Score) => {
      if (auditionIdRef.current === key) {
        stopAudition()
        return
      }
      const plan = buildAuditionPlan(score)
      if (plan.events.length === 0) return
      stopAudition()
      void audio.unlock()
      auditionIdRef.current = key
      setPlayingKey(key)

      const timers: ReturnType<typeof setTimeout>[] = []
      for (const ev of plan.events) {
        const tId = setTimeout(() => {
          if (auditionIdRef.current !== key) return
          if (ev.kind === 'melody') {
            audio.noteWith(ev.timbre, ev.midi, audio.now() + 0.01, ev.durSec, undefined, 0.78)
          } else {
            previewPerc(ev.perc, ev.accent)
          }
        }, ev.atMs)
        timers.push(tId)
      }
      const endId = setTimeout(() => {
        if (auditionIdRef.current === key) {
          auditionIdRef.current = null
          setPlayingKey(null)
          timersRef.current = []
        }
      }, plan.totalMs)
      timers.push(endId)
      timersRef.current = timers
    },
    [stopAudition],
  )

  const needle = query.trim().toLowerCase()

  useEffect(() => {
    if (renamingId) {
      renameInputRef.current?.focus()
      renameInputRef.current?.select()
    }
  }, [renamingId])

  const commitCardRename = (id: string) => {
    const trimmed = renameDraft.trim()
    setRenamingId(null)
    if (!trimmed) return
    renameScore(id, trimmed)
  }

  const userEntries = useMemo(() => {
    const sorted =
      sortBy === 'az'
        ? [...lib.items].sort((a, b) =>
            (a.title || 'Bài hát mới').localeCompare(b.title || 'Bài hát mới', 'vi'),
          )
        : byNewest(lib.items)
    return sorted.map((item) => ({
      item,
      score: peekScore(item.id),
    }))
  }, [lib.items, sortBy])

  const filteredMine = useMemo(() => {
    return userEntries.filter(({ item, score }) => {
      if (needle && !(item.title || 'Bài hát mới').toLowerCase().includes(needle)) return false
      if (filter === 'rhythm') return score !== null && isRhythmOnly(score)
      return true
    })
  }, [userEntries, needle, filter])

  const filteredExamples = useMemo(() => {
    return EXAMPLES.filter((ex) => {
      if (
        needle &&
        !ex.title.toLowerCase().includes(needle) &&
        !ex.credit.toLowerCase().includes(needle)
      ) {
        return false
      }
      if (filter === 'rhythm') return isRhythmOnly(ex.score)
      return true
    })
  }, [needle, filter])

  const rhythmTotal = useMemo(() => {
    const mineRhythm = userEntries.filter((e) => e.score !== null && isRhythmOnly(e.score)).length
    const exRhythm = EXAMPLES.filter((ex) => isRhythmOnly(ex.score)).length
    return mineRhythm + exRhythm
  }, [userEntries])

  const filterChips: { id: LibraryFilter; label: string; icon: IconName; count: number }[] = [
    { id: 'all', label: 'Tất cả', icon: 'bo-suu-tap', count: userEntries.length + EXAMPLES.length },
    { id: 'mine', label: 'Bài của bạn', icon: 'bai-hat', count: userEntries.length },
    { id: 'examples', label: 'Bài mẫu', icon: 'sao', count: EXAMPLES.length },
    { id: 'rhythm', label: 'Tiết tấu', icon: 'trong', count: rhythmTotal },
  ]

  const showMineSection =
    filter === 'all' || filter === 'mine' || (filter === 'rhythm' && filteredMine.length > 0)
  const showExamplesSection = filter === 'all' || filter === 'examples' || filter === 'rhythm'
  const showAddCard = !needle && (filter === 'all' || filter === 'mine')

  const handleCreateNew = () => {
    stopAudition()
    createScore('lop1')
    onOpened?.()
  }

  return (
    <div className="lv-stage">
      {/* Unobtrusive illustrated watercolour music-garden atmosphere (static/GPU-only, 100% offline) */}
      <div className="lv-ambient-bg" aria-hidden="true">
        <div className="lv-ambient-glow" />
        <svg
          className="lv-ambient-waves"
          viewBox="0 0 1440 300"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
        >
          <path
            d="M-30 96 C 220 26, 480 154, 760 88 C 1020 28, 1240 124, 1470 58"
            fill="none"
            stroke="#f59e0b"
            strokeWidth="2.2"
            strokeDasharray="6 9"
            strokeLinecap="round"
            opacity="0.34"
          />
          <path
            d="M-30 118 C 220 48, 480 176, 760 110 C 1020 50, 1240 146, 1470 80"
            fill="none"
            stroke="#0ea5e9"
            strokeWidth="1.9"
            strokeDasharray="5 10"
            strokeLinecap="round"
            opacity="0.28"
          />
          <path
            d="M-30 140 C 220 70, 480 198, 760 132 C 1020 72, 1240 168, 1470 102"
            fill="none"
            stroke="#10b981"
            strokeWidth="1.7"
            strokeDasharray="4 11"
            strokeLinecap="round"
            opacity="0.24"
          />
        </svg>

        <img
          src={ART.corners.tl}
          alt=""
          className="lv-ambient-corner lv-ambient-corner-tl"
          draggable={false}
        />
        <img
          src={ART.corners.tr}
          alt=""
          className="lv-ambient-corner lv-ambient-corner-tr"
          draggable={false}
        />
        <img
          src={ART.corners.bl}
          alt=""
          className="lv-ambient-corner lv-ambient-corner-bl"
          draggable={false}
        />
        <img
          src={ART.corners.br}
          alt=""
          className="lv-ambient-corner lv-ambient-corner-br"
          draggable={false}
        />

        <img
          src={ART.stickers.rainbow}
          alt=""
          className="lv-ambient-sticker lv-ambient-rainbow"
          draggable={false}
        />
        <img
          src={ART.stickers.sun}
          alt=""
          className="lv-ambient-sticker lv-ambient-sun"
          draggable={false}
        />
        <img
          src={ART.stickers.butterfly}
          alt=""
          className="lv-ambient-sticker lv-ambient-butterfly"
          draggable={false}
        />
        <img
          src={ART.stickers.bird}
          alt=""
          className="lv-ambient-sticker lv-ambient-bird"
          draggable={false}
        />
        <img
          src={ART.stickers.note}
          alt=""
          className="lv-ambient-sticker lv-ambient-notes"
          draggable={false}
        />
      </div>

      <div className="lv-inner">
        <header className="lv-hero">
          <div className="lv-hero-decor" aria-hidden="true">
            <span className="lv-hero-float lv-hero-float-1">
              <HeroNoteSvg color="#f59e0b" size={26} variant="beamed" />
            </span>
            <span className="lv-hero-float lv-hero-float-2">
              <HeroNoteSvg color="#0ea5e9" size={22} variant="eighth" />
            </span>
            <span className="lv-hero-float lv-hero-float-3">
              <SparkleSvg color="#10b981" size={18} />
            </span>
            <span className="lv-hero-float lv-hero-float-4">
              <SparkleSvg color="#f97316" size={14} />
            </span>
          </div>

          <div className="lv-hero-brand">
            <div className="lv-logo-frame">
              <img className="lv-logo-img" src={logo128} alt="" width={52} height={52} />
            </div>
            <div className="lv-hero-copy">
              <div className="lv-title-row">
                <h1 className="lv-title">Thư viện Vở Nhạc</h1>
                <span className="lv-title-note" aria-hidden="true">
                  <HeroNoteSvg color="#ea580c" size={24} variant="beamed" />
                </span>
              </div>
              <p className="lv-school-pill">
                <SparkleSvg color="#d97706" size={14} />
                <span>Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy</span>
              </p>
            </div>
          </div>

          <div className="lv-hero-acts">
            <label className="lv-search">
              <Icon name="tim-kiem" size={18} />
              <input
                type="search"
                placeholder="Tìm bài hát…"
                aria-label="Tìm bài hát"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
              {query && (
                <button
                  type="button"
                  className="lv-search-clear"
                  aria-label="Xoá từ khoá tìm kiếm"
                  onClick={() => setQuery('')}
                >
                  <Icon name="dong" size={14} />
                </button>
              )}
            </label>

            <button type="button" className="lv-btn lv-btn-primary" onClick={handleCreateNew}>
              <Icon name="them" size={18} tone="on-dark" />
              <span>Bài mới</span>
            </button>

            <button
              type="button"
              className="lv-btn lv-btn-secondary"
              onClick={() => fileRef.current?.click()}
            >
              <Icon name="tai-len" size={18} />
              <span>Mở tệp</span>
            </button>

            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0]
                e.target.value = ''
                if (f) {
                  stopAudition()
                  void importFile(f).then((ok) => {
                    if (ok) onOpened?.()
                  })
                }
              }}
            />
          </div>
        </header>

        <nav className="lv-filters" aria-label="Lọc danh sách bài nhạc">
          {filterChips.map((chip) => {
            const active = filter === chip.id
            return (
              <button
                key={chip.id}
                type="button"
                className="lv-filter-chip"
                data-filter={chip.id}
                aria-pressed={active}
                onClick={() => setFilter(chip.id)}
              >
                <Icon name={chip.icon} size={17} tone={active ? 'on-dark' : 'ink'} />
                <span>{chip.label}</span>
                <span className="lv-filter-count">{chip.count}</span>
              </button>
            )
          })}
        </nav>

        {showMineSection && (
          <section className="lv-sec" aria-label="Bài của bạn">
            <div className="lv-sec-head">
              <span className="lv-sec-dot lv-sec-dot-mine" aria-hidden="true">
                <Icon name="bai-hat" size={16} tone="on-dark" />
              </span>
              <h2 className="lv-sec-title">Bài của bạn ({filteredMine.length})</h2>
              {filteredMine.length > 1 && (
                <div className="lv-sort-seg" role="radiogroup" aria-label="Sắp xếp bài của bạn">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={sortBy === 'newest'}
                    className="lv-sort-btn"
                    onClick={() => setSortBy('newest')}
                  >
                    Mới nhất
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={sortBy === 'az'}
                    className="lv-sort-btn"
                    onClick={() => setSortBy('az')}
                  >
                    Tên A–Z
                  </button>
                </div>
              )}
            </div>

            {filteredMine.length === 0 && !showAddCard ? (
              <div className="lv-empty-note">
                <span>Không tìm thấy bài hát phù hợp trong “Bài của bạn”.</span>
                {needle && (
                  <button type="button" className="lv-empty-reset" onClick={() => setQuery('')}>
                    Xem tất cả
                  </button>
                )}
              </div>
            ) : (
              <div className="lv-grid">
                {filteredMine.map(({ item, score }, idx) => {
                  const broken = score === null
                  const isOpen = item.id === openId
                  const title = item.title || 'Bài hát mới'
                  const tint = CARD_TINTS[idx % CARD_TINTS.length] as CardTint
                  const auditionKey = `mine:${item.id}`
                  const isPlaying = playingKey === auditionKey
                  const canAudition = hasAuditionableContent(score)
                  const rhythmOnly = score !== null && isRhythmOnly(score)
                  const wmColor = TINT_CONTOUR[tint].watermark

                  return (
                    <article
                      key={item.id}
                      className="lv-card lib-item"
                      data-tint={broken ? 'broken' : tint}
                      data-open={isOpen ? 'true' : undefined}
                      data-broken={broken ? 'true' : undefined}
                      data-auditioning={isPlaying ? 'true' : undefined}
                    >
                      <div className="lv-card-top">
                        <button
                          type="button"
                          className="lv-card-main lib-open"
                          disabled={broken}
                          onClick={() => {
                            stopAudition()
                            openScore(item.id)
                            onOpened?.()
                          }}
                        >
                          <div className="lv-preview">
                            {rhythmOnly ? (
                              <DrumWatermarkSvg color={wmColor} />
                            ) : (
                              <TrebleWatermarkSvg color={wmColor} />
                            )}
                            <MelodyContour score={score} tint={tint} playing={isPlaying} />
                            {isOpen && <span className="lv-badge lv-open-badge">Đang mở</span>}
                            {!isOpen && rhythmOnly && (
                              <span className="lv-badge lv-rhythm-badge">Tiết tấu</span>
                            )}
                          </div>

                          <div className="lv-card-body">
                            <span className="lv-card-title lib-title">{title}</span>
                            <div className="lv-meta-row">
                              {score ? (
                                <>
                                  <span className="lv-meta-pill">
                                    Nhịp {score.timeSig} · {barCount(score)} ô
                                    {listMusicPages(score).length > 1
                                      ? ` · ${listMusicPages(score).length} trang nhạc`
                                      : ''}
                                    {score.bookPages.length > 0
                                      ? ` · ${score.bookPages.length} trang vẽ`
                                      : ''}
                                  </span>
                                  <span className="lv-inst-icons" aria-hidden="true">
                                    {(!rhythmOnly || score.rhythm.length === 0) &&
                                      (!score.hideMelodyBadge ||
                                        Boolean(
                                          score.lineInstruments?.some((x) => x !== null),
                                        )) && (
                                        <span className="lv-inst-chip">
                                          <InstrumentArt
                                            id={
                                              score.lineInstruments?.find(
                                                (x): x is MelodyInstrument => x !== null,
                                              ) ?? score.melody.instrument
                                            }
                                            size={18}
                                          />
                                        </span>
                                      )}
                                    {score.extraMelodies.map((em) => (
                                      <span key={em.id} className="lv-inst-chip">
                                        <InstrumentArt id={em.instrument} size={18} />
                                      </span>
                                    ))}
                                    {score.rhythm.map((r) => (
                                      <span key={r.id} className="lv-inst-chip">
                                        <InstrumentArt id={r.instrument} size={18} />
                                      </span>
                                    ))}
                                  </span>
                                </>
                              ) : (
                                <span className="lv-meta-pill lv-meta-broken">
                                  Tệp cũ / không đọc được
                                </span>
                              )}
                            </div>
                          </div>
                        </button>

                        {score && canAudition && (
                          <button
                            type="button"
                            className="lv-audition-btn"
                            data-playing={isPlaying ? 'true' : undefined}
                            aria-label={isPlaying ? `Dừng nghe thử ${title}` : `Nghe thử ${title}`}
                            onClick={(e) => {
                              e.stopPropagation()
                              toggleAudition(auditionKey, score)
                            }}
                          >
                            <AuditionGlyph playing={isPlaying} />
                            <span>{isPlaying ? 'Dừng' : 'Nghe thử'}</span>
                          </button>
                        )}
                      </div>

                      {renamingId === item.id && (
                        <div className="lv-rename-row">
                          <input
                            ref={renameInputRef}
                            type="text"
                            className="lv-rename-input"
                            aria-label="Tên bài mới"
                            maxLength={80}
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault()
                                commitCardRename(item.id)
                              } else if (e.key === 'Escape') {
                                e.preventDefault()
                                setRenamingId(null)
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="lv-rename-save"
                            onClick={() => commitCardRename(item.id)}
                          >
                            Lưu tên
                          </button>
                        </div>
                      )}

                      <div className="lv-card-foot">
                        {broken ? (
                          <button
                            type="button"
                            className="lv-foot-btn"
                            aria-label="Tải tệp gốc"
                            onClick={() => exportStored(item.id, title)}
                          >
                            <Icon name="tai-xuong" size={16} />
                            <span>Tải tệp gốc</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="lv-foot-btn lv-foot-open"
                              onClick={() => {
                                stopAudition()
                                openScore(item.id)
                                onOpened?.()
                              }}
                            >
                              Mở
                            </button>
                            <button
                              type="button"
                              className="lv-foot-btn"
                              data-lib-rename={item.id}
                              aria-label="Đổi tên"
                              title={`Đổi tên bài "${title}"`}
                              onClick={() => {
                                setRenamingId(item.id)
                                setRenameDraft(title)
                              }}
                            >
                              <Icon name="sua" size={15} />
                              <span>Đổi tên</span>
                            </button>
                            <button
                              type="button"
                              className="lv-foot-btn lv-foot-icon-only"
                              aria-label="Sao chép"
                              title="Nhân bản bài nhạc"
                              onClick={() => {
                                stopAudition()
                                duplicateScore(item.id)
                                onOpened?.()
                              }}
                            >
                              <Icon name="sao-chep" size={16} />
                            </button>
                            <button
                              type="button"
                              className="lv-foot-btn lv-foot-icon-only"
                              aria-label={`Tải tệp ${title}`}
                              title="Tải tệp .json về máy"
                              onClick={() => exportStored(item.id, title)}
                            >
                              <Icon name="tai-xuong" size={15} />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="lv-foot-btn lv-foot-danger"
                          aria-label="Xoá"
                          onClick={() => {
                            stopAudition()
                            void deleteScore(item.id)
                          }}
                        >
                          <Icon name="xoa" size={16} />
                        </button>
                      </div>
                    </article>
                  )
                })}

                {showAddCard && (
                  <button
                    type="button"
                    className="lv-add-card"
                    aria-label="Tạo trang nhạc mới"
                    onClick={handleCreateNew}
                  >
                    <span className="lv-add-art" aria-hidden="true">
                      <span className="lv-add-sparkle lv-add-sparkle-1">
                        <HeroNoteSvg color="#f59e0b" size={20} variant="eighth" />
                      </span>
                      <span className="lv-add-circle">
                        <Icon name="them" size={26} tone="on-dark" />
                      </span>
                      <span className="lv-add-sparkle lv-add-sparkle-2">
                        <SparkleSvg color="#10b981" size={16} />
                      </span>
                    </span>
                    <span className="lv-add-label">+ Tạo bài mới</span>
                    <span className="lv-add-sub">Mở trang giấy nhạc trắng để sáng tác</span>
                  </button>
                )}
              </div>
            )}
          </section>
        )}

        {showExamplesSection && (
          <section className="lv-sec" aria-label="Bài mẫu sáng tạo">
            <div className="lv-sec-head">
              <span className="lv-sec-dot lv-sec-dot-examples" aria-hidden="true">
                <Icon name="sao" size={16} tone="on-dark" />
              </span>
              <h2 className="lv-sec-title">Bài mẫu sáng tạo ({filteredExamples.length})</h2>
            </div>

            {filteredExamples.length === 0 ? (
              <div className="lv-empty-note">
                <span>Không tìm thấy bài mẫu nào khớp với “{query.trim()}”.</span>
                <button type="button" className="lv-empty-reset" onClick={() => setQuery('')}>
                  Xoá tìm kiếm
                </button>
              </div>
            ) : (
              <div className="lv-grid">
                {filteredExamples.map((ex, idx) => {
                  const s = ex.score
                  const isBand = s.extraMelodies.length > 0
                  const rhythmOnly = isRhythmOnly(s)
                  const tint = CARD_TINTS[(idx + 2) % CARD_TINTS.length] as CardTint
                  const auditionKey = `ex:${ex.id}`
                  const isPlaying = playingKey === auditionKey
                  const wmColor = TINT_CONTOUR[tint].watermark

                  return (
                    <article
                      key={ex.id}
                      className="lv-card lv-ex-card ex-card"
                      data-example={ex.id}
                      data-tint={tint}
                      data-auditioning={isPlaying ? 'true' : undefined}
                    >
                      <div className="lv-card-top">
                        <button
                          type="button"
                          className="lv-card-main"
                          onClick={() => {
                            stopAudition()
                            openExample(ex.id)
                            onOpened?.()
                          }}
                        >
                          <div className="lv-preview">
                            {rhythmOnly ? (
                              <DrumWatermarkSvg color={wmColor} />
                            ) : (
                              <TrebleWatermarkSvg color={wmColor} />
                            )}
                            <MelodyContour score={s} tint={tint} playing={isPlaying} />
                            {isBand && <span className="lv-badge lv-band-badge">Ban nhạc</span>}
                            {!isBand && rhythmOnly && (
                              <span className="lv-badge lv-rhythm-badge">Tiết tấu</span>
                            )}
                          </div>
                          <div className="lv-card-body">
                            <span className="lv-card-title ex-title">{ex.title}</span>
                            <div className="lv-meta-row">
                              <span className="lv-meta-pill">
                                Nhịp {s.timeSig} · {barCount(s)} ô
                              </span>
                              <span className="lv-inst-icons" aria-hidden="true">
                                {s.melody.bars.some((b) => b.length > 0) && (
                                  <span className="lv-inst-chip">
                                    <InstrumentArt id={s.melody.instrument} size={18} />
                                  </span>
                                )}
                                {s.extraMelodies.map((em) => (
                                  <span key={em.id} className="lv-inst-chip">
                                    <InstrumentArt id={em.instrument} size={18} />
                                  </span>
                                ))}
                                {s.rhythm.map((r) => (
                                  <span key={r.id} className="lv-inst-chip">
                                    <InstrumentArt id={r.instrument} size={18} />
                                  </span>
                                ))}
                              </span>
                            </div>
                          </div>
                        </button>

                        <button
                          type="button"
                          className="lv-audition-btn"
                          data-playing={isPlaying ? 'true' : undefined}
                          aria-label={
                            isPlaying ? `Dừng nghe thử ${ex.title}` : `Nghe thử ${ex.title}`
                          }
                          onClick={(e) => {
                            e.stopPropagation()
                            toggleAudition(auditionKey, s)
                          }}
                        >
                          <AuditionGlyph playing={isPlaying} />
                          <span>{isPlaying ? 'Dừng' : 'Nghe thử'}</span>
                        </button>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  )
}
