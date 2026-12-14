import { melodyTrackBars, noteColor, noteName } from '@vonhac/core'
import { useCallback, useEffect, useRef, useState } from 'react'
import { getEditor, onEditorFx, subscribeEditor } from '@/entities/score'
import { subscribePlayhead, usePlayback } from '@/features/playback'
import charDrum from '@/shared/assets/brand/char-drum.webp'
import charTeacher from '@/shared/assets/brand/char-teacher.webp'
import { audio, previewPerc } from '@/shared/audio'
import './music-pet.css'

export interface MusicPetProps {
  mode: 'compose' | 'piano'
}

const COMPOSE_TIPS = [
  'Kéo Khuông nhạc, Khóa Son và Nhịp lên giấy trắng để mở đầu bản nhạc nhé!',
  'Chạm vào khuông nhạc để viết nốt cầu vồng Đô Rê Mi Pha Son La Si!',
  'Bật “Dừng từng câu” để tập hát rõ ràng từng câu 4 ô nhịp cùng cả lớp!',
  'Bấm vào tớ mỗi khi em muốn nghe một chuỗi mộc cầm vui tai nhé!',
  'Chấm thêm nốt cao thấp khác nhau để giai điệu thêm rộn ràng!',
] as const

const PIANO_TIPS = [
  'Thử xoay vòng nhạc cụ để đổi tiếng Piano, Mộc cầm, Sáo trúc và Đàn bầu nhé!',
  'Chạm nhiều phím liên tiếp Đô - Mi - Son để tạo hợp âm thật vang!',
  'Thử đánh một câu ngắn rồi quay sang Sáng tác viết lại trên khuông nhạc nào!',
  'Bé Trống con sẵn sàng giữ nhịp cùng em bất cứ lúc nào!',
] as const

const NOTE_SHADE: Record<string, string> = {
  '#e53935': '#991b1b',
  '#fb8c00': '#9a3412',
  '#fdd835': '#a16207',
  '#43a047': '#166534',
  '#00acc1': '#155e75',
  '#1e88e5': '#1e40af',
  '#8e24aa': '#581c87',
}

/** Crisp 4-point sparkle SVG (zero OS emojis). */
function PetSparkleSvg({ size = 14, color = '#f59e0b' }: { size?: number; color?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <path
        d="M12 1.8 C13.2 7.8 16.2 10.8 22.2 12 C16.2 13.2 13.2 16.2 12 22.2 C10.8 16.2 7.8 13.2 1.8 12 C7.8 10.8 10.8 7.8 12 1.8 Z"
        fill={color}
        stroke="#ffffff"
        strokeWidth="1.2"
      />
    </svg>
  )
}

/** Crisp chevron SVG for collapse/expand toggle. */
function ChevronSvg({ collapsed }: { collapsed: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width={15}
      height={15}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {collapsed ? <path d="M12 5 L7 10 L12 15" /> : <path d="M6 8 L10 12 L14 8" />}
    </svg>
  )
}

/** Adorable Anthropomorphic Rainbow Music Note Pet ("Bé Nốt") SVG. */
function BeNotSvg({
  color,
  shade,
  noteLabel,
  happy,
  size = 54,
}: {
  color: string
  shade: string
  noteLabel: string
  happy: boolean
  size?: number
}) {
  return (
    <svg
      viewBox="0 0 88 94"
      width={size}
      height={Math.round(size * (94 / 88))}
      aria-hidden="true"
      focusable="false"
      className="mp-pet-svg"
    >
      <ellipse cx="42" cy="88" rx="20" ry="4.5" fill={shade} opacity="0.2" />
      <ellipse cx="33" cy="80" rx="6.5" ry="4.2" fill={shade} />
      <ellipse cx="51" cy="80" rx="6.5" ry="4.2" fill={shade} />

      <path
        d="M61 52 V14 C61 11 64 10 67 12 C75 17 82 23 78 34 C74 28 69 25 65 24 V52 Z"
        fill={color}
        stroke={shade}
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <path
        d="M64 15 C69 18 73 21 75 26"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.65"
      />

      <path
        className="mp-arm-l"
        d="M17 56 C10 53 7 47 10 42"
        fill="none"
        stroke={shade}
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <circle cx="10" cy="42" r="3.2" fill={color} stroke={shade} strokeWidth="1.6" />
      <path
        className="mp-arm-r"
        d="M65 56 C73 53 76 47 73 42"
        fill="none"
        stroke={shade}
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <circle cx="73" cy="42" r="3.2" fill={color} stroke={shade} strokeWidth="1.6" />

      <ellipse
        cx="41"
        cy="57"
        rx="25.5"
        ry="21.5"
        transform="rotate(-9 41 57)"
        fill={color}
        stroke={shade}
        strokeWidth="2.8"
      />
      <ellipse
        cx="34"
        cy="45"
        rx="11"
        ry="5"
        transform="rotate(-18 34 45)"
        fill="#ffffff"
        opacity="0.38"
      />

      <g className="mp-pet-eyes">
        {happy ? (
          <>
            <path
              d="M29 55 Q33 50 37 55"
              fill="none"
              stroke="#231914"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M45 54 Q49 49 53 54"
              fill="none"
              stroke="#231914"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <circle cx="33" cy="54" r="3.8" fill="#231914" />
            <circle cx="34.2" cy="52.6" r="1.4" fill="#ffffff" />
            <circle cx="49" cy="53" r="3.8" fill="#231914" />
            <circle cx="50.2" cy="51.6" r="1.4" fill="#ffffff" />
          </>
        )}
      </g>

      <ellipse cx="26" cy="60" rx="4.4" ry="2.7" fill="#ff8fa3" opacity="0.72" />
      <ellipse cx="56" cy="59" rx="4.4" ry="2.7" fill="#ff8fa3" opacity="0.72" />

      {happy ? (
        <path
          d="M36 61 Q41 69 47 61 Z"
          fill="#7f1d1d"
          stroke="#231914"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M36 61 Q41.5 67 47 61"
          fill="none"
          stroke="#231914"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      )}

      <rect x="30" y="68" width="22" height="10" rx="5" fill="#ffffff" fillOpacity="0.92" />
      <text
        x="41"
        y="75.5"
        textAnchor="middle"
        fontSize="7.4"
        fontWeight="800"
        fill="#2b221c"
        fontFamily="Quicksand, Be Vietnam Pro, sans-serif"
      >
        {noteLabel}
      </text>
    </svg>
  )
}

/**
 * Interactive Virtual Music Companion Widget (`widgets/music-pet`).
 * - Mounted unobtrusively at bottom-right of Compose & Instruments modes; collapsible to a 46px pill.
 * - ZERO React re-renders per beat during playback (writes `data-beat`, `data-playing`, `data-char` directly to DOM ref).
 * - Reacts to jigsaw assembly pieces, placed notes, playhead beats, and `Dừng từng câu` phrase pauses.
 */
export function MusicPet({ mode }: MusicPetProps) {
  const [collapsed, setCollapsed] = useState(false)
  const [petColor, setPetColor] = useState('#e53935')
  const [noteLabel, setNoteLabel] = useState('Đô')
  const [bubble, setBubble] = useState<string | null>(null)
  const [bubbleSpeaker, setBubbleSpeaker] = useState<'pet' | 'teacher'>('pet')
  const [cheering, setCheering] = useState(false)

  const pausedAfterPhrase = usePlayback((p) => p.pausedAfterPhrase)

  const rootRef = useRef<HTMLDivElement | null>(null)
  const tipIdxRef = useRef(0)
  const bubbleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cheerTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const beatTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const beatCountRef = useRef(0)

  const showBubble = useCallback(
    (text: string, speaker: 'pet' | 'teacher' = 'pet', duration = 3600) => {
      setBubble(text)
      setBubbleSpeaker(speaker)
      if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current)
      bubbleTimerRef.current = setTimeout(() => setBubble(null), duration)
    },
    [],
  )

  const triggerCheer = useCallback(() => {
    setCheering(false)
    if (cheerTimerRef.current) clearTimeout(cheerTimerRef.current)
    requestAnimationFrame(() => {
      setCheering(true)
      cheerTimerRef.current = setTimeout(() => setCheering(false), 680)
    })
  }, [])

  // Clear stale speech bubbles when switching modes; tuck cleanly into pill in Nhạc cụ or narrow viewports
  useEffect(() => {
    setBubble(null)
    if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current)
    const narrow = typeof window !== 'undefined' && window.innerWidth <= 960
    setCollapsed(mode === 'piano' || narrow)
  }, [mode])

  // Cleanup timers on unmount
  useEffect(() => {
    return () => {
      if (bubbleTimerRef.current) clearTimeout(bubbleTimerRef.current)
      if (cheerTimerRef.current) clearTimeout(cheerTimerRef.current)
      if (beatTimerRef.current) clearTimeout(beatTimerRef.current)
    }
  }, [])

  // Subscribe to jigsaw assembly progress in editor store
  useEffect(() => {
    let prev = getEditor().assembly
    return subscribeEditor(() => {
      const next = getEditor().assembly
      if (next === prev) return
      const addedStaff = !prev.hasStaff && next.hasStaff
      const addedClef = !prev.hasClef && next.hasClef
      const addedTimeSig = !prev.hasTimeSig && next.hasTimeSig
      const addedEndBar = !prev.hasEndBar && next.hasEndBar
      prev = next

      if (addedStaff && addedClef && addedTimeSig) {
        triggerCheer()
        showBubble('Sẵn sàng viết nốt cầu vồng rồi!', 'pet', 3400)
      } else if (addedEndBar) {
        triggerCheer()
        showBubble('Vạch kết bài thật sắc nét! Tuyệt vời quá!', 'pet', 3200)
      } else if (addedTimeSig) {
        triggerCheer()
        showBubble('Sẵn sàng viết nốt thôi!', 'pet', 3400)
      } else if (addedClef) {
        triggerCheer()
        showBubble('Khớp Khóa Son rồi! Chọn thêm Nhịp nhé!', 'pet', 3200)
      } else if (addedStaff) {
        triggerCheer()
        showBubble('Khớp khung nhạc rồi! Kéo thêm Khóa Son nào!', 'pet', 3200)
      }
    })
  }, [showBubble, triggerCheer])

  // Subscribe to placed note fx so Bé Nốt takes the placed note's rainbow color + pops!
  useEffect(() => {
    return onEditorFx((fx) => {
      if (fx.kind !== 'placed') return
      const ed = getEditor()
      if (fx.row) {
        triggerCheer()
        showBubble('Nhịp gõ nghe rộn ràng quá!', 'pet', 2400)
        return
      }
      const bars = melodyTrackBars(ed.score, fx.trackId ?? ed.activeMelodyId)
      const ev = bars?.[fx.bar]?.[fx.index]
      if (ev && ev.p !== null) {
        const col = noteColor(ev.p)
        const name = noteName(ev.p, 'solfege')
        if (col) setPetColor(col)
        setNoteLabel(name)
        triggerCheer()
        showBubble(`Nốt ${name} nghe vui quá!`, 'pet', 2400)
      }
    })
  }, [showBubble, triggerCheer])

  // Subscribe to playhead with ZERO setState per note — direct DOM attributes only!
  useEffect(() => {
    return subscribePlayhead((ev) => {
      const el = rootRef.current
      if (!el) return
      if (ev.kind === 'start') {
        beatCountRef.current = 0
        el.dataset.playing = 'true'
        el.dataset.char = 'drum'
        return
      }
      if (ev.kind === 'stop') {
        delete el.dataset.playing
        delete el.dataset.beat
        el.dataset.char = 'teacher'
        if (beatTimerRef.current) clearTimeout(beatTimerRef.current)
        return
      }
      if (ev.kind === 'on') {
        beatCountRef.current += 1
        // Cycle character medallion happily between drummer & teacher every 4 events
        el.dataset.char = beatCountRef.current % 8 < 4 ? 'drum' : 'teacher'
        el.dataset.beat = 'true'
        if (beatTimerRef.current) clearTimeout(beatTimerRef.current)
        beatTimerRef.current = setTimeout(() => {
          if (rootRef.current) delete rootRef.current.dataset.beat
        }, 170)
      }
    })
  }, [])

  // Friendly teacher bubble when "Dừng từng câu" pauses after phrase N
  useEffect(() => {
    if (pausedAfterPhrase === null) return
    const finished = pausedAfterPhrase + 1
    const next = pausedAfterPhrase + 2
    if (rootRef.current) rootRef.current.dataset.char = 'teacher'
    setCollapsed(false)
    showBubble(`Hết Câu ${finished} rồi! Bấm Phát để nghe tiếp Câu ${next} nhé!`, 'teacher', 5500)
  }, [pausedAfterPhrase, showBubble])

  const handlePetClick = () => {
    void audio.unlock()
    const base = audio.now() + 0.01
    const chime = [72, 76, 79, 84]
    chime.forEach((midi, i) => {
      audio.noteWith('xylophone', midi, base + i * 0.055, 0.2, undefined, 0.72)
    })
    triggerCheer()
    const list = mode === 'compose' ? COMPOSE_TIPS : PIANO_TIPS
    const tip = list[tipIdxRef.current % list.length] as string
    tipIdxRef.current += 1
    showBubble(tip, 'pet', 4400)
  }

  const handleMedallionClick = () => {
    const isDrum = rootRef.current?.dataset.char === 'drum'
    if (isDrum) {
      previewPerc('trong', true)
      showBubble('Tùng cắc! Em giữ nhịp rất đều đấy!', 'teacher', 3400)
    } else {
      void audio.unlock()
      const t = audio.now() + 0.01
      audio.noteWith('sao', 72, t, 0.14, undefined, 0.65)
      audio.noteWith('sao', 79, t + 0.11, 0.2, undefined, 0.65)
      showBubble('Giáo viên Nguyễn Thị Thúy khen em sáng tác thật chăm ngoan!', 'teacher', 3800)
    }
    triggerCheer()
  }

  const shade = NOTE_SHADE[petColor] ?? '#991b1b'

  return (
    <aside
      ref={rootRef}
      className="mp-dock"
      data-music-pet="true"
      data-collapsed={collapsed ? 'true' : 'false'}
      data-cheering={cheering ? 'true' : undefined}
      data-char="teacher"
      aria-label="Bạn đồng hành Bé Nốt"
    >
      {/* Cheerful live speech bubble */}
      {!collapsed && bubble && (
        <div className="mp-bubble" data-speaker={bubbleSpeaker} role="status" aria-live="polite">
          <span className="mp-bubble-text">{bubble}</span>
        </div>
      )}

      {collapsed ? (
        <button
          type="button"
          className="mp-pill-btn"
          onClick={() => {
            setCollapsed(false)
            handlePetClick()
          }}
          aria-label="Mở bạn đồng hành Bé Nốt"
          title="Mở Bé Nốt"
        >
          <span className="mp-pill-dot" style={{ background: petColor }} aria-hidden="true" />
          <BeNotSvg color={petColor} shade={shade} noteLabel={noteLabel} happy={false} size={30} />
        </button>
      ) : (
        <div className="mp-tray">
          {/* Tiny clickable Logo Character Medallion (teacher <-> drummer during playback) */}
          <button
            type="button"
            className="mp-char-btn"
            onClick={handleMedallionClick}
            aria-label="Chạm vào nhân vật lớp học âm nhạc để nghe lời khen"
            title="Chạm để nghe lời động viên!"
          >
            <img
              src={charTeacher}
              alt="Giáo viên Nguyễn Thị Thúy"
              width={38}
              height={38}
              className="mp-char-img mp-char-teacher"
            />
            <img
              src={charDrum}
              alt="Bé đánh trống con"
              width={38}
              height={38}
              className="mp-char-img mp-char-drum"
            />
          </button>

          {/* Clickable Anthropomorphic Rainbow Music Note Pet */}
          <button
            type="button"
            className="mp-pet-btn"
            onClick={handlePetClick}
            aria-label={`Bé Nốt (${noteLabel}) — chạm để nghe âm thanh và gợi ý`}
            title="Chạm vào Bé Nốt để nghe gợi ý vui!"
          >
            <span className="mp-sparkles" aria-hidden="true">
              <PetSparkleSvg size={13} color="#f59e0b" />
              <PetSparkleSvg size={11} color={petColor} />
            </span>
            <span className="mp-pet-body">
              <BeNotSvg
                color={petColor}
                shade={shade}
                noteLabel={noteLabel}
                happy={cheering}
                size={52}
              />
            </span>
          </button>

          {/* 1-click collapse to 46px compact pill */}
          <button
            type="button"
            className="mp-collapse-btn"
            onClick={() => {
              setBubble(null)
              setCollapsed(true)
            }}
            aria-label="Thu gọn Bé Nốt"
            title="Thu gọn"
          >
            <ChevronSvg collapsed={false} />
          </button>
        </div>
      )}
    </aside>
  )
}
