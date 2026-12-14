import { useEffect, useId, useRef, useState } from 'react'
import { ART } from '@/shared/assets/art'
import charDrum from '@/shared/assets/brand/char-drum.webp'
import charMaracas from '@/shared/assets/brand/char-maracas.webp'
import charTambourine from '@/shared/assets/brand/char-tambourine.webp'
import charTeacher from '@/shared/assets/brand/char-teacher.webp'
import charTriangle from '@/shared/assets/brand/char-triangle.webp'
import logo256 from '@/shared/assets/brand/logo-256.webp'
import { audio, type PercId, previewPerc, type TimbreId } from '@/shared/audio'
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
  enabled: boolean,
  notes: readonly number[],
  timbre: TimbreId = 'xylophone',
  step = 0.068,
  dur = 0.22,
  velocity = 0.72,
): void {
  if (!enabled) return
  void audio.unlock()
  const base = audio.now() + 0.01
  notes.forEach((midi, idx) => {
    audio.noteWith(timbre, midi, base + idx * step, dur, undefined, velocity)
  })
}

function playPercHit(enabled: boolean, id: PercId, accent = true): void {
  if (!enabled) return
  previewPerc(id, accent)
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
      viewBox="0 0 196 196"
      width={196}
      height={196}
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={coreGrad} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#fff9c8" stopOpacity="0.96" />
          <stop offset="60%" stopColor="#fcd34d" stopOpacity="0.48" />
          <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={rayGrad} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#fef08a" stopOpacity="0" />
        </linearGradient>
      </defs>
      <circle cx="98" cy="98" r="90" fill={`url(#${coreGrad})`} />
      <g>
        {rays.map((deg) => (
          <polygon
            key={deg}
            points="98,4 103.5,50 92.5,50"
            fill={`url(#${rayGrad})`}
            opacity={deg % 45 === 0 ? 0.8 : 0.48}
            transform={`rotate(${deg} 98 98)`}
          />
        ))}
      </g>
    </svg>
  )
}

/** Clean bespoke 4-point sparkle badge (zero OS emojis). */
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

/** Clean bespoke musical note badge for floating orbits and bursts. */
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

/** Clean custom inline SVG external-link arrow (zero Extended_Pictographic glyph). */
function ExternalArrowSvg({ size = 13 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="hh-svg-inline"
    >
      <path d="M5 11L11 5" />
      <path d="M6.2 5H11V9.8" />
    </svg>
  )
}

/** Sound toggle speaker SVG (zero OS emojis). */
function SoundIconSvg({ on }: { on: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={17}
      height={17}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="hh-svg-inline"
    >
      <path d="M11 5L6 9H3v6h3l5 4V5z" fill={on ? 'currentColor' : 'none'} fillOpacity={0.22} />
      {on ? (
        <>
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.8 5.8a9 9 0 0 1 0 12.4" />
        </>
      ) : (
        <>
          <path d="M16 9l5 6" />
          <path d="M21 9l-5 6" />
        </>
      )}
    </svg>
  )
}

/** Gentle puffy storybook cloud SVG for Section 1 sky. */
function CloudSvg({ width = 128 }: { width?: number }) {
  const height = Math.round(width * 0.45)
  return (
    <svg
      viewBox="0 0 160 72"
      width={width}
      height={height}
      aria-hidden="true"
      focusable="false"
      className="hh-cloud-svg"
    >
      <path
        d="M28 58 H134 C146 58 154 50 154 40 C154 30 146 23 136 23 C134 11 122 4 109 6 C100 1 85 1 76 10 C65 4 49 9 44 21 C31 20 18 28 16 40 C15 50 20 58 28 58 Z"
        fill="#ffffff"
        fillOpacity="0.88"
      />
    </svg>
  )
}

/** Adorable Anthropomorphic Rainbow Music Note Pet SVG (blinking eyes, cheeks, arms, feet). */
function NotePetSvg({
  color,
  shade,
  cheek = '#ff8fa3',
  label,
  size = 70,
  happy = false,
}: {
  color: string
  shade: string
  cheek?: string
  label: string
  size?: number
  happy?: boolean
}) {
  return (
    <svg
      viewBox="0 0 88 94"
      width={size}
      height={Math.round(size * (94 / 88))}
      aria-hidden="true"
      focusable="false"
      className="hh-pet-svg"
    >
      {/* Ground soft shadow */}
      <ellipse cx="42" cy="88" rx="20" ry="4.5" fill={shade} opacity="0.2" />

      {/* Bouncing tiny feet */}
      <ellipse className="hh-pet-foot-l" cx="33" cy="80" rx="6.5" ry="4.2" fill={shade} />
      <ellipse className="hh-pet-foot-r" cx="51" cy="80" rx="6.5" ry="4.2" fill={shade} />

      {/* Musical stem & joyful curled flag */}
      <path
        d="M61 52 V14 C61 11 64 10 67 12 C75 17 82 23 78 34 C74 28 69 25 65 24 V52 Z"
        fill={color}
        stroke={shade}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Highlight along flag */}
      <path
        d="M64 15 C69 18 73 21 75 26"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.65"
      />

      {/* Waving left arm */}
      <path
        className="hh-pet-arm-l"
        d="M17 56 C10 53 7 47 10 42"
        fill="none"
        stroke={shade}
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <circle
        className="hh-pet-arm-l"
        cx="10"
        cy="42"
        r="3.4"
        fill={color}
        stroke={shade}
        strokeWidth="1.6"
      />

      {/* Waving right arm */}
      <path
        className="hh-pet-arm-r"
        d="M65 56 C73 53 76 47 73 42"
        fill="none"
        stroke={shade}
        strokeWidth="4.2"
        strokeLinecap="round"
      />
      <circle
        className="hh-pet-arm-r"
        cx="73"
        cy="42"
        r="3.4"
        fill={color}
        stroke={shade}
        strokeWidth="1.6"
      />

      {/* Plump note-head body */}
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
      {/* Glossy top highlight */}
      <ellipse
        cx="34"
        cy="45"
        rx="11"
        ry="5"
        transform="rotate(-18 34 45)"
        fill="#ffffff"
        opacity="0.38"
      />

      {/* Blinking expressive eyes */}
      <g className="hh-pet-eyes">
        {happy ? (
          <>
            <path
              d="M29 55 Q33 50 37 55"
              fill="none"
              stroke="#241610"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            <path
              d="M45 54 Q49 49 53 54"
              fill="none"
              stroke="#241610"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
          </>
        ) : (
          <>
            <circle cx="33" cy="54" r="3.8" fill="#241610" />
            <circle cx="34.2" cy="52.6" r="1.4" fill="#ffffff" />
            <circle cx="49" cy="53" r="3.8" fill="#241610" />
            <circle cx="50.2" cy="51.6" r="1.4" fill="#ffffff" />
          </>
        )}
      </g>

      {/* Rosy cheeks */}
      <ellipse cx="26" cy="60" rx="4.4" ry="2.7" fill={cheek} opacity="0.72" />
      <ellipse cx="56" cy="59" rx="4.4" ry="2.7" fill={cheek} opacity="0.72" />

      {/* Cheerful smiling mouth */}
      {happy ? (
        <path
          d="M36 61 Q41 69 47 61 Z"
          fill="#7f1d1d"
          stroke="#241610"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M36 61 Q41.5 67 47 61"
          fill="none"
          stroke="#241610"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      )}

      {/* Tiny solfege badge pill on belly */}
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
        {label}
      </text>
    </svg>
  )
}

/** Card Art: Open storybook songbook with flowing rainbow melody ribbon. */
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
      <ellipse cx="92" cy="85" rx="64" ry="6" fill="#0369a1" opacity="0.14" />
      <path
        d="M26 37 C46 31 74 33 92 42 C110 33 138 31 158 37 L162 79 C139 73 111 75 92 84 C73 75 45 73 22 79 Z"
        fill={`url(#${g('cover')})`}
        stroke="#0369a1"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M30 31 C49 26 75 29 92 38 L92 78 C74 70 48 68 27 73 Z"
        fill={`url(#${g('pageL')})`}
        stroke="#7dd3fc"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M154 31 C135 26 109 29 92 38 L92 78 C110 70 136 68 157 73 Z"
        fill={`url(#${g('pageR')})`}
        stroke="#7dd3fc"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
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
      <path d="M126 30 L135 30 L135 55 L130.5 50 L126 55 Z" fill="#f59e0b" />
      <g>
        <line x1="63" y1="53" x2="63" y2="36" stroke="#0f172a" strokeWidth="2" />
        <ellipse cx="60" cy="54" rx="4.5" ry="3.4" transform="rotate(-18 60 54)" fill="#ef4444" />
        <line x1="117" y1="56" x2="117" y2="39" stroke="#0f172a" strokeWidth="2" />
        <ellipse cx="114" cy="57" rx="4.5" ry="3.4" transform="rotate(-18 114 57)" fill="#10b981" />
      </g>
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

/** Card Art: Vibrant Central Highlands bamboo Đàn T'rưng with mallets & festive sparkles. */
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

      <ellipse cx="92" cy="54" rx="74" ry="34" fill={`url(#${g('aura')})`} opacity="0.7" />
      <ellipse cx="92" cy="86" rx="64" ry="5.5" fill="#4c1d95" opacity="0.14" />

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
      <line
        x1="31"
        y1="78"
        x2="153"
        y2="78"
        stroke="#78350f"
        strokeWidth="4.2"
        strokeLinecap="round"
      />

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
          <path
            d={`M${t.x + 1.2} ${t.top + 3.5} L${t.x + 8.2} ${t.top + 1.2} L${t.x + 8.2} ${t.top + 6.5} Z`}
            fill="#78350f"
            opacity="0.45"
          />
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

      <path d="M22 18 L24 23 L29 25 L24 27 L22 32 L20 27 L15 25 L20 23 Z" fill="#f59e0b" />
      <path
        d="M164 13 L165.6 17 L169.5 18.6 L165.6 20.2 L164 24.2 L162.4 20.2 L158.5 18.6 L162.4 17 Z"
        fill="#8b5cf6"
      />
    </svg>
  )
}

interface HeroCharacter {
  id: string
  name: string
  role: string
  avatar: string
  accent: string
  speech: string
  play: (soundOn: boolean) => void
}

const HERO_CHARACTERS: readonly HeroCharacter[] = [
  {
    id: 'tambourine',
    name: 'Bé Lắc chuông',
    role: 'Trống lắc tay',
    avatar: charTambourine,
    accent: '#ec4899',
    speech: 'Xèng xèng! Lắc trống chuông giữ nhịp cùng lớp mình nào!',
    play: (on) => {
      playPercHit(on, 'tambourine', true)
      playChime(on, [79, 84], 'xylophone', 0.06, 0.16, 0.45)
    },
  },
  {
    id: 'drum',
    name: 'Bé Trống con',
    role: 'Trống nhỏ',
    avatar: charDrum,
    accent: '#ef4444',
    speech: 'Tùng tùng cắc! Nhịp trống rộn ràng mở màn tiết học vui!',
    play: (on) => {
      playPercHit(on, 'trong', true)
      if (on) {
        setTimeout(() => previewPerc('trong', false), 140)
      }
    },
  },
  {
    id: 'teacher',
    name: 'Giáo viên Nguyễn Thị Thúy',
    role: 'Lớp học Âm nhạc',
    avatar: charTeacher,
    accent: '#0ea5e9',
    speech: 'Chào mừng các em đến với Lớp học Âm nhạc Trường Tiểu học Lê Chân!',
    play: (on) => {
      playChime(on, [72, 76, 79, 84], 'sao', 0.085, 0.28, 0.72)
    },
  },
  {
    id: 'maracas',
    name: 'Bé Xúc xắc',
    role: 'Xúc xắc',
    avatar: charMaracas,
    accent: '#f59e0b',
    speech: 'Xào xạc vui tai! Ghép tiết tấu cầu vồng thật dễ luôn!',
    play: (on) => {
      playPercHit(on, 'song-loan', true)
      if (on) {
        setTimeout(() => previewPerc('tambourine', false), 90)
      }
    },
  },
  {
    id: 'triangle',
    name: 'Bé Kẻng tam giác',
    role: 'Kẻng tam giác',
    avatar: charTriangle,
    accent: '#8b5cf6',
    speech: 'Keng keng trong trẻo! Chạm thêm nốt nhạc để nghe giai điệu nhé!',
    play: (on) => {
      playPercHit(on, 'triangle', true)
    },
  },
]

interface HeroPet {
  id: string
  name: string
  label: string
  color: string
  shade: string
  midi: number
  speech: string
}

const HERO_PETS: readonly HeroPet[] = [
  {
    id: 'pet-do',
    name: 'Bé Đô',
    label: 'Đô',
    color: '#ef4444',
    shade: '#991b1b',
    midi: 72,
    speech: 'Chạm vào tớ để nghe nốt Đô ấm áp nè!',
  },
  {
    id: 'pet-mi',
    name: 'Bé Mi',
    label: 'Mi',
    color: '#facc15',
    shade: '#b45309',
    midi: 76,
    speech: 'Tớ là Bé Mi vàng tươi! Cùng viết giai điệu nắng mai nhé!',
  },
  {
    id: 'pet-son',
    name: 'Bé Son',
    label: 'Son',
    color: '#06b6d4',
    shade: '#0e7490',
    midi: 79,
    speech: 'Bé Son xanh biển đây! Bấm sang Trang trắng để kéo ghép khuông nhạc!',
  },
]

interface StaffNotePet {
  id: string
  label: string
  midi: number
  color: string
  shade: string
  x: number
  y: number
  ledger?: boolean
  speech: string
}

// 5 staff lines sit at y = 52, 74, 96, 118, 140 (spacing = 22)
const MINI_STAFF_PETS: readonly StaffNotePet[] = [
  {
    id: 's-do',
    label: 'Đô',
    midi: 60,
    color: '#e53935',
    shade: '#991b1b',
    x: 112,
    y: 162,
    ledger: true,
    speech: 'Nốt Đô nằm trên dòng kẻ phụ dưới cùng!',
  },
  {
    id: 's-re',
    label: 'Rê',
    midi: 62,
    color: '#fb8c00',
    shade: '#9a3412',
    x: 170,
    y: 151,
    speech: 'Nốt Rê nép ngay dưới dòng kẻ số 1!',
  },
  {
    id: 's-mi',
    label: 'Mi',
    midi: 64,
    color: '#fdd835',
    shade: '#a16207',
    x: 228,
    y: 140,
    speech: 'Nốt Mi đứng ngay ngắn trên dòng kẻ 1!',
  },
  {
    id: 's-pha',
    label: 'Pha',
    midi: 65,
    color: '#43a047',
    shade: '#166534',
    x: 286,
    y: 129,
    speech: 'Nốt Pha xanh lá ngồi xinh trong khe 1!',
  },
  {
    id: 's-son',
    label: 'Son',
    midi: 67,
    color: '#00acc1',
    shade: '#155e75',
    x: 344,
    y: 118,
    speech: 'Nốt Son nằm đúng dòng kẻ 2 của Khóa Son!',
  },
  {
    id: 's-la',
    label: 'La',
    midi: 69,
    color: '#1e88e5',
    shade: '#1e40af',
    x: 402,
    y: 107,
    speech: 'Nốt La xanh dương ngân vang trong khe 2!',
  },
]

const COMPOSE_STEPS = [
  {
    num: '1',
    title: 'Kéo Khuông 5 dòng & Khóa Son',
    desc: 'Thả từng mảnh ghép lên trang giấy trắng như xếp hình, tiếng “cạch” vui tai báo khớp ngay!',
    color: '#f97316',
  },
  {
    num: '2',
    title: 'Chọn Nhịp & Ô nhịp rõ ràng',
    desc: 'Chọn nhịp 2/4, 3/4 hoặc 4/4 với vạch nhịp đậm rõ và vạch kết bài sắc nét.',
    color: '#0ea5e9',
  },
  {
    num: '3',
    title: 'Viết nốt cầu vồng & Dừng từng câu',
    desc: 'Chấm nốt Đô Rê Mi Pha Son La Si rực rỡ, nghe từng câu 4 ô nhịp để cả lớp hát theo!',
    color: '#10b981',
  },
] as const

const STORY_SECTIONS = [
  {
    index: 0 as const,
    code: '01',
    label: '01 · Sân khấu',
    accent: '#f97316',
    accentBg: 'linear-gradient(135deg, #fb923c 0%, #ea580c 100%)',
    accentLip: '#9a3412',
    chime: [72, 76] as readonly number[],
  },
  {
    index: 1 as const,
    code: '02',
    label: '02 · Sáng tác',
    accent: '#0ea5e9',
    accentBg: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
    accentLip: '#075985',
    chime: [76, 79] as readonly number[],
  },
  {
    index: 2 as const,
    code: '03',
    label: '03 · Nhạc cụ',
    accent: '#10b981',
    accentBg: 'linear-gradient(135deg, #34d399 0%, #059669 100%)',
    accentLip: '#065f46',
    chime: [79, 84] as readonly number[],
  },
] as const

/**
 * V8 Living Multi-Section 100vh Scroll-Storytelling Home Hub (`widgets/home-hub`).
 * Section 1: Sân khấu Chào mừng (logo sunburst + living real characters + 3 Rainbow Note Pets).
 * Section 2: Sáng tác Trang trắng & Tự kéo ghép (3 steps + interactive Mini Living Staff).
 * Section 3: Vòng xoay Nhạc cụ · Thư viện · Góc Nhạc Cụ Âm nhạc 4.0 + proud school footer.
 */
export function HomeHub({
  onOpenCompose,
  onOpenBlankCompose,
  onOpenInstruments,
  onOpenLibrary,
}: HomeHubProps) {
  const [soundOn, setSoundOn] = useState(true)
  const [logoBurst, setLogoBurst] = useState(false)
  const [activeActor, setActiveActor] = useState<string | null>(null)
  const [speech, setSpeech] = useState(
    'Chào mừng các em đến với Lớp học Âm nhạc Trường Tiểu học Lê Chân!',
  )
  const [speechSpeaker, setSpeechSpeaker] = useState('Giáo viên Nguyễn Thị Thúy')
  const [speechColor, setSpeechColor] = useState('#0ea5e9')

  const [activeStaffNote, setActiveStaffNote] = useState<string | null>(null)
  const [staffHint, setStaffHint] = useState(
    'Chạm vào từng Bé Nốt trên khuông nhạc để nghe cao độ!',
  )

  const [activeSection, setActiveSection] = useState<0 | 1 | 2>(0)
  const [visibleSections, setVisibleSections] = useState<[boolean, boolean, boolean]>([
    true,
    false,
    false,
  ])

  const storyRef = useRef<HTMLDivElement | null>(null)
  const progressBarRef = useRef<HTMLDivElement | null>(null)
  const section1Ref = useRef<HTMLElement | null>(null)
  const section2Ref = useRef<HTMLElement | null>(null)
  const section3Ref = useRef<HTMLElement | null>(null)
  const ratiosRef = useRef<[number, number, number]>([1, 0, 0])
  const burstTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const actorTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const staffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (burstTimerRef.current) clearTimeout(burstTimerRef.current)
      if (actorTimerRef.current) clearTimeout(actorTimerRef.current)
      if (staffTimerRef.current) clearTimeout(staffTimerRef.current)
    }
  }, [])

  // Scroll-driven GPU parallax + rainbow progress bar (rAF-coalesced, zero per-pixel React re-renders)
  useEffect(() => {
    const storyEl = storyRef.current
    if (!storyEl) return
    const container =
      (storyEl.closest('.studio-home-area') as HTMLElement | null) ?? storyEl.parentElement
    if (!container) return

    let rafId = 0
    const clampParallax = (v: number) => Math.max(-1.2, Math.min(1.2, v))

    const syncScrollVisuals = () => {
      rafId = 0
      const scrollTop = container.scrollTop
      const vh = Math.max(1, container.clientHeight)
      const maxScroll = Math.max(1, container.scrollHeight - vh)
      const rawProgress = Math.min(1, Math.max(0, scrollTop / maxScroll))
      const barScale = (1 + rawProgress * 2) / 3

      if (progressBarRef.current) {
        progressBarRef.current.style.transform = `scaleX(${barScale.toFixed(4)})`
      }
      storyEl.style.setProperty('--hh-scroll-p', rawProgress.toFixed(4))

      const secEls = [section1Ref.current, section2Ref.current, section3Ref.current]
      for (const sec of secEls) {
        if (!sec) continue
        const localP = clampParallax((scrollTop - sec.offsetTop) / vh)
        sec.style.setProperty('--hh-sec-p', localP.toFixed(4))
      }

      // Keep activeSection in sync on fast jumps / programmatic scroll
      if (scrollTop <= 4) {
        setActiveSection(0)
      } else if (container.scrollHeight - vh > 10 && scrollTop >= maxScroll - 4) {
        setActiveSection(2)
      } else {
        const viewMid = scrollTop + vh * 0.5
        let nearest: 0 | 1 | 2 = 0
        let bestDist = Number.POSITIVE_INFINITY
        for (let i = 0; i < secEls.length; i++) {
          const sec = secEls[i]
          if (!sec) continue
          const secMid = sec.offsetTop + sec.offsetHeight * 0.5
          const dist = Math.abs(secMid - viewMid)
          if (dist < bestDist) {
            bestDist = dist
            nearest = i as 0 | 1 | 2
          }
        }
        setActiveSection(nearest)
      }
    }

    const scheduleSync = () => {
      if (rafId !== 0) return
      rafId = requestAnimationFrame(syncScrollVisuals)
    }

    syncScrollVisuals()
    container.addEventListener('scroll', scheduleSync, { passive: true })
    window.addEventListener('resize', scheduleSync, { passive: true })

    return () => {
      container.removeEventListener('scroll', scheduleSync)
      window.removeEventListener('resize', scheduleSync)
      if (rafId !== 0) cancelAnimationFrame(rafId)
    }
  }, [])

  // Rooted IntersectionObserver tracking activeSection (0 | 1 | 2) & re-entering staggered entrances
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') {
      setVisibleSections([true, true, true])
      return
    }
    const storyEl = storyRef.current
    const scrollRoot = (storyEl?.closest('.studio-home-area') as HTMLElement | null) ?? null
    const targets: readonly (HTMLElement | null)[] = [
      section1Ref.current,
      section2Ref.current,
      section3Ref.current,
    ]

    const io = new IntersectionObserver(
      (entries) => {
        let visChanged = false
        const nextVis: [boolean, boolean, boolean] = [...ratiosRef.current.map(() => false)] as [
          boolean,
          boolean,
          boolean,
        ]
        // Apply per-entry updates using functional state updater so we preserve untouched entries
        const updates: Array<{ idx: 0 | 1 | 2; visible: boolean }> = []

        for (const entry of entries) {
          const idx = targets.indexOf(entry.target as HTMLElement)
          if (idx < 0 || idx > 2) continue
          const typedIdx = idx as 0 | 1 | 2
          ratiosRef.current[typedIdx] = entry.isIntersecting ? entry.intersectionRatio : 0
          if (entry.isIntersecting && entry.intersectionRatio >= 0.08) {
            updates.push({ idx: typedIdx, visible: true })
          }
        }

        if (updates.length > 0) {
          setVisibleSections((prev) => {
            nextVis[0] = prev[0]
            nextVis[1] = prev[1]
            nextVis[2] = prev[2]
            for (const u of updates) {
              if (nextVis[u.idx] !== u.visible) {
                nextVis[u.idx] = u.visible
                visChanged = true
              }
            }
            return visChanged ? [nextVis[0], nextVis[1], nextVis[2]] : prev
          })
        }

        // Determine active section from highest intersection ratio (>= 0.35 preferred)
        const ratios = ratiosRef.current
        let bestIdx: 0 | 1 | 2 = 0
        let bestRatio = ratios[0]
        if (ratios[1] > bestRatio) {
          bestIdx = 1
          bestRatio = ratios[1]
        }
        if (ratios[2] > bestRatio) {
          bestIdx = 2
          bestRatio = ratios[2]
        }
        if (bestRatio >= 0.35) {
          setActiveSection(bestIdx)
        }
      },
      { root: scrollRoot, threshold: [0, 0.15, 0.35, 0.55, 0.75] },
    )

    for (const el of targets) {
      if (el) io.observe(el)
    }
    return () => io.disconnect()
  }, [])

  const triggerActor = (id: string, speaker: string, line: string, color: string) => {
    setSpeechSpeaker(speaker)
    setSpeech(line)
    setSpeechColor(color)
    setActiveActor(null)
    if (actorTimerRef.current) clearTimeout(actorTimerRef.current)
    requestAnimationFrame(() => {
      setActiveActor(id)
      actorTimerRef.current = setTimeout(() => setActiveActor(null), 780)
    })
  }

  const handleHeroLogoClick = () => {
    playChime(soundOn, [72, 76, 79, 84], 'xylophone', 0.072, 0.28, 0.78)
    if (soundOn) audio.noteWith('sao', 84, audio.now() + 0.24, 0.34, undefined, 0.45)
    setSpeechSpeaker('Trường Tiểu học Lê Chân')
    setSpeech('Chào mừng các em đến với Vở Nhạc Sáng Tạo · Giáo viên: Nguyễn Thị Thúy!')
    setSpeechColor('#f59e0b')
    setLogoBurst(false)
    if (burstTimerRef.current) clearTimeout(burstTimerRef.current)
    requestAnimationFrame(() => {
      setLogoBurst(true)
      burstTimerRef.current = setTimeout(() => setLogoBurst(false), 700)
    })
  }

  const handleCharacterTap = (ch: HeroCharacter) => {
    ch.play(soundOn)
    triggerActor(ch.id, ch.name, ch.speech, ch.accent)
  }

  const handleHeroPetTap = (pet: HeroPet) => {
    playChime(soundOn, [pet.midi, pet.midi + 12], 'xylophone', 0.065, 0.26, 0.76)
    triggerActor(pet.id, pet.name, pet.speech, pet.color)
  }

  const handleStaffNoteTap = (note: StaffNotePet) => {
    playChime(soundOn, [note.midi], 'xylophone', 0, 0.36, 0.8)
    setStaffHint(`${note.label}: ${note.speech}`)
    setActiveStaffNote(null)
    if (staffTimerRef.current) clearTimeout(staffTimerRef.current)
    requestAnimationFrame(() => {
      setActiveStaffNote(note.id)
      staffTimerRef.current = setTimeout(() => setActiveStaffNote(null), 650)
    })
  }

  const handlePlayMiniScale = () => {
    playChime(
      soundOn,
      MINI_STAFF_PETS.map((n) => n.midi),
      'xylophone',
      0.16,
      0.28,
      0.78,
    )
    setStaffHint('Đô · Rê · Mi · Pha · Son · La — Chuỗi nốt cầu vồng vang lên thật vui!')
  }

  const scrollToSection = (index: 0 | 1 | 2) => {
    const meta = STORY_SECTIONS[index]
    playChime(soundOn, meta.chime, 'xylophone', 0.058, 0.18, 0.56)
    const target =
      index === 0 ? section1Ref.current : index === 1 ? section2Ref.current : section3Ref.current
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleBlankCompose = () => {
    playChime(soundOn, [72, 76, 79], 'xylophone', 0.055, 0.18)
    onOpenBlankCompose()
  }

  const handleResumeCompose = () => {
    playChime(soundOn, [74, 79], 'xylophone', 0.06, 0.18)
    onOpenCompose()
  }

  const handleInstruments = () => {
    playChime(soundOn, [76, 79, 84], 'xylophone', 0.058, 0.2)
    onOpenInstruments()
  }

  const handleLibrary = () => {
    playChime(soundOn, [72, 79], 'sao', 0.07, 0.22)
    onOpenLibrary()
  }

  const handleExternalPortal = () => {
    playChime(soundOn, [72, 74, 76, 79, 84], 'xylophone', 0.05, 0.22)
  }

  return (
    <div
      ref={storyRef}
      className="hh-story"
      data-home-hub="true"
      data-active-section={activeSection}
    >
      {/* Top 4px Rainbow Scroll Progress Bar (GPU scaleX driven directly in rAF) */}
      <div className="hh-progress-track" aria-hidden="true">
        <div ref={progressBarRef} className="hh-progress-bar" />
      </div>

      {/* Floating Right-Edge Interactive Section Navigator */}
      <nav className="hh-nav-dots" aria-label="Điều hướng các phần Trang chủ">
        {STORY_SECTIONS.map((sec) => {
          const isActive = activeSection === sec.index
          return (
            <button
              key={sec.code}
              type="button"
              className="hh-nav-dot"
              data-active={isActive ? 'true' : 'false'}
              data-nav-section={sec.index}
              style={
                {
                  '--dot-accent': sec.accent,
                  '--dot-bg': sec.accentBg,
                  '--dot-lip': sec.accentLip,
                } as React.CSSProperties
              }
              aria-label={`Đi tới ${sec.label}`}
              aria-current={isActive ? 'step' : undefined}
              onClick={() => scrollToSection(sec.index)}
            >
              <span className="hh-nav-label">{sec.label}</span>
              <span className="hh-nav-orb" aria-hidden="true">
                <span className="hh-nav-orb-core" />
              </span>
            </button>
          )
        })}
      </nav>

      {/* =================================================================
          SECTION 1 (100vh): SÂN KHẤU CHÀO MỪNG — LIVING HERO & COMPANIONS
          ================================================================= */}
      <section
        ref={section1Ref}
        className="hh-section hh-sec-hero"
        data-section-index="0"
        data-visible={visibleSections[0] ? 'true' : 'false'}
        data-active={activeSection === 0 ? 'true' : 'false'}
        aria-label="Sân khấu Chào mừng"
      >
        {/* Softly feathered watercolour meadow horizon (static GPU-composited layer) */}
        <div className="hh-horizon hh-hero-horizon" aria-hidden="true" />

        {/* Drifting sunny storybook clouds, watercolour sky stickers & bobbing notes with scroll parallax */}
        <div className="hh-sky-decor" aria-hidden="true">
          <span
            className="hh-px hh-wc-pos-sun"
            style={{ '--px-y': '-58px', '--px-x': '-14px' } as React.CSSProperties}
          >
            <img
              src={ART.stickers.sun}
              alt=""
              className="hh-wc-sticker hh-wc-sun"
              draggable={false}
            />
          </span>
          <span
            className="hh-px hh-wc-pos-rainbow"
            style={{ '--px-y': '-48px', '--px-x': '16px' } as React.CSSProperties}
          >
            <img
              src={ART.stickers.rainbow}
              alt=""
              className="hh-wc-sticker hh-wc-rainbow"
              draggable={false}
            />
          </span>
          <span
            className="hh-px hh-wc-pos-butterfly"
            style={{ '--px-y': '42px', '--px-x': '-14px' } as React.CSSProperties}
          >
            <img
              src={ART.stickers.butterfly}
              alt=""
              className="hh-wc-sticker hh-wc-butterfly"
              draggable={false}
            />
          </span>
          <span
            className="hh-px hh-wc-pos-bird"
            style={{ '--px-y': '46px', '--px-x': '14px' } as React.CSSProperties}
          >
            <img
              src={ART.stickers.bird}
              alt=""
              className="hh-wc-sticker hh-wc-bird"
              draggable={false}
            />
          </span>
          <span
            className="hh-px hh-cloud-pos-1"
            style={{ '--px-y': '-68px', '--px-x': '-18px' } as React.CSSProperties}
          >
            <span className="hh-cloud hh-cloud-1">
              <CloudSvg width={156} />
            </span>
          </span>
          <span
            className="hh-px hh-cloud-pos-2"
            style={{ '--px-y': '-44px', '--px-x': '20px' } as React.CSSProperties}
          >
            <span className="hh-cloud hh-cloud-2">
              <CloudSvg width={118} />
            </span>
          </span>
          <span
            className="hh-px hh-cloud-pos-3"
            style={{ '--px-y': '-88px', '--px-x': '12px' } as React.CSSProperties}
          >
            <span className="hh-cloud hh-cloud-3">
              <CloudSvg width={136} />
            </span>
          </span>
          <span
            className="hh-px hh-note-pos-1"
            style={{ '--px-y': '-96px', '--px-x': '-14px' } as React.CSSProperties}
          >
            <span className="hh-bg-note hh-bg-note-1">
              <FloatingNoteSvg variant="beamed" color="#f97316" size={26} />
            </span>
          </span>
          <span
            className="hh-px hh-note-pos-2"
            style={{ '--px-y': '-62px', '--px-x': '16px' } as React.CSSProperties}
          >
            <span className="hh-bg-note hh-bg-note-2">
              <FloatingNoteSvg variant="eighth" color="#0ea5e9" size={24} />
            </span>
          </span>
          <span
            className="hh-px hh-note-pos-3"
            style={{ '--px-y': '54px', '--px-x': '-12px' } as React.CSSProperties}
          >
            <span className="hh-bg-note hh-bg-note-3">
              <FloatingNoteSvg variant="beamed" color="#ec4899" size={22} />
            </span>
          </span>
          <span
            className="hh-px hh-note-pos-4"
            style={{ '--px-y': '64px', '--px-x': '18px' } as React.CSSProperties}
          >
            <span className="hh-bg-note hh-bg-note-4">
              <SparkleSvg color="#f59e0b" size={20} />
            </span>
          </span>
        </div>

        <div className="hh-sec-inner hh-hero-inner">
          {/* Top utility strip: school ribbon + quick sound toggle pill */}
          <div className="hh-hero-top-strip hh-stagger hh-stagger-0">
            <div className="hh-ribbon-pill">
              <SparkleSvg size={15} color="#f59e0b" />
              <span>Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy</span>
            </div>
            <button
              type="button"
              className="hh-sound-pill"
              aria-pressed={soundOn}
              data-sound={soundOn ? 'on' : 'off'}
              onClick={() => {
                const next = !soundOn
                setSoundOn(next)
                if (next) playChime(true, [76, 84], 'xylophone', 0.055, 0.16, 0.6)
              }}
            >
              <SoundIconSvg on={soundOn} />
              <span>Hiệu ứng âm thanh: {soundOn ? 'Bật' : 'Tắt'}</span>
            </button>
          </div>

          {/* Center Hero Header: Super-prominent 136px Logo + Title */}
          <header className="hh-hero-brand hh-stagger hh-stagger-1">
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
                    width={136}
                    height={136}
                    className="hh-logo-img"
                  />
                  <span className="hh-logo-shine" />
                </span>
              </button>

              <span className="hh-orbit hh-orbit-1" aria-hidden="true">
                <FloatingNoteSvg variant="beamed" color="#ef4444" size={23} />
              </span>
              <span className="hh-orbit hh-orbit-2" aria-hidden="true">
                <SparkleSvg size={19} color="#f59e0b" />
              </span>
              <span className="hh-orbit hh-orbit-3" aria-hidden="true">
                <FloatingNoteSvg variant="eighth" color="#06b6d4" size={21} />
              </span>
              <span className="hh-orbit hh-orbit-4" aria-hidden="true">
                <SparkleSvg size={16} color="#ec4899" />
              </span>
              <span className="hh-orbit hh-orbit-5" aria-hidden="true">
                <FloatingNoteSvg variant="eighth" color="#8b5cf6" size={19} />
              </span>
            </div>

            <div className="hh-hero-copy">
              <h1 className="hh-title">Vở Nhạc Sáng Tạo</h1>
              <p className="hh-tagline">
                Chạm vào nhân vật và Bé Nốt để nghe âm thanh vui nhộn, kéo ghép khung nhạc và sáng
                tác giai điệu của riêng em!
              </p>
            </div>
          </header>

          {/* Interactive Living Character & Rainbow Note-Pet Stage */}
          <div
            className="hh-living-stage hh-stagger hh-stagger-2"
            role="region"
            aria-label="Sân khấu nhân vật tương tác"
          >
            {/* Live cheerful speech bubble */}
            <div
              className="hh-speech-bubble"
              style={{ '--speech-accent': speechColor } as React.CSSProperties}
              role="status"
              aria-live="polite"
            >
              <span className="hh-speech-speaker">{speechSpeaker}</span>
              <p className="hh-speech-text">{speech}</p>
            </div>

            {/* Cast Row: Real Logo Characters + 3 Rainbow Note Pets */}
            <div className="hh-cast-row">
              {/* Left Note Pet: Bé Đô */}
              {HERO_PETS.slice(0, 1).map((pet) => {
                const jumping = activeActor === pet.id
                return (
                  <button
                    key={pet.id}
                    type="button"
                    className="hh-actor-btn hh-pet-actor"
                    data-jumping={jumping ? 'true' : undefined}
                    onClick={() => handleHeroPetTap(pet)}
                    aria-label={`${pet.name} — chạm để nghe nốt ${pet.label}`}
                  >
                    <span className="hh-burst-fx" aria-hidden="true">
                      <FloatingNoteSvg variant="eighth" color={pet.color} size={18} />
                      <SparkleSvg color="#f59e0b" size={14} />
                    </span>
                    <span className="hh-pet-bob">
                      <NotePetSvg
                        color={pet.color}
                        shade={pet.shade}
                        label={pet.label}
                        size={72}
                        happy={jumping}
                      />
                    </span>
                    <span className="hh-actor-tag">{pet.name}</span>
                  </button>
                )
              })}

              {/* 5 Real Logo Characters */}
              {HERO_CHARACTERS.map((ch) => {
                const jumping = activeActor === ch.id
                const isTeacher = ch.id === 'teacher'
                return (
                  <button
                    key={ch.id}
                    type="button"
                    className={`hh-actor-btn hh-char-actor ${isTeacher ? 'hh-char-teacher' : ''}`}
                    data-jumping={jumping ? 'true' : undefined}
                    style={{ '--actor-accent': ch.accent } as React.CSSProperties}
                    onClick={() => handleCharacterTap(ch)}
                    aria-label={`${ch.name} (${ch.role}) — chạm để nghe âm thanh`}
                  >
                    <span className="hh-burst-fx" aria-hidden="true">
                      <FloatingNoteSvg variant="beamed" color={ch.accent} size={18} />
                      <SparkleSvg color="#f59e0b" size={15} />
                    </span>
                    <span className="hh-char-sticker">
                      <img
                        src={ch.avatar}
                        alt={ch.name}
                        width={isTeacher ? 86 : 70}
                        height={isTeacher ? 86 : 70}
                        className="hh-char-img"
                      />
                    </span>
                    <span className="hh-actor-tag">
                      {isTeacher ? 'GV Nguyễn Thị Thúy' : ch.role}
                    </span>
                  </button>
                )
              })}

              {/* Right Note Pets: Bé Mi & Bé Son */}
              {HERO_PETS.slice(1).map((pet) => {
                const jumping = activeActor === pet.id
                return (
                  <button
                    key={pet.id}
                    type="button"
                    className="hh-actor-btn hh-pet-actor"
                    data-jumping={jumping ? 'true' : undefined}
                    onClick={() => handleHeroPetTap(pet)}
                    aria-label={`${pet.name} — chạm để nghe nốt ${pet.label}`}
                  >
                    <span className="hh-burst-fx" aria-hidden="true">
                      <FloatingNoteSvg variant="eighth" color={pet.color} size={18} />
                      <SparkleSvg color="#f59e0b" size={14} />
                    </span>
                    <span className="hh-pet-bob">
                      <NotePetSvg
                        color={pet.color}
                        shade={pet.shade}
                        label={pet.label}
                        size={72}
                        happy={jumping}
                      />
                    </span>
                    <span className="hh-actor-tag">{pet.name}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Big Joyful 3D Action Buttons + Smooth Scroll Prompt */}
          <div className="hh-hero-actions hh-stagger hh-stagger-3">
            <button
              type="button"
              className="hh-btn-3d hh-btn-primary"
              data-home-action="hero-blank-compose"
              onClick={handleBlankCompose}
            >
              <span>Mở Trang trắng Sáng tác →</span>
            </button>
            <button
              type="button"
              className="hh-btn-3d hh-btn-emerald"
              data-home-action="hero-instruments"
              onClick={handleInstruments}
            >
              <span>Chơi Nhạc cụ</span>
            </button>
          </div>

          <div className="hh-prompt-wrap hh-stagger hh-stagger-3">
            <button
              type="button"
              className="hh-scroll-prompt"
              data-scroll-target="1"
              onClick={() => scrollToSection(1)}
              aria-label="Khám phá Sáng tác bên dưới"
            >
              <span>Khám phá Sáng tác</span>
              <span className="hh-scroll-arrow hh-scroll-arrow-down" aria-hidden="true">
                ↓
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* =================================================================
          SECTION 2 (100vh): SÁNG TÁC TRANG TRẮNG & TỰ KÉO GHÉP
          ================================================================= */}
      <section
        ref={section2Ref}
        className="hh-section hh-sec-compose"
        data-section-index="1"
        data-visible={visibleSections[1] ? 'true' : 'false'}
        data-active={activeSection === 1 ? 'true' : 'false'}
        aria-label="Sáng tác Trang trắng và Tự kéo ghép"
      >
        {/* Flowing translucent musical staff ribbons & watercolour studio margin accents */}
        <div className="hh-sky-decor" aria-hidden="true">
          <svg
            className="hh-sec2-ribbons"
            viewBox="0 0 1440 820"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false"
          >
            {[0, 14, 28, 42, 56].map((dy) => (
              <path
                key={dy}
                d={`M-60 ${620 + dy} C 260 ${440 + dy}, 540 ${700 + dy}, 860 ${430 + dy} C 1100 ${230 + dy}, 1290 ${340 + dy}, 1500 ${170 + dy}`}
                fill="none"
                stroke={dy === 28 ? '#0ea5e9' : '#d99b26'}
                strokeWidth={dy === 28 ? '1.8' : '1.4'}
                strokeDasharray={dy % 28 === 0 ? 'none' : '6 8'}
                opacity={dy === 28 ? '0.24' : '0.2'}
              />
            ))}
            {[0, 12, 24].map((dy) => (
              <path
                key={`top-${dy}`}
                d={`M-40 ${160 + dy} C 300 ${60 + dy}, 640 ${230 + dy}, 1020 ${90 + dy} C 1220 ${20 + dy}, 1360 ${80 + dy}, 1480 ${50 + dy}`}
                fill="none"
                stroke="#10b981"
                strokeWidth="1.35"
                strokeDasharray="5 9"
                opacity="0.18"
              />
            ))}
          </svg>
          <img
            src={ART.corners.tl}
            alt=""
            className="hh-wc-corner hh-sec2-corner-tl"
            draggable={false}
          />
          <img
            src={ART.corners.br}
            alt=""
            className="hh-wc-corner hh-sec2-corner-br"
            draggable={false}
          />
          <span
            className="hh-px hh-wc-pos-sec2-wand"
            style={{ '--px-y': '-54px', '--px-x': '16px' } as React.CSSProperties}
          >
            <img src={ART.wand} alt="" className="hh-wc-sticker hh-wc-wand" draggable={false} />
          </span>
          <span
            className="hh-px hh-wc-pos-sec2-notes"
            style={{ '--px-y': '48px', '--px-x': '-14px' } as React.CSSProperties}
          >
            <img
              src={ART.stickers.note}
              alt=""
              className="hh-wc-sticker hh-wc-notes"
              draggable={false}
            />
          </span>
          <span
            className="hh-px hh-sec2-dec-1"
            style={{ '--px-y': '-74px', '--px-x': '-16px' } as React.CSSProperties}
          >
            <span className="hh-bg-note hh-bg-note-1">
              <FloatingNoteSvg variant="eighth" color="#f59e0b" size={26} />
            </span>
          </span>
          <span
            className="hh-px hh-sec2-dec-2"
            style={{ '--px-y': '-52px', '--px-x': '18px' } as React.CSSProperties}
          >
            <span className="hh-bg-note hh-bg-note-2">
              <SparkleSvg color="#0ea5e9" size={22} />
            </span>
          </span>
          <span
            className="hh-px hh-sec2-dec-3"
            style={{ '--px-y': '60px', '--px-x': '-14px' } as React.CSSProperties}
          >
            <span className="hh-bg-note hh-bg-note-3">
              <FloatingNoteSvg variant="beamed" color="#10b981" size={24} />
            </span>
          </span>
          <span
            className="hh-px hh-sec2-dec-4"
            style={{ '--px-y': '48px', '--px-x': '14px' } as React.CSSProperties}
          >
            <span className="hh-cloud hh-cloud-2">
              <CloudSvg width={124} />
            </span>
          </span>
        </div>

        <div className="hh-sec-inner hh-compose-inner">
          <div className="hh-compose-grid">
            {/* Left: 3 Simple Steps + CTAs */}
            <div className="hh-compose-copy">
              <div className="hh-compose-head hh-stagger hh-stagger-0">
                <span className="hh-sec-badge hh-badge-amber">
                  <SparkleSvg size={14} color="#d97706" />
                  <span>02 · Sáng tác Trang trắng &amp; Tự kéo ghép</span>
                </span>
                <h2 className="hh-sec-title">Xếp khung nhạc như trò chơi ghép hình!</h2>
                <p className="hh-sec-lead">
                  Bắt đầu từ một tờ giấy nhạc tinh khôi, các em tự tay lắp ghép từng mảnh âm nhạc để
                  hiểu trọn vẹn cấu tạo bản nhạc tiểu học.
                </p>
              </div>

              <ol className="hh-steps-list">
                {COMPOSE_STEPS.map((st, idx) => (
                  <li
                    key={st.num}
                    className={`hh-step-item hh-stagger hh-stagger-${idx + 1}`}
                    style={{ '--step-color': st.color } as React.CSSProperties}
                  >
                    <span className="hh-step-num" aria-hidden="true">
                      {st.num}
                    </span>
                    <div className="hh-step-text">
                      <strong>{st.title}</strong>
                      <span>{st.desc}</span>
                    </div>
                  </li>
                ))}
              </ol>

              <div className="hh-compose-ctas hh-stagger hh-stagger-4">
                <button
                  type="button"
                  className="hh-btn-3d hh-btn-primary"
                  data-home-action="blank-compose"
                  onClick={handleBlankCompose}
                >
                  <span>Mở trang trắng mới →</span>
                </button>
                <button
                  type="button"
                  className="hh-btn-3d hh-btn-soft"
                  data-home-action="resume-compose"
                  onClick={handleResumeCompose}
                >
                  <span>Tiếp tục bài đang viết</span>
                </button>
              </div>
            </div>

            {/* Right: Interactive Mini Living Staff Showcase */}
            <div className="hh-staff-showcase hh-stagger hh-stagger-2">
              <div className="hh-staff-card">
                <div className="hh-staff-card-top">
                  <span className="hh-staff-card-title">
                    Khuông nhạc Sống động · Đô Rê Mi Pha Son La
                  </span>
                  <button type="button" className="hh-scale-btn" onClick={handlePlayMiniScale}>
                    <FloatingNoteSvg variant="beamed" color="#ffffff" size={16} />
                    <span>Nghe chuỗi nốt</span>
                  </button>
                </div>

                {/* Interactive SVG 5-Line Staff + Hopping Rainbow Note Pets */}
                <div className="hh-mini-staff-wrap">
                  <svg
                    viewBox="0 0 460 212"
                    className="hh-mini-staff-svg"
                    role="img"
                    aria-label="Khuông nhạc 5 dòng với 6 Bé Nốt cầu vồng Đô Rê Mi Pha Son La"
                  >
                    {/* Spiral rings */}
                    {[42, 92, 142, 192, 242, 292, 342, 392, 422].map((x) => (
                      <rect key={x} x={x} y="6" width="8" height="16" rx="4" fill="#d9b478" />
                    ))}

                    {/* 5 Crisp Staff Lines */}
                    {[52, 74, 96, 118, 140].map((y) => (
                      <line
                        key={y}
                        x1="22"
                        y1={y}
                        x2="438"
                        y2={y}
                        stroke="#7c6349"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    ))}

                    {/* Barlines */}
                    <line x1="258" y1="52" x2="258" y2="140" stroke="#a68a68" strokeWidth="2" />
                    <line x1="432" y1="52" x2="432" y2="140" stroke="#5b432b" strokeWidth="2" />
                    <line x1="438" y1="52" x2="438" y2="140" stroke="#5b432b" strokeWidth="5" />

                    {/* Playful Treble Clef */}
                    <path
                      d="M52 154 C44 154 40 146 45 140 C50 134 58 139 55 148 C52 158 41 159 39 146 C37 125 61 102 59 68 C58 51 50 44 46 50 C42 56 48 77 55 96 C63 117 60 132 48 132 C36 132 31 120 37 109 C43 98 58 100 62 113"
                      fill="none"
                      stroke="#d9462f"
                      strokeWidth="4.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />

                    {/* Interactive Hopping Rainbow Note Pets perched on their real staff pitches */}
                    {MINI_STAFF_PETS.map((n, idx) => {
                      const popped = activeStaffNote === n.id
                      return (
                        <g
                          key={n.id}
                          className="hh-staff-note-enter"
                          style={{ transitionDelay: `${150 + idx * 75}ms` }}
                        >
                          <g
                            className="hh-staff-pet-node"
                            data-popped={popped ? 'true' : undefined}
                            style={{ animationDelay: `${idx * 0.22}s` }}
                            role="button"
                            tabIndex={0}
                            aria-label={`Nốt ${n.label} — chạm để nghe`}
                            onClick={() => handleStaffNoteTap(n)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                handleStaffNoteTap(n)
                              }
                            }}
                          >
                            {n.ledger && (
                              <line
                                x1={n.x - 24}
                                y1={n.y}
                                x2={n.x + 24}
                                y2={n.y}
                                stroke="#7c6349"
                                strokeWidth="2.4"
                                strokeLinecap="round"
                              />
                            )}
                            {/* Note stem */}
                            <line
                              x1={n.x + 15}
                              y1={n.y}
                              x2={n.x + 15}
                              y2={n.y - 46}
                              stroke={n.shade}
                              strokeWidth="3.2"
                              strokeLinecap="round"
                            />
                            {/* Cute note-pet head */}
                            <ellipse
                              cx={n.x}
                              cy={n.y}
                              rx="18"
                              ry="14.5"
                              transform={`rotate(-12 ${n.x} ${n.y})`}
                              fill={n.color}
                              stroke={n.shade}
                              strokeWidth="2.4"
                            />
                            {/* Gloss highlight */}
                            <ellipse
                              cx={n.x - 5}
                              cy={n.y - 6}
                              rx="6"
                              ry="2.6"
                              transform={`rotate(-18 ${n.x - 5} ${n.y - 6})`}
                              fill="#ffffff"
                              opacity="0.45"
                            />
                            {/* Cute face */}
                            <circle cx={n.x - 5.5} cy={n.y - 1.5} r="2.2" fill="#231914" />
                            <circle cx={n.x + 5.5} cy={n.y - 2} r="2.2" fill="#231914" />
                            <circle cx={n.x - 4.8} cy={n.y - 2.3} r="0.8" fill="#ffffff" />
                            <circle cx={n.x + 6.2} cy={n.y - 2.8} r="0.8" fill="#ffffff" />
                            <path
                              d={`M${n.x - 3.5} ${n.y + 3.5} Q${n.x} ${n.y + 7.5} ${n.x + 4} ${n.y + 3.5}`}
                              fill="none"
                              stroke="#231914"
                              strokeWidth="1.8"
                              strokeLinecap="round"
                            />
                            {/* Pitch pill underneath */}
                            <rect
                              x={n.x - 16}
                              y="182"
                              width="32"
                              height="20"
                              rx="10"
                              fill={n.color}
                            />
                            <text
                              x={n.x}
                              y="196"
                              textAnchor="middle"
                              fontSize="11"
                              fontWeight="800"
                              fill={n.id === 's-mi' ? '#231914' : '#ffffff'}
                              fontFamily="Quicksand, Be Vietnam Pro, sans-serif"
                            >
                              {n.label}
                            </text>
                          </g>
                        </g>
                      )
                    })}
                  </svg>
                </div>

                <div className="hh-staff-hint" role="status" aria-live="polite">
                  <SparkleSvg size={16} color="#f59e0b" />
                  <span>{staffHint}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="hh-prompt-wrap hh-stagger hh-stagger-4">
            <button
              type="button"
              className="hh-scroll-prompt"
              data-scroll-target="2"
              onClick={() => scrollToSection(2)}
              aria-label="Xem Nhạc cụ và Góc Nhạc Cụ bên dưới"
            >
              <span>Xem Nhạc cụ &amp; Góc Nhạc Cụ</span>
              <span className="hh-scroll-arrow hh-scroll-arrow-down" aria-hidden="true">
                ↓
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* =================================================================
          SECTION 3 (100vh): VÒNG XOAY NHẠC CỤ · THƯ VIỆN · GÓC NHẠC CỤ 4.0
          ================================================================= */}
      <section
        ref={section3Ref}
        className="hh-section hh-sec-portals"
        data-section-index="2"
        data-visible={visibleSections[2] ? 'true' : 'false'}
        data-active={activeSection === 2 ? 'true' : 'false'}
        aria-label="Không gian Nhạc cụ, Thư viện và Góc Nhạc Cụ Âm nhạc 4.0"
      >
        {/* Softly feathered golden-lavender twilight festival horizon (backdrop-dusk.webp) */}
        <div className="hh-horizon hh-portals-horizon" aria-hidden="true" />

        {/* Twinkling twilight stars & watercolour festival stickers with scroll parallax */}
        <div className="hh-sky-decor" aria-hidden="true">
          <span
            className="hh-px hh-wc-pos-sec3-star"
            style={{ '--px-y': '-58px', '--px-x': '-16px' } as React.CSSProperties}
          >
            <img
              src={ART.stickers.star}
              alt=""
              className="hh-wc-sticker hh-wc-star"
              draggable={false}
            />
          </span>
          <span
            className="hh-px hh-wc-pos-sec3-notes"
            style={{ '--px-y': '-52px', '--px-x': '16px' } as React.CSSProperties}
          >
            <img
              src={ART.stickers.note}
              alt=""
              className="hh-wc-sticker hh-wc-notes-twilight"
              draggable={false}
            />
          </span>
          <span
            className="hh-px hh-wc-pos-sec3-star-sm"
            style={{ '--px-y': '44px', '--px-x': '-10px' } as React.CSSProperties}
          >
            <img
              src={ART.stickers.star}
              alt=""
              className="hh-wc-sticker hh-wc-star-sm"
              draggable={false}
            />
          </span>
          <span className="hh-twinkle-star hh-twinkle-1">
            <SparkleSvg color="#f59e0b" size={18} />
          </span>
          <span className="hh-twinkle-star hh-twinkle-2">
            <SparkleSvg color="#8b5cf6" size={15} />
          </span>
          <span className="hh-twinkle-star hh-twinkle-3">
            <SparkleSvg color="#fbbf24" size={20} />
          </span>
          <span className="hh-twinkle-star hh-twinkle-4">
            <SparkleSvg color="#ec4899" size={14} />
          </span>
          <span className="hh-twinkle-star hh-twinkle-5">
            <SparkleSvg color="#f59e0b" size={16} />
          </span>
          <span
            className="hh-px hh-sec3-dec-1"
            style={{ '--px-y': '-66px', '--px-x': '-16px' } as React.CSSProperties}
          >
            <span className="hh-bg-note hh-bg-note-1">
              <FloatingNoteSvg variant="beamed" color="#10b981" size={26} />
            </span>
          </span>
          <span
            className="hh-px hh-sec3-dec-2"
            style={{ '--px-y': '-58px', '--px-x': '16px' } as React.CSSProperties}
          >
            <span className="hh-bg-note hh-bg-note-2">
              <FloatingNoteSvg variant="eighth" color="#8b5cf6" size={24} />
            </span>
          </span>
          <span
            className="hh-px hh-sec3-dec-3"
            style={{ '--px-y': '46px', '--px-x': '-14px' } as React.CSSProperties}
          >
            <span className="hh-bg-note hh-bg-note-4">
              <SparkleSvg color="#f59e0b" size={22} />
            </span>
          </span>
        </div>

        <div className="hh-sec-inner hh-portals-inner">
          <header className="hh-portals-head hh-stagger hh-stagger-0">
            <span className="hh-sec-badge hh-badge-mint">
              <SparkleSvg size={14} color="#059669" />
              <span>03 · Khám phá thế giới âm thanh</span>
            </span>
            <h2 className="hh-sec-title">Chọn góc âm nhạc em yêu thích</h2>
            <p className="hh-sec-lead">
              Tập chơi nhiều loại nhạc cụ sống động, mở kho bài hát mẫu tiểu học hoặc ghé thăm Góc
              Nhạc Cụ Âm nhạc 4.0.
            </p>
          </header>

          <nav className="hh-portal-grid" aria-label="Các không gian học âm nhạc">
            {/* Card 1 — Vòng xoay Nhạc cụ */}
            <div className="hh-card-slot hh-stagger hh-stagger-1">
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
                      <InstrumentArt id="piano" size={48} />
                    </span>
                    <span className="hh-inst-slot hh-inst-center">
                      <InstrumentArt id="xylophone" size={64} />
                    </span>
                    <span className="hh-inst-slot hh-inst-right">
                      <InstrumentArt id="sao" size={48} />
                    </span>
                  </div>
                </div>
                <div className="hh-card-body">
                  <h3 className="hh-card-title">Vòng xoay Nhạc cụ</h3>
                  <p className="hh-card-desc">
                    Piano · Mộc cầm · Sáo trúc · Đàn bầu · Bộ gõ — chạm phím nghe âm thanh thật!
                  </p>
                </div>
                <span className="hh-cta">Chơi nhạc cụ →</span>
              </button>
            </div>

            {/* Card 2 — Thư viện bài nhạc */}
            <div className="hh-card-slot hh-stagger hh-stagger-2">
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
                  <h3 className="hh-card-title">Thư viện bài nhạc</h3>
                  <p className="hh-card-desc">
                    Bài của bạn &amp; kho bài mẫu tiểu học quen thuộc, mở lên nghe và chỉnh sửa
                    ngay.
                  </p>
                </div>
                <span className="hh-cta">Mở thư viện →</span>
              </button>
            </div>

            {/* Card 3 — Góc Nhạc Cụ · Âm nhạc 4.0 */}
            <div className="hh-card-slot hh-stagger hh-stagger-3">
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
                  <span className="hh-ext-badge">
                    <span>amnhac.hoangnh.online</span>
                    <ExternalArrowSvg size={12} />
                  </span>
                  <DanTrungArt />
                </div>
                <div className="hh-card-body">
                  <h3 className="hh-card-title">Góc Nhạc Cụ · Âm nhạc 4.0</h3>
                  <p className="hh-card-desc">
                    Khám phá Đàn T&apos;rưng Tây Nguyên và các nhạc cụ truyền thống trên không gian
                    Âm nhạc 4.0.
                  </p>
                </div>
                <span className="hh-cta">
                  <span>Mở Góc Nhạc Cụ</span>
                  <ExternalArrowSvg size={14} />
                </span>
              </a>
            </div>
          </nav>

          {/* Clean Proud Footer Strip + Back-to-Top button */}
          <footer className="hh-footer hh-stagger hh-stagger-4">
            <div className="hh-footer-pill">
              <SparkleSvg size={15} color="#f59e0b" />
              <span>
                Không gian Âm nhạc Sáng tạo · Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy
              </span>
            </div>
            <button
              type="button"
              className="hh-scroll-prompt hh-scroll-prompt-top"
              data-scroll-target="0"
              onClick={() => scrollToSection(0)}
              aria-label="Quay về đầu trang"
            >
              <span>Về đầu trang</span>
              <span className="hh-scroll-arrow hh-scroll-arrow-up" aria-hidden="true">
                ↑
              </span>
            </button>
          </footer>
        </div>
      </section>
    </div>
  )
}
