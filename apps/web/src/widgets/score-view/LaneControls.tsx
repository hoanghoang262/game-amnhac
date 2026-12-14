import {
  MAX_SCORE_BARS,
  MAX_SCORE_BPM,
  MAX_TRANSPOSE,
  type MelodyInstrument,
  MIN_SCORE_BPM,
  MIN_TRANSPOSE,
  type PercId,
} from '@vonhac/contracts'
import {
  applyBeatPreset,
  BEAT_PRESETS,
  type BeatPresetId,
  barCount,
  hasPickup,
  setBpm,
  setShowHandSigns,
  setShowNoteNames,
  setShowPercIcons,
  setTranspose,
} from '@vonhac/core'
import { useEffect, useRef, useState } from 'react'
import {
  assembleAll,
  commit,
  getEditor,
  type PointerMode,
  setActiveMelody,
  setMuted,
  setPointerMode,
  useEditor,
} from '@/entities/score'
import {
  setLiveBpm,
  setLiveTrack,
  setLoop,
  setPauseByPhrase,
  togglePlay,
  usePlayback,
} from '@/features/playback'
import { previewPerc } from '@/shared/audio'
import { melodyMeta, percMeta } from '@/shared/lib/bandMeta'
import { showToast } from '@/shared/lib/toast'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { Icon, InstrumentArt } from '@/shared/ui'

const QUICK_BEATS: readonly { id: BeatPresetId; label: string }[] = [
  { id: 'vui-tuoi', label: 'Vui tươi' },
  { id: 'hanh-khuc', label: 'Hành khúc' },
  { id: 'trong-hoi', label: 'Múa lân' },
]

/** Custom warm-ink SVG Turtle icon (slow tempo — ZERO OS emoji!). */
function TurtleSvg() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 15c0-4.2 3.2-7 7-7s7 2.8 7 7H5z" fill="currentColor" fillOpacity={0.14} />
      <path d="M19 14c1.3 0 2.5-.6 2.8-1.6.2-.8-.4-1.6-1.3-1.6-.9 0-1.5.7-1.5 1.4" />
      <path d="M7.5 15v2.5M16.5 15v2.5M3.2 14.5L5 15" />
    </svg>
  )
}

/** Custom warm-ink SVG Rabbit icon (fast tempo — ZERO OS emoji!). */
function RabbitSvg() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={18}
      height={18}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9.5 10.5L7.5 4.2c-.3-1 .9-1.7 1.6-.9l3 4.5" />
      <path d="M13 9.8l1.2-5.4c.2-1 1.5-1.1 1.7-.1l.6 5.6" />
      <path
        d="M6.2 17.5c0-3.3 2.5-5.8 6-5.8 3.2 0 5.5 2 5.5 4.6 0 1.4-.9 2.2-2.2 2.2H7.6c-.8 0-1.4-.4-1.4-1z"
        fill="currentColor"
        fillOpacity={0.14}
      />
      <circle cx={15.2} cy={14.4} r={0.8} fill="currentColor" stroke="none" />
      <circle cx={5.2} cy={16.5} r={1.3} />
    </svg>
  )
}

/** Custom SVG icon for "Dừng từng câu" (phrase pause marker — ZERO OS emoji!). */
function PhrasePauseSvg() {
  return (
    <svg
      viewBox="0 0 20 20"
      width={16}
      height={16}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 5.5h5.5M3 10h5.5M3 14.5h4" />
      <rect x="11.5" y="4.5" width="2.2" height="11" rx="1" fill="currentColor" stroke="none" />
      <rect x="15.3" y="4.5" width="2.2" height="11" rx="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Crisp SVG Kodály hand-sign icon (ZERO OS emoji!). */
function KodalyHandBtnSvg() {
  return (
    <svg
      viewBox="0 0 20 20"
      width={16}
      height={16}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d="M6.2 11.2V5.4a1.1 1.1 0 0 1 2.2 0v4.1M8.4 9.5V4.2a1.1 1.1 0 0 1 2.2 0v5.3M10.6 9.5V5a1.1 1.1 0 0 1 2.2 0v4.9M12.8 9.9V6.8a1.1 1.1 0 0 1 2.2 0v5.2c0 3.1-2 5-4.9 5H8.8c-2.2 0-3.8-1.2-4.6-3.2l-1-2.3a1.05 1.05 0 0 1 1.7-1.1l1.3 1.3"
        fill="currentColor"
        fillOpacity={0.14}
      />
    </svg>
  )
}

/** Crisp SVG note-pen icon for Viết nốt pointer mode. */
function WriteModeSvg() {
  return (
    <svg
      viewBox="0 0 20 20"
      width={15}
      height={15}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12.5 3.5v9.2" />
      <path d="M12.5 3.5l4 1.2v2.4l-4-1.2" fill="currentColor" fillOpacity={0.2} />
      <ellipse
        cx="9.5"
        cy="13.8"
        rx="3.2"
        ry="2.3"
        transform="rotate(-22 9.5 13.8)"
        fill="currentColor"
      />
    </svg>
  )
}

/** Crisp SVG pointer-arrow icon for Chọn pointer mode. */
function SelectModeSvg() {
  return (
    <svg
      viewBox="0 0 20 20"
      width={15}
      height={15}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 3.2l10.2 6.8-4.7 1.1-2.2 4.7L5 3.2z" fill="currentColor" fillOpacity={0.18} />
    </svg>
  )
}

/** Crisp SVG open-hand icon for Di chuyển (pan) pointer mode. */
function HandModeSvg() {
  return (
    <svg
      viewBox="0 0 20 20"
      width={15}
      height={15}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M7.5 10.5V5.2a1 1 0 0 1 2 0v4.3M9.5 9.5V4.2a1 1 0 0 1 2 0v5.3M11.5 9.5V5a1 1 0 0 1 2 0v5.2M13.5 10.2V7.2a1 1 0 0 1 2 0v4.8c0 3-2 5-4.8 5H9.6c-2.2 0-3.7-1.3-4.6-3.4l-1.2-2.6a1 1 0 0 1 1.7-1l2 2.2" />
    </svg>
  )
}

const POINTER_MODES: readonly {
  id: PointerMode
  label: string
  ariaLabel: string
  title: string
}[] = [
  { id: 'write', label: 'Viết', ariaLabel: 'Viết nốt', title: 'Viết nốt lên khuông' },
  { id: 'select', label: 'Chọn', ariaLabel: 'Chọn', title: 'Chọn & chỉnh nốt (không viết nhầm)' },
  { id: 'hand', label: 'Kéo', ariaLabel: 'Kéo cuộn', title: 'Bàn tay kéo cuộn trang nhạc' },
]

/**
 * V9.5 Streamlined Textbook Sheet Header:
 * - Left: Glossy 3D red Phát/Dừng button, Phát từng câu toggle, wider non-wrapping `Nhịp & Đệm ▾`
 *   teacher popover (Tempo, single-line switches for Lặp lại / Gõ nhịp đều / Đếm 1-2 vào nhịp /
 *   Tên nốt Đô Rê Mi / Kí hiệu bàn tay / Hình nhạc cụ gõ, Đổi giọng -6..+6, Nhạc đệm).
 * - Right: 1-click `Kí hiệu tay` (SGK p.22 Kodály hand signs), labeled 3-mode Pointer Switcher
 *   (`Viết · Chọn · Kéo`), and `+ Câu mới`.
 */
export function PaperHeader({ onAppendPhrase }: { onAppendPhrase: () => void }) {
  const score = useEditor((s) => s.score)
  const assembly = useEditor((s) => s.assembly)
  const pointerMode = useEditor((s) => s.pointerMode)
  const playing = usePlayback((p) => p.playing)
  const loop = usePlayback((p) => p.loop)
  const pauseByPhrase = usePlayback((p) => p.pauseByPhrase)
  const phraseIndex = usePlayback((p) => p.phraseIndex)
  const pausedAfterPhrase = usePlayback((p) => p.pausedAfterPhrase)
  const prefs = usePrefs()

  const [tuneOpen, setTuneOpen] = useState(false)
  const [activeBeatId, setActiveBeatId] = useState<BeatPresetId | null>(null)
  const wrapRef = useRef<HTMLDivElement>(null)

  const pickup = hasPickup(score)
  const normalBars = Math.max(1, barCount(score) - (pickup ? 1 : 0))

  const effectiveBeatId = score.rhythm.length === 0 ? null : activeBeatId
  const activeBeatLabel = QUICK_BEATS.find((b) => b.id === effectiveBeatId)?.label ?? null

  useEffect(() => {
    if (pauseByPhrase && pausedAfterPhrase !== null && !playing) {
      showToast(`Hết Câu ${pausedAfterPhrase + 1} · bấm Phát để nghe Câu ${phraseIndex + 1}`, 2800)
    }
  }, [pauseByPhrase, pausedAfterPhrase, phraseIndex, playing])

  useEffect(() => {
    if (!tuneOpen) return
    const close = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setTuneOpen(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTuneOpen(false)
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', esc)
    }
  }, [tuneOpen])

  const onTempo = (nextBpm: number) => {
    commit(setBpm(getEditor().score, nextBpm), { history: false })
    setLiveBpm(nextBpm)
  }

  const handleSelectBeat = (id: BeatPresetId | null) => {
    if (id === null) {
      const cur = getEditor().score
      if (cur.rhythm.length > 0) {
        commit({ ...cur, rhythm: [] })
      }
      setActiveBeatId(null)
      showToast('Đã tắt nhạc đệm', 1500)
      return
    }
    const preset = BEAT_PRESETS.find((p) => p.id === id)
    if (!preset) return
    if (!getEditor().assembly.hasStaff) assembleAll()
    commit(applyBeatPreset(getEditor().score, id))
    setActiveBeatId(id)
    previewPerc(preset.icon, true)
    const label = QUICK_BEATS.find((b) => b.id === id)?.label ?? preset.name
    showToast(`Nhạc đệm: ${label}!`, 1800)
  }

  const waitingNextPhrase = !playing && pauseByPhrase && pausedAfterPhrase !== null
  const playLabel = playing ? 'Dừng' : waitingNextPhrase ? `Câu ${phraseIndex + 1}` : 'Phát'
  const showHands = Boolean(score.showHandSigns)
  const showPercIcons = score.showPercIcons !== false

  return (
    <div
      ref={wrapRef}
      className="sv-util-bar sv-v8-header"
      role="region"
      aria-label="Thanh điều khiển bản nhạc"
    >
      <div className="sv-util-left">
        <button
          type="button"
          className="sv-play-btn play-btn"
          data-playing={playing ? 'true' : 'false'}
          data-next-phrase={waitingNextPhrase ? 'true' : undefined}
          aria-label={playing ? 'Dừng' : 'Phát'}
          title={
            playing
              ? 'Dừng (Space)'
              : waitingNextPhrase
                ? `Phát tiếp Câu ${phraseIndex + 1} (Space)`
                : 'Phát nhạc (Space)'
          }
          onClick={togglePlay}
        >
          <Icon name={playing ? 'dung' : 'phat'} size={18} />
          <span>{playLabel}</span>
        </button>

        <button
          type="button"
          className="sv-top-pill sv-phrase-pill"
          aria-pressed={pauseByPhrase}
          aria-label="Dừng từng câu"
          title="Phát từng câu — tự động dừng sau mỗi câu để giáo viên giảng bài"
          onClick={() => setPauseByPhrase(!pauseByPhrase)}
        >
          <PhrasePauseSvg />
          <span className="sv-pill-text">Phát từng câu</span>
        </button>

        <div className="sv-tune-wrap">
          <button
            type="button"
            className="sv-top-pill sv-tune-btn"
            aria-expanded={tuneOpen}
            aria-label={`Nhịp và đệm · Tốc độ ${score.bpm}`}
            data-beat-on={activeBeatLabel ? 'true' : undefined}
            title="Chỉnh tốc độ, gõ nhịp, kí hiệu giảng dạy, đổi giọng và nhạc đệm"
            onClick={() => setTuneOpen((o) => !o)}
          >
            {activeBeatLabel && <span className="sv-beat-dot" aria-hidden="true" />}
            <span className="sv-tune-bpm">Nhịp &amp; Đệm · {score.bpm}</span>
            {activeBeatLabel && <span className="sv-tune-beat-tag">· {activeBeatLabel}</span>}
            <span className="sv-meta-caret" aria-hidden="true">
              ▾
            </span>
          </button>

          {tuneOpen && (
            <div
              className="sv-popover sv-tune-pop"
              role="dialog"
              aria-label="Nhịp, giọng và nhạc đệm"
            >
              <div className="sv-pop-sec">
                <div className="sv-tune-row-head">
                  <span className="sv-pop-label">Tốc độ</span>
                  <span className="sv-bpm-badge">{score.bpm} BPM</span>
                </div>
                <div className="sv-tune-slider-row">
                  <span className="sv-tempo-icon" aria-hidden="true">
                    <TurtleSvg />
                  </span>
                  <input
                    type="range"
                    className="sv-tempo-slider tempo-slider"
                    aria-label="Tốc độ"
                    min={MIN_SCORE_BPM}
                    max={MAX_SCORE_BPM}
                    step={2}
                    value={score.bpm}
                    onChange={(e) => onTempo(Number(e.target.value))}
                  />
                  <span className="sv-tempo-icon" aria-hidden="true">
                    <RabbitSvg />
                  </span>
                </div>
              </div>

              <div className="sv-tune-switch-list">
                <button
                  type="button"
                  className="sv-tune-toggle"
                  aria-label="Lặp lại"
                  aria-pressed={loop}
                  onClick={() => setLoop(!loop)}
                >
                  <span className="sv-tune-toggle-lbl">
                    <Icon name="lap-lai" size={16} />
                    <span>Lặp lại cả bài</span>
                  </span>
                  <span className="sv-tune-state">{loop ? 'Bật' : 'Tắt'}</span>
                </button>

                <button
                  type="button"
                  className="sv-tune-toggle"
                  aria-label="Nhịp máy"
                  aria-pressed={prefs.metronome}
                  onClick={() => setPrefs({ metronome: !prefs.metronome })}
                >
                  <span className="sv-tune-toggle-lbl">
                    <Icon name="nhip-may" size={16} />
                    <span>Gõ nhịp đều</span>
                  </span>
                  <span className="sv-tune-state">{prefs.metronome ? 'Bật' : 'Tắt'}</span>
                </button>

                <button
                  type="button"
                  className="sv-tune-toggle"
                  aria-label="Đếm 1-2 vào nhịp"
                  aria-pressed={prefs.countIn}
                  onClick={() => setPrefs({ countIn: !prefs.countIn })}
                >
                  <span className="sv-tune-toggle-lbl">
                    <span>Đếm 1-2 vào nhịp</span>
                  </span>
                  <span className="sv-tune-state">{prefs.countIn ? 'Bật' : 'Tắt'}</span>
                </button>

                <button
                  type="button"
                  className="sv-tune-toggle"
                  aria-label="Tên nốt Đô Rê Mi"
                  aria-pressed={score.showNoteNames}
                  onClick={() => commit(setShowNoteNames(getEditor().score, !score.showNoteNames))}
                >
                  <span className="sv-tune-toggle-lbl">
                    <span>Tên nốt Đô Rê Mi</span>
                  </span>
                  <span className="sv-tune-state">{score.showNoteNames ? 'Bật' : 'Tắt'}</span>
                </button>

                <button
                  type="button"
                  className="sv-tune-toggle"
                  aria-label="Kí hiệu bàn tay"
                  aria-pressed={showHands}
                  onClick={() => commit(setShowHandSigns(getEditor().score, !showHands))}
                >
                  <span className="sv-tune-toggle-lbl">
                    <KodalyHandBtnSvg />
                    <span>Kí hiệu bàn tay (SGK)</span>
                  </span>
                  <span className="sv-tune-state">{showHands ? 'Bật' : 'Tắt'}</span>
                </button>

                <button
                  type="button"
                  className="sv-tune-toggle"
                  aria-label="Hình nhạc cụ gõ"
                  aria-pressed={showPercIcons}
                  onClick={() => commit(setShowPercIcons(getEditor().score, !showPercIcons))}
                >
                  <span className="sv-tune-toggle-lbl">
                    <span>Hình nhạc cụ dưới phách</span>
                  </span>
                  <span className="sv-tune-state">{showPercIcons ? 'Bật' : 'Tắt'}</span>
                </button>
              </div>

              <div className="sv-pop-sec">
                <div className="sv-tune-row-head">
                  <span className="sv-pop-label">Đổi giọng (-6..+6)</span>
                  <div className="sv-transpose-ctrl" role="group" aria-label="Đổi giọng">
                    <button
                      type="button"
                      className="sv-step-btn"
                      aria-label="Hạ nửa cung"
                      disabled={score.transpose <= MIN_TRANSPOSE}
                      onClick={() => commit(setTranspose(getEditor().score, score.transpose - 1))}
                    >
                      −
                    </button>
                    <button
                      type="button"
                      className="sv-step-val"
                      title="Bấm để về giọng gốc (0)"
                      onClick={() => commit(setTranspose(getEditor().score, 0))}
                    >
                      {score.transpose > 0 ? `+${score.transpose}` : score.transpose}
                    </button>
                    <button
                      type="button"
                      className="sv-step-btn"
                      aria-label="Tăng nửa cung"
                      disabled={score.transpose >= MAX_TRANSPOSE}
                      onClick={() => commit(setTranspose(getEditor().score, score.transpose + 1))}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <div className="sv-pop-sec">
                <span className="sv-pop-label">Nhạc đệm</span>
                <div className="sv-beat-grid" role="radiogroup" aria-label="Chọn điệu nền">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={effectiveBeatId === null}
                    className="sv-beat-opt"
                    onClick={() => handleSelectBeat(null)}
                  >
                    Tắt
                  </button>
                  {QUICK_BEATS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      role="radio"
                      aria-checked={effectiveBeatId === b.id}
                      className="sv-beat-opt"
                      onClick={() => handleSelectBeat(b.id)}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="sv-util-right">
        {assembly.hasStaff && (
          <button
            type="button"
            className="sv-top-pill sv-handsign-pill"
            aria-pressed={showHands}
            aria-label="Kí hiệu bàn tay"
            title="Bật/tắt kí hiệu bàn tay Đô Rê Mi Pha Son La Si dưới từng nốt nhạc (chuẩn SGK Âm nhạc)"
            onClick={() => {
              const next = !showHands
              commit(setShowHandSigns(getEditor().score, next))
              showToast(next ? 'Đã bật Kí hiệu bàn tay!' : 'Đã ẩn Kí hiệu bàn tay', 1500)
            }}
          >
            <KodalyHandBtnSvg />
            <span className="sv-pill-text">Kí hiệu tay</span>
          </button>
        )}

        <div className="sv-cursor-seg" role="radiogroup" aria-label="Chế độ chuột">
          {POINTER_MODES.map((pm) => {
            const active = pointerMode === pm.id
            return (
              <button
                key={pm.id}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={pm.ariaLabel}
                title={pm.title}
                className="sv-cursor-btn"
                data-pointer-mode={pm.id}
                onClick={() => setPointerMode(pm.id)}
              >
                {pm.id === 'write' ? (
                  <WriteModeSvg />
                ) : pm.id === 'select' ? (
                  <SelectModeSvg />
                ) : (
                  <HandModeSvg />
                )}
                <span className="sv-cursor-lbl">{pm.label}</span>
              </button>
            )
          })}
        </div>

        {assembly.hasStaff && (
          <button
            type="button"
            className="sv-top-pill sv-add-phrase-btn"
            disabled={normalBars >= MAX_SCORE_BARS}
            title="Thêm 1 câu nhạc mới (4 ô nhịp)"
            onClick={onAppendPhrase}
          >
            <span>+ Câu mới</span>
          </button>
        )}
      </div>
    </div>
  )
}

export interface LaneBadgeItem {
  key: string
  sysIndex: number
  id: string
  kind: 'melody' | 'rhythm'
  instrument: MelodyInstrument | PercId
  topPx: number
  heightPx: number
  isPrimary: boolean
  /** True when this line is currently unassigned and showing a magnetic drop socket during drag. */
  unassigned?: boolean
  /** True when this badge has a 1-click `×` button to unassign or remove the lane. */
  removable?: boolean
}

/**
 * Per-Line Left Instrument Identity Cards & Magnetic Drop Sockets:
 * - Supports per-line melodic instrument assignment (`lineInstruments[sysIndex]`)
 * - 1-tap active writing lane switch + 1-tap quick mute + 1-tap `×` remove/unassign.
 */
export function LaneBadgesOverlay({
  items,
  dropHoverKey,
  onRemoveBadge,
}: {
  items: readonly LaneBadgeItem[]
  dropHoverKey?: string | null
  onRemoveBadge?: (item: LaneBadgeItem) => void
}) {
  const score = useEditor((s) => s.score)
  const activeMelodyId = useEditor((s) => s.activeMelodyId)
  const muted = useEditor((s) => s.muted)

  const toggleMute = (id: string) => {
    const next = !muted[id]
    setMuted(id, next)
    setLiveTrack(id, { muted: next })
  }

  return (
    <div className="sv-lane-badges">
      {items.map((item) => {
        const isDropHover = dropHoverKey === item.key || dropHoverKey === item.id
        if (item.unassigned) {
          return (
            <div
              key={item.key}
              className="sv-lane-badge-wrap"
              data-sys-index={item.sysIndex}
              style={{ top: item.topPx, height: item.heightPx }}
            >
              <div
                className="sv-lane-socket"
                data-sys-drop-melody={item.sysIndex}
                data-lane-badge-track={item.id}
                data-lane-kind="melody"
                data-drop-hover={isDropHover ? 'true' : undefined}
              >
                <span className="sv-lane-socket-plus">+</span>
                <span className="sv-lane-socket-lbl">Gắn nhạc cụ</span>
              </div>
            </div>
          )
        }

        const isMel = item.kind === 'melody'
        const melInfo = isMel ? melodyMeta(item.instrument as MelodyInstrument) : null
        const percInfo = !isMel ? percMeta(item.instrument as PercId) : null
        const label = melInfo?.shortName ?? percInfo?.shortName ?? ''
        const accent = melInfo?.accent ?? percInfo?.accent ?? '#c49a52'
        const isActive = isMel && activeMelodyId === item.id && score.extraMelodies.length > 0
        const isMuted = !!muted[item.id]

        return (
          <div
            key={item.key}
            className="sv-lane-badge-wrap"
            data-sys-index={item.sysIndex}
            style={{ top: item.topPx, height: item.heightPx }}
          >
            <div
              className="sv-lane-badge"
              data-track-badge={item.id}
              data-lane-badge-track={item.id}
              data-lane-kind={item.kind}
              data-lane-inst={isMel ? item.instrument : 'perc'}
              data-sys-badge={item.sysIndex}
              data-sys-drop-melody={isMel && item.isPrimary ? item.sysIndex : undefined}
              data-active={isActive ? 'true' : undefined}
              data-muted={isMuted ? 'true' : undefined}
              data-drop-hover={isDropHover ? 'true' : undefined}
            >
              {item.removable && onRemoveBadge && (
                <button
                  type="button"
                  className="sv-lane-remove"
                  aria-label={`Bỏ ${label} ở Câu ${item.sysIndex + 1}`}
                  title={`Bỏ ${label} khỏi dòng này`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onRemoveBadge(item)
                  }}
                >
                  ×
                </button>
              )}
              {isMel ? (
                <button
                  type="button"
                  className="sv-lane-main"
                  aria-label={`Viết cho ${melInfo?.name ?? label}`}
                  aria-pressed={isActive}
                  title={`Nhạc cụ dòng này: ${melInfo?.name ?? label} (thả nhạc cụ khác vào đây để đổi)`}
                  onClick={() => setActiveMelody(item.id)}
                >
                  <InstrumentArt id={item.instrument} size={26} />
                  <span className="sv-lane-name" style={{ color: accent }}>
                    {label}
                  </span>
                </button>
              ) : (
                <div className="sv-lane-main sv-lane-static" title={percInfo?.name ?? label}>
                  <InstrumentArt id={item.instrument} size={22} />
                  <span className="sv-lane-name" style={{ color: accent }}>
                    {label}
                  </span>
                </div>
              )}
              <button
                type="button"
                className="sv-lane-mute"
                aria-label={isMuted ? `Bật tiếng ${label}` : `Tắt tiếng ${label}`}
                aria-pressed={isMuted}
                onClick={() => toggleMute(item.id)}
              >
                <Icon name="am-luong" size={15} />
                {isMuted && <span className="sv-mute-slash" aria-hidden="true" />}
              </button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
