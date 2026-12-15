import type { MelodyInstrument, PercId, Score } from '@vonhac/contracts'
import {
  barCount,
  barStartTick,
  isRhythmOnly,
  listMusicPages,
  noteColor,
  soundingMidi,
} from '@vonhac/core'
import { Play, Sparkles, Square } from 'lucide-react'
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

const COVER_POOL = [
  ART.v10Covers.meadow,
  ART.v10Covers.festival,
  ART.v10Covers.ocean,
  ART.v10Covers.stars,
] as const

const EXAMPLE_COVERS: Record<string, string> = {
  // Row 1: all 4 distinct Pixar covers (meadow · festival · ocean · stars)
  'hot-cross-buns': ART.v10Covers.meadow,
  'mary-lamb': ART.v10Covers.festival,
  'frere-jacques': ART.v10Covers.ocean,
  'ah-vous-dirai-je': ART.v10Covers.stars,
  // Row 2: shifted cleanly for zero horizontal or vertical duplicates
  'ode-to-joy': ART.v10Covers.stars,
  'tiet-tau-1': ART.v10Covers.meadow,
  'tiet-tau-2': ART.v10Covers.festival,
  'tiet-tau-3': ART.v10Covers.ocean,
  // Row 3: distinct from Row 2 above
  'tiet-tau-4': ART.v10Covers.meadow,
  'mua-lan-le-hoi': ART.v10Covers.festival,
}

/** Pick a cohesive Pixar-storybook songbook cover with zero adjacent duplicates across gallery rows. */
function pickCoverArt(title: string, score: Score | null, idx: number, exampleId?: string): string {
  if (exampleId && EXAMPLE_COVERS[exampleId]) {
    return EXAMPLE_COVERS[exampleId]
  }
  const t = title.toLowerCase()
  if (/biển|sông|mưa|thuyền|cá|nước|sóng|dòng|suối/.test(t)) {
    return ART.v10Covers.ocean
  }
  if (/sao|đêm|trăng|ru|bầu trời|lấp lánh/.test(t)) {
    return ART.v10Covers.stars
  }
  if (/trống|lễ hội|hành khúc|múa lân|rước đèn|vui xuân|tết/.test(t)) {
    return ART.v10Covers.festival
  }
  if (/chim|hoa|nắng|bánh|đồng cỏ|vườn/.test(t)) {
    return ART.v10Covers.meadow
  }
  if (score !== null && isRhythmOnly(score)) {
    return idx % 2 === 0 ? ART.v10Covers.festival : ART.v10Covers.ocean
  }
  return COVER_POOL[idx % COVER_POOL.length] ?? ART.v10Covers.meadow
}

/** Crisp Lucide play / stop + animated equalizer bars for the 1-click audition pill. */
function AuditionGlyph({ playing }: { playing: boolean }) {
  if (playing) {
    return (
      <span className="lv-audition-glyph" aria-hidden="true">
        <Square size={9} fill="currentColor" strokeWidth={0} />
        <span className="lv-wave-bars">
          <span className="lv-wave-bar lv-wave-bar-1" />
          <span className="lv-wave-bar lv-wave-bar-2" />
          <span className="lv-wave-bar lv-wave-bar-3" />
        </span>
      </span>
    )
  }
  return (
    <Play
      size={11}
      fill="currentColor"
      strokeWidth={0}
      className="lv-play-tri"
      aria-hidden="true"
    />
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
      {/* Lush Semi-3D Musical Flower Garden Flanks filling left & right margins on wide screens */}
      <div className="lv-garden-flanks" aria-hidden="true">
        <div
          className="lv-garden-flank lv-garden-flank-left"
          style={{ backgroundImage: `url(${ART.v17GardenLeft})` }}
        >
          <img
            src={ART.stickers.butterfly}
            alt=""
            width={44}
            height={38}
            className="lv-garden-butterfly"
            decoding="async"
          />
        </div>
        <div
          className="lv-garden-flank lv-garden-flank-right"
          style={{ backgroundImage: `url(${ART.v17GardenRight})` }}
        >
          <img
            src={ART.stickers.bee}
            alt=""
            width={38}
            height={38}
            className="lv-garden-bee"
            decoding="async"
          />
        </div>
      </div>

      <div className="lv-inner">
        <header className="lv-hero">
          <div className="lv-hero-brand">
            <img
              className="lv-mascot-3d"
              src={ART.v10MascotNote}
              alt=""
              width={78}
              height={78}
              draggable={false}
            />
            <div className="lv-logo-frame">
              <img className="lv-logo-img" src={logo128} alt="" width={46} height={46} />
            </div>
            <div className="lv-hero-copy">
              <div className="lv-title-row">
                <h1 className="lv-title">Thư viện Vở Nhạc</h1>
              </div>
              <p className="lv-school-pill">
                <Sparkles size={13} strokeWidth={2.3} color="#0284c7" aria-hidden="true" />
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
                  const coverSrc = pickCoverArt(title, score, idx)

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
                          <div className="lv-cover-wrap">
                            <div className="lv-cover-stage">
                              <img
                                src={coverSrc}
                                alt=""
                                className="lv-cover-img"
                                draggable={false}
                              />
                              {isOpen && <span className="lv-badge lv-open-badge">Đang mở</span>}
                              {!isOpen && rhythmOnly && (
                                <span className="lv-badge lv-rhythm-badge">Tiết tấu</span>
                              )}
                            </div>
                          </div>

                          <div className="lv-card-body">
                            <span className="lv-card-title lib-title">{title}</span>
                            <div className="lv-contour-pill">
                              <MelodyContour score={score} tint={tint} playing={isPlaying} />
                            </div>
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
                        <Sparkles size={16} strokeWidth={2.2} color="#0ea5e9" />
                      </span>
                      <span className="lv-add-circle">
                        <Icon name="them" size={26} tone="on-dark" />
                      </span>
                      <span className="lv-add-sparkle lv-add-sparkle-2">
                        <Sparkles size={15} strokeWidth={2.2} color="#10b981" />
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
                  const coverSrc = pickCoverArt(ex.title, s, idx, ex.id)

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
                          <div className="lv-cover-wrap">
                            <div className="lv-cover-stage">
                              <img
                                src={coverSrc}
                                alt=""
                                className="lv-cover-img"
                                draggable={false}
                              />
                              {isBand && <span className="lv-badge lv-band-badge">Ban nhạc</span>}
                              {!isBand && rhythmOnly && (
                                <span className="lv-badge lv-rhythm-badge">Tiết tấu</span>
                              )}
                            </div>
                          </div>
                          <div className="lv-card-body">
                            <span className="lv-card-title ex-title">{ex.title}</span>
                            <div className="lv-contour-pill">
                              <MelodyContour score={s} tint={tint} playing={isPlaying} />
                            </div>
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

      {/* Seamless edge-to-edge bottom wildflower meadow strip */}
      <div
        className="lv-garden-bottom"
        style={{ backgroundImage: `url(${ART.v10MeadowFooter})` }}
        aria-hidden="true"
      />
    </div>
  )
}
