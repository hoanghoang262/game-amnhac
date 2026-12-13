import { useEffect, useId, useRef, useState } from 'react'
import logo256 from '@/shared/assets/brand/logo-256.webp'
import { audio, type TimbreId } from '@/shared/audio'
import { InstrumentArt } from '@/shared/ui'
import './home-hub.css'

const GOC_NHAC_CU_URL = 'https://amnhac.hoangnh.online/khong-gian/goc-nhac-cu?instrument=trung'

export interface HomeHubProps {
  onOpenCompose: () => void
  onOpenBlankCompose: () => void
  onOpenInstruments: () => void
  onOpenLibrary: () => void
}

function playChime(
  notes: readonly number[],
  timbre: TimbreId = 'xylophone',
  step = 0.068,
  dur = 0.22,
  velocity = 0.72,
): void {
  void audio.unlock()
  const base = audio.now() + 0.01
  notes.forEach((midi, idx) => {
    audio.noteWith(timbre, midi, base + idx * step, dur, undefined, velocity)
  })
}

/** Radiant 16-ray golden sunburst rotating gently behind the circular logo medallion. */
function SunburstHaloSvg() {
  const uid = useId().replace(/:/g, '')
  const rayGrad = `hh-ray-${uid}`
  const coreGrad = `hh-core-${uid}`
  const rays = Array.from({ length: 16 }, (_, i) => i * 22.5)

  return (
    <svg
      className="hh-sunburst-svg"
      viewBox="0 0 180 180"
      width={180}
      height={180}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={coreGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff7c2" stopOpacity="0.95" />
          <stop offset="62%" stopColor="#fcd34d" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={rayGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#fef08a" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="90" cy="90" r="82" fill={`url(#${coreGrad})`} />
      <g>
        {rays.map((deg) => (
          <polygon
            key={deg}
            points="90,4 95,46 85,46"
            fill={`url(#${rayGrad})`}
            opacity={deg % 45 === 0 ? 0.78 : 0.48}
            transform={`rotate(${deg} 90 90)`}
          />
        ))}
      </g>
    </svg>
  )
}

/** Clean bespoke 4-point sparkle badge (zero emojis). */
function SparkleSvg({ size = 18, color = '#f59e0b' }: { size?: number; color?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className="hh-svg-inline"
    >
      <path
        d="M12 1.8 C13.2 7.8 16.2 10.8 22.2 12 C16.2 13.2 13.2 16.2 12 22.2 C10.8 16.2 7.8 13.2 1.8 12 C7.8 10.8 10.8 7.8 12 1.8 Z"
        fill={color}
        stroke="#fffdf8"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Clean bespoke musical note badge for floating logo orbits. */
function FloatingNoteSvg({
  variant,
  color,
  size = 20,
}: {
  variant: 'eighth' | 'beamed'
  color: string
  size?: number
}) {
  return (
    <svg
      viewBox="0 0 28 28"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className="hh-svg-inline"
    >
      {variant === 'eighth' ? (
        <g fill={color} stroke="#fffdf8" strokeWidth="1.2" strokeLinejoin="round">
          <path d="M13 5 L13 19.5" stroke={color} strokeWidth="2.8" strokeLinecap="round" />
          <path
            d="M13 5 C18 6.5 22 9.5 20.5 14.2 C19.4 11.4 16.5 9.8 13 9.4 Z"
            fill={color}
            stroke="none"
          />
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
          <path d="M9.5 7.2 L22.5 4.8 L22.5 8.8 L9.5 11.2 Z" fill={color} />
          <ellipse
            cx="7.6"
            cy="20.4"
            rx="4"
            ry="3"
            transform="rotate(-18 7.6 20.4)"
            stroke="#fffdf8"
            strokeWidth="1"
          />
          <ellipse
            cx="19.6"
            cy="18.1"
            rx="4"
            ry="3"
            transform="rotate(-18 19.6 18.1)"
            stroke="#fffdf8"
            strokeWidth="1"
          />
        </g>
      )}
    </svg>
  )
}

/** Card 1 Art: Mini staff with rainbow notes + coral-amber jigsaw puzzle piece. */
function ComposeStaffArt() {
  const uid = useId().replace(/:/g, '')
  const g = (k: string) => `hh-c1-${uid}-${k}`

  return (
    <svg
      viewBox="0 0 184 96"
      width={184}
      height={96}
      className="hh-art-svg"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={g('sheet')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#fff7e6" />
        </linearGradient>
        <linearGradient id={g('puzzle')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ff9f43" />
          <stop offset="55%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
        <filter id={g('shadow')} x="-10%" y="-10%" width="125%" height="130%">
          <feDropShadow dx="0" dy="3" stdDeviation="2.5" floodColor="#7c3a10" floodOpacity="0.16" />
        </filter>
      </defs>

      {/* Rounded mini music paper */}
      <rect
        x="12"
        y="12"
        width="136"
        height="74"
        rx="14"
        fill={`url(#${g('sheet')})`}
        stroke="#f3cf9c"
        strokeWidth="2"
        filter={`url(#${g('shadow')})`}
      />
      {/* Spiral notebook rings along top */}
      {[28, 50, 72, 94, 116, 134].map((x) => (
        <rect key={x} x={x} y="8" width="5" height="9" rx="2.5" fill="#e5b97d" />
      ))}

      {/* 5 crisp staff lines */}
      {[32, 41, 50, 59, 68].map((y) => (
        <line
          key={y}
          x1="22"
          y1={y}
          x2="138"
          y2={y}
          stroke="#9c7b59"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      ))}

      {/* Stylized playful treble clef */}
      <path
        d="M35 72 C31 72 29 68.5 31.5 66 C34 63.5 38 66 36.5 70 C35 74 30 74.5 29 69 C28 60 39 50 38 35 C37.5 28 34 25 32.5 27.5 C31 30 33.5 39 36.5 47 C40 56 38.5 62.5 33.5 62.5 C28.5 62.5 26 57.5 28.5 52.5 C31 47.5 37.5 48.5 39 54"
        fill="none"
        stroke="#d9462f"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Rainbow notes along the staff: Do, Mi, Son, La */}
      {/* Do (red) + Mi (amber) beamed pair */}
      <path d="M62 67 L62 42 L86 36 L86 58" fill="none" stroke="#3b2619" strokeWidth="2.2" />
      <path d="M61 42 L87 35.5 L87 40 L61 46.5 Z" fill="#3b2619" />
      <line x1="51" y1="68" x2="67" y2="68" stroke="#9c7b59" strokeWidth="1.4" />
      <ellipse
        cx="58.5"
        cy="68"
        rx="6"
        ry="4.5"
        transform="rotate(-18 58.5 68)"
        fill="#ef4444"
        stroke="#991b1b"
        strokeWidth="1.3"
      />
      <ellipse
        cx="82.5"
        cy="59"
        rx="6"
        ry="4.5"
        transform="rotate(-18 82.5 59)"
        fill="#f59e0b"
        stroke="#b45309"
        strokeWidth="1.3"
      />

      {/* Son (teal) */}
      <line x1="109" y1="50" x2="109" y2="27" stroke="#3b2619" strokeWidth="2.2" />
      <ellipse
        cx="105.5"
        cy="50"
        rx="6"
        ry="4.5"
        transform="rotate(-18 105.5 50)"
        fill="#06b6d4"
        stroke="#0e7490"
        strokeWidth="1.3"
      />

      {/* La (blue) */}
      <line x1="129.5" y1="45" x2="129.5" y2="23" stroke="#3b2619" strokeWidth="2.2" />
      <ellipse
        cx="126"
        cy="45.5"
        rx="6"
        ry="4.5"
        transform="rotate(-18 126 45.5)"
        fill="#3b82f6"
        stroke="#1d4ed8"
        strokeWidth="1.3"
      />

      {/* Glossy coral-amber jigsaw puzzle piece snapping in on the right */}
      <g transform="translate(131, 41) rotate(9)" filter={`url(#${g('shadow')})`}>
        <path
          d="M6 10 H16 C16 4.5 24 4.5 24 10 H34 V20 C39.5 20 39.5 28 34 28 V38 H24 C24 33 16 33 16 38 H6 V28 C11 28 11 20 6 20 Z"
          fill={`url(#${g('puzzle')})`}
          stroke="#ffffff"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="24" r="3.4" fill="#fff7d6" opacity="0.9" />
      </g>

      {/* Tiny sunlit sparkle */}
      <path d="M156 17 L158 22 L163 24 L158 26 L156 31 L154 26 L149 24 L154 22 Z" fill="#f59e0b" />
    </svg>
  )
}

/** Card 3 Art: Open storybook songbook with flowing rainbow melody ribbon. */
function LibraryBookArt() {
  const uid = useId().replace(/:/g, '')
  const g = (k: string) => `hh-c3-${uid}-${k}`

  return (
    <svg
      viewBox="0 0 184 96"
      width={184}
      height={96}
      className="hh-art-svg"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={g('cover')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#0284c7" />
        </linearGradient>
        <linearGradient id={g('pageL')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#fffdf8" />
          <stop offset="100%" stopColor="#eef6ff" />
        </linearGradient>
        <linearGradient id={g('pageR')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#e6f2ff" />
          <stop offset="100%" stopColor="#fffdf8" />
        </linearGradient>
        <linearGradient id={g('ribbon')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#f43f5e" />
          <stop offset="35%" stopColor="#f59e0b" />
          <stop offset="70%" stopColor="#10b981" />
          <stop offset="100%" stopColor="#3b82f6" />
        </linearGradient>
      </defs>

      {/* Flowing rainbow melody ribbon rising behind book */}
      <path
        d="M22 36 C48 10 82 14 108 26 C132 36 150 26 168 12"
        fill="none"
        stroke={`url(#${g('ribbon')})`}
        strokeWidth="5"
        strokeLinecap="round"
        opacity="0.72"
      />
      <path
        d="M28 42 C54 19 84 22 108 32 C131 41 149 32 164 20"
        fill="none"
        stroke="#bae6fd"
        strokeWidth="2.5"
        strokeLinecap="round"
      />

      {/* Soft ground shadow */}
      <ellipse cx="92" cy="85" rx="64" ry="6" fill="#0369a1" opacity="0.14" />

      {/* Sky-blue hardcover base */}
      <path
        d="M26 37 C46 31 74 33 92 42 C110 33 138 31 158 37 L162 79 C139 73 111 75 92 84 C73 75 45 73 22 79 Z"
        fill={`url(#${g('cover')})`}
        stroke="#0369a1"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Left open page */}
      <path
        d="M30 31 C49 26 75 29 92 38 L92 78 C74 70 48 68 27 73 Z"
        fill={`url(#${g('pageL')})`}
        stroke="#7dd3fc"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      {/* Right open page */}
      <path
        d="M154 31 C135 26 109 29 92 38 L92 78 C110 70 136 68 157 73 Z"
        fill={`url(#${g('pageR')})`}
        stroke="#7dd3fc"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />

      {/* Staff lines on left page */}
      {[42, 48, 54, 60].map((y) => (
        <path
          key={y}
          d={`M39 ${y} Q63 ${y - 2} 83 ${y + 3}`}
          fill="none"
          stroke="#94a3b8"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      ))}
      {/* Staff lines on right page */}
      {[42, 48, 54, 60].map((y) => (
        <path
          key={y}
          d={`M101 ${y + 3} Q121 ${y - 2} 145 ${y}`}
          fill="none"
          stroke="#94a3b8"
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      ))}

      {/* Golden bookmark ribbon */}
      <path d="M126 30 L135 30 L135 55 L130.5 50 L126 55 Z" fill="#f59e0b" />

      {/* Colorful notes perched on the book & floating above */}
      <g>
        <line x1="63" y1="53" x2="63" y2="36" stroke="#0f172a" strokeWidth="2" />
        <ellipse cx="60" cy="54" rx="4.5" ry="3.4" transform="rotate(-18 60 54)" fill="#ef4444" />
        <line x1="117" y1="56" x2="117" y2="39" stroke="#0f172a" strokeWidth="2" />
        <ellipse cx="114" cy="57" rx="4.5" ry="3.4" transform="rotate(-18 114 57)" fill="#10b981" />
      </g>

      {/* Floating joyful eighth notes above */}
      <g transform="translate(76, 8)">
        <path
          d="M7 15 L7 3 L17 1 L17 13"
          fill="none"
          stroke="#0284c7"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path d="M6.5 3 L17.5 1 L17.5 4.4 L6.5 6.4 Z" fill="#0284c7" />
        <ellipse cx="5" cy="15.5" rx="3.4" ry="2.5" fill="#0284c7" />
        <ellipse cx="15" cy="13.5" rx="3.4" ry="2.5" fill="#0284c7" />
      </g>
      <circle cx="44" cy="21" r="3" fill="#f59e0b" />
      <circle cx="146" cy="17" r="2.6" fill="#ec4899" />
    </svg>
  )
}

/** Card 4 Art: Vibrant Central Highlands bamboo Đàn T'rưng with mallets & festive sparkles. */
function DanTrungArt() {
  const uid = useId().replace(/:/g, '')
  const g = (k: string) => `hh-c4-${uid}-${k}`

  const tubes = [
    { x: 35, top: 28, h: 48, c1: '#fde68a', c2: '#d97706' },
    { x: 48, top: 24, h: 46, c1: '#fcd34d', c2: '#b45309' },
    { x: 61, top: 21, h: 43, c1: '#bef264', c2: '#4d7c0f' },
    { x: 74, top: 19, h: 40, c1: '#fde68a', c2: '#d97706' },
    { x: 87, top: 18, h: 37, c1: '#fcd34d', c2: '#b45309' },
    { x: 100, top: 18, h: 34, c1: '#bef264', c2: '#4d7c0f' },
    { x: 113, top: 19, h: 30, c1: '#fde68a', c2: '#d97706' },
    { x: 126, top: 21, h: 26, c1: '#fcd34d', c2: '#b45309' },
    { x: 139, top: 24, h: 22, c1: '#bef264', c2: '#4d7c0f' },
  ]

  return (
    <svg
      viewBox="0 0 184 96"
      width={184}
      height={96}
      className="hh-art-svg"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={g('frame')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#92400e" />
          <stop offset="100%" stopColor="#451a03" />
        </linearGradient>
        <linearGradient id={g('aura')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ede9fe" />
          <stop offset="100%" stopColor="#fef3c7" />
        </linearGradient>
      </defs>

      {/* Soft festive halo */}
      <ellipse cx="92" cy="54" rx="74" ry="34" fill={`url(#${g('aura')})`} opacity="0.7" />
      <ellipse cx="92" cy="86" rx="64" ry="5.5" fill="#4c1d95" opacity="0.14" />

      {/* Traditional curved wooden A-frame supports */}
      <path
        d="M27 83 L36 22 C37 18 42 18 43 22 L38 83"
        fill="none"
        stroke={`url(#${g('frame')})`}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M157 83 L148 22 C147 18 142 18 141 22 L146 83"
        fill="none"
        stroke={`url(#${g('frame')})`}
        strokeWidth="5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Lower wooden crossbar */}
      <line
        x1="31"
        y1="78"
        x2="153"
        y2="78"
        stroke="#78350f"
        strokeWidth="4.2"
        strokeLinecap="round"
      />

      {/* Crimson woven suspension cords holding the bamboo tubes */}
      <path
        d="M36 33 Q92 22 148 31"
        fill="none"
        stroke="#dc2626"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M35 64 Q92 50 148 42"
        fill="none"
        stroke="#dc2626"
        strokeWidth="2.4"
        strokeLinecap="round"
      />

      {/* Graduated notched bamboo tubes */}
      {tubes.map((t, i) => (
        <g key={t.x}>
          <rect
            x={t.x}
            y={t.top}
            width="9.4"
            height={t.h}
            rx="4.4"
            fill={t.c1}
            stroke={t.c2}
            strokeWidth="1.4"
          />
          {/* Specular bamboo highlight */}
          <line
            x1={t.x + 2.6}
            y1={t.top + 4}
            x2={t.x + 2.6}
            y2={t.top + t.h - 4}
            stroke="#fffdf5"
            strokeWidth="1.5"
            strokeLinecap="round"
            opacity="0.72"
          />
          {/* Beveled resonant top notch */}
          <path
            d={`M${t.x + 1.2} ${t.top + 3.5} L${t.x + 8.2} ${t.top + 1.2} L${t.x + 8.2} ${t.top + 6.5} Z`}
            fill="#78350f"
            opacity="0.45"
          />
          {/* Bamboo node ring + cord tie dot */}
          <line
            x1={t.x + 0.8}
            y1={t.top + t.h * 0.56}
            x2={t.x + 8.6}
            y2={t.top + t.h * 0.56}
            stroke={t.c2}
            strokeWidth="1.5"
          />
          <circle cx={t.x + 4.7} cy={t.top + 8.5 + (i % 2) * 0.6} r="1.4" fill="#dc2626" />
        </g>
      ))}

      {/* Two bamboo percussion mallets resting playfully */}
      <line
        x1="54"
        y1="86"
        x2="86"
        y2="54"
        stroke="#b45309"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="87.5" cy="52.5" r="4.2" fill="#7c3aed" stroke="#fffdf8" strokeWidth="1.3" />

      <line
        x1="130"
        y1="86"
        x2="103"
        y2="51"
        stroke="#b45309"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      <circle cx="102" cy="49.5" r="4.2" fill="#f59e0b" stroke="#fffdf8" strokeWidth="1.3" />

      {/* Festive golden sparkles */}
      <path d="M22 18 L24 23 L29 25 L24 27 L22 32 L20 27 L15 25 L20 23 Z" fill="#f59e0b" />
      <path
        d="M164 13 L165.6 17 L169.5 18.6 L165.6 20.2 L164 24.2 L162.4 20.2 L158.5 18.6 L162.4 17 Z"
        fill="#8b5cf6"
      />
    </svg>
  )
}

/**
 * V8 Storybook Meadow Home Hub (`widgets/home-hub`).
 * Self-contained landing hub featuring the radiant circular school medallion,
 * Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy identity, and 4 tactile portal cards.
 */
export function HomeHub({
  onOpenCompose,
  onOpenBlankCompose,
  onOpenInstruments,
  onOpenLibrary,
}: HomeHubProps) {
  const [logoBurst, setLogoBurst] = useState(false)
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current)
    }
  }, [])

  const handleHeroLogoClick = () => {
    playChime([72, 76, 79, 84], 'xylophone', 0.072, 0.28, 0.78)
    audio.noteWith('sao', 84, audio.now() + 0.24, 0.34, undefined, 0.45)
    setLogoBurst(false)
    if (burstTimerRef.current) clearTimeout(burstTimerRef.current)
    requestAnimationFrame(() => {
      setLogoBurst(true)
      burstTimerRef.current = setTimeout(() => setLogoBurst(false), 700)
    })
  }

  const handleBlankCompose = () => {
    playChime([72, 76, 79], 'xylophone', 0.055, 0.18)
    onOpenBlankCompose()
  }

  const handleResumeCompose = () => {
    playChime([74, 79], 'xylophone', 0.06, 0.18)
    onOpenCompose()
  }

  const handleInstruments = () => {
    playChime([76, 79, 84], 'xylophone', 0.058, 0.2)
    onOpenInstruments()
  }

  const handleLibrary = () => {
    playChime([72, 79], 'sao', 0.07, 0.22)
    onOpenLibrary()
  }

  const handleExternalPortal = () => {
    playChime([72, 74, 76, 79, 84], 'xylophone', 0.05, 0.22)
  }

  return (
    <section
      className="hh-stage"
      data-home-hub="true"
      aria-label="Trang chủ Vở Nhạc Sáng Tạo · Trường Tiểu học Lê Chân"
    >
      <div className="hh-inner">
        {/* HERO SECTION — Radiant circular logo medallion + luminous warm-ivory storybook card */}
        <header className="hh-hero">
          <div className="hh-logo-stage" data-burst={logoBurst ? 'true' : undefined}>
            <div className="hh-sunburst-wrap" aria-hidden="true">
              <SunburstHaloSvg />
            </div>

            <button
              type="button"
              className="hh-logo-medallion"
              onClick={handleHeroLogoClick}
              aria-label="Logo Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy — bấm nghe giai điệu chào mừng"
              title="Bấm nghe giai điệu chào mừng!"
            >
              <span className="hh-logo-ring-gold" aria-hidden="true" />
              <span className="hh-logo-ring-white" aria-hidden="true">
                <img
                  src={logo256}
                  alt="Logo Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy"
                  width={124}
                  height={124}
                  className="hh-logo-img"
                />
                <span className="hh-logo-shine" />
              </span>
            </button>

            {/* Floating animated vector musical notes & sparkles orbiting the logo */}
            <span className="hh-orbit hh-orbit-1" aria-hidden="true">
              <FloatingNoteSvg variant="beamed" color="#ef4444" size={22} />
            </span>
            <span className="hh-orbit hh-orbit-2" aria-hidden="true">
              <SparkleSvg size={18} color="#f59e0b" />
            </span>
            <span className="hh-orbit hh-orbit-3" aria-hidden="true">
              <FloatingNoteSvg variant="eighth" color="#06b6d4" size={20} />
            </span>
            <span className="hh-orbit hh-orbit-4" aria-hidden="true">
              <SparkleSvg size={15} color="#ec4899" />
            </span>
            <span className="hh-orbit hh-orbit-5" aria-hidden="true">
              <FloatingNoteSvg variant="eighth" color="#8b5cf6" size={18} />
            </span>
          </div>

          <div className="hh-hero-copy">
            <div className="hh-ribbon-pill">
              <SparkleSvg size={15} color="#f59e0b" />
              <span>Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy</span>
            </div>
            <h1 className="hh-title">Vở Nhạc Sáng Tạo</h1>
            <p className="hh-tagline">
              Tự tay kéo ghép khung nhạc, viết nốt cầu vồng và khám phá thế giới âm thanh diệu kỳ.
            </p>
          </div>
        </header>

        {/* 4 CREATIVE STORYBOOK PORTAL CARDS */}
        <nav className="hh-grid" aria-label="Các không gian học âm nhạc">
          {/* Card 1 — Sáng tác Trang trắng (Sunny Coral-Amber) */}
          <article className="hh-card hh-card-compose">
            <span className="hh-card-stripe" aria-hidden="true" />
            <button
              type="button"
              className="hh-card-hit"
              data-home-action="blank-compose"
              onClick={handleBlankCompose}
            >
              <div className="hh-card-stage">
                <ComposeStaffArt />
              </div>
              <div className="hh-card-body">
                <h2 className="hh-card-title">Sáng tác Trang trắng</h2>
                <p className="hh-card-desc">
                  Tự kéo khung nhạc, khóa Son, ô nhịp và viết nốt cầu vồng.
                </p>
              </div>
              <span className="hh-cta">Mở trang trắng →</span>
            </button>
            <button
              type="button"
              className="hh-sublink"
              data-home-action="resume-compose"
              onClick={handleResumeCompose}
            >
              Tiếp tục bài đang viết
            </button>
          </article>

          {/* Card 2 — Vòng xoay Nhạc cụ (Fresh Emerald-Teal) */}
          <button
            type="button"
            className="hh-card hh-card-instruments"
            data-home-action="instruments"
            onClick={handleInstruments}
          >
            <span className="hh-card-stripe" aria-hidden="true" />
            <div className="hh-card-stage">
              <div className="hh-wheel-badge" aria-hidden="true">
                <span className="hh-wheel-arc" />
                <span className="hh-inst-slot hh-inst-left">
                  <InstrumentArt id="piano" size={46} />
                </span>
                <span className="hh-inst-slot hh-inst-center">
                  <InstrumentArt id="xylophone" size={60} />
                </span>
                <span className="hh-inst-slot hh-inst-right">
                  <InstrumentArt id="sao" size={46} />
                </span>
              </div>
            </div>
            <div className="hh-card-body">
              <h2 className="hh-card-title">Vòng xoay Nhạc cụ</h2>
              <p className="hh-card-desc">Xoay chọn Piano, Mộc cầm, Sáo trúc, Đàn bầu và Bộ gõ.</p>
            </div>
            <span className="hh-cta">Chơi nhạc cụ →</span>
          </button>

          {/* Card 3 — Thư viện bài nhạc (Sky-Blue) */}
          <button
            type="button"
            className="hh-card hh-card-library"
            data-home-action="library"
            onClick={handleLibrary}
          >
            <span className="hh-card-stripe" aria-hidden="true" />
            <div className="hh-card-stage">
              <LibraryBookArt />
            </div>
            <div className="hh-card-body">
              <h2 className="hh-card-title">Thư viện bài nhạc</h2>
              <p className="hh-card-desc">Nghe lại bài của bạn và các bài hát mẫu tiểu học.</p>
            </div>
            <span className="hh-cta">Mở thư viện →</span>
          </button>

          {/* Card 4 — Góc Nhạc Cụ · Âm nhạc 4.0 (Festive Violet-Gold external portal) */}
          <a
            href={GOC_NHAC_CU_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-home-link="goc-nhac-cu"
            className="hh-card hh-card-external"
            onClick={handleExternalPortal}
          >
            <span className="hh-card-stripe" aria-hidden="true" />
            <div className="hh-card-stage">
              <span className="hh-ext-badge">Liên kết ngoài ↗</span>
              <DanTrungArt />
            </div>
            <div className="hh-card-body">
              <h2 className="hh-card-title">Góc Nhạc Cụ · Âm nhạc 4.0</h2>
              <p className="hh-card-desc">
                Khám phá Đàn T&apos;rưng và không gian nhạc cụ dân tộc trực quan.
              </p>
            </div>
            <span className="hh-cta">Mở Góc Nhạc Cụ ↗</span>
          </a>
        </nav>

        {/* COMPACT PRIDE FOOTER */}
        <footer className="hh-footer">
          <div className="hh-footer-pill">
            <SparkleSvg size={13} color="#d97706" />
            <span>Lớp học Âm nhạc · Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy</span>
          </div>
        </footer>
      </div>
    </section>
  )
}
