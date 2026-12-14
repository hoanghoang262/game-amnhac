import { type CSSProperties, type KeyboardEvent, useId } from 'react'
import { InstrumentArt } from '@/shared/ui'
import {
  PLAYGROUND_INSTRUMENTS,
  type PlaygroundInstrumentId,
  type PlaygroundInstrumentMeta,
} from './keyboardMap'

export interface InstrumentWheelProps {
  activeInstrument: PlaygroundInstrumentId
  onSelect: (id: PlaygroundInstrumentId) => void
  instruments?: readonly PlaygroundInstrumentMeta[]
}

export interface WheelSlotGeometry {
  readonly delta: number
  readonly angleDeg: number
  readonly sin: number
  readonly cos: number
  readonly isActive: boolean
}

const SLOT_ANGLES_DEG: Record<number, number> = {
  [-2]: -76,
  [-1]: -38,
  0: 0,
  1: 38,
  2: 76,
}

interface WheelShowcaseMeta {
  readonly fullName: string
  readonly subtitle: string
  readonly accent: string
}

const WHEEL_SHOWCASE: Record<PlaygroundInstrumentId, WheelShowcaseMeta> = {
  piano: {
    fullName: 'Đàn Piano Cầu Vồng',
    subtitle: '3 quãng · Đô 3 – Đô 6',
    accent: '#e53935',
  },
  xylophone: {
    fullName: 'Mộc Cầm Gỗ',
    subtitle: '3 quãng · Đô 3 – Đô 6',
    accent: '#f59e0b',
  },
  sao: {
    fullName: 'Sáo Trúc Việt',
    subtitle: '3 quãng · Đô 3 – Đô 6',
    accent: '#10b981',
  },
  'dan-bau': {
    fullName: 'Đàn Bầu Độc Huyền',
    subtitle: '3 quãng · Đô 3 – Đô 6',
    accent: '#8b5cf6',
  },
  percussion: {
    fullName: 'Bộ Gõ Tiểu Học',
    subtitle: 'Gõ tiết tấu lớp học',
    accent: '#d97706',
  },
}

const SPOKE_ANGLES = [-76, -38, 0, 38, 76] as const

/**
 * Compute modular relative slot offset in `[-2, -1, 0, 1, 2]` so the active
 * instrument always sits elevated at 12 o'clock (`delta = 0`) and neighbors
 * fan symmetrically along the semicircular arc.
 */
export function computeWheelSlot(
  index: number,
  activeIndex: number,
  total: number,
): WheelSlotGeometry {
  const half = Math.floor(total / 2)
  const delta = ((index - activeIndex + total + half) % total) - half
  const clamped = Math.max(-2, Math.min(2, delta))
  const angleDeg = SLOT_ANGLES_DEG[clamped] ?? 0
  const rad = (angleDeg * Math.PI) / 180
  return {
    delta: clamped,
    angleDeg,
    sin: Number(Math.sin(rad).toFixed(4)),
    cos: Number(Math.cos(rad).toFixed(4)),
    isActive: clamped === 0,
  }
}

function WheelChevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d={dir === 'left' ? 'M10.2 3.2L5.3 8l4.9 4.8' : 'M5.8 3.2L10.7 8l-4.9 4.8'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function RotateNextIcon() {
  return (
    <svg width="13" height="13" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M13 8a5 5 0 1 1-1.35-3.42"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M13 2.8v2.9h-2.9"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Playful Semicircular Rotary Instrument Wheel ("Vòng xoay nhạc cụ") for Mode 2.
 * All 5 playable instruments orbit along a warm parchment semicircle with the active
 * instrument elevated at 12 o'clock ringed in vibrant emerald green.
 * Only GPU `transform` and `opacity` animate; respects `prefers-reduced-motion`.
 */
export function InstrumentWheel({
  activeInstrument,
  onSelect,
  instruments = PLAYGROUND_INSTRUMENTS,
}: InstrumentWheelProps) {
  const uid = useId().replace(/:/g, '')
  const domeGradId = `fp-wheel-dome-${uid}`
  const rimGradId = `fp-wheel-rim-${uid}`
  const hubGradId = `fp-wheel-hub-${uid}`
  const total = instruments.length
  const activeIdx = Math.max(
    0,
    instruments.findIndex((inst) => inst.id === activeInstrument),
  )
  const activeMeta = instruments[activeIdx] ?? instruments[0]
  const showcase = activeMeta ? WHEEL_SHOWCASE[activeMeta.id] : WHEEL_SHOWCASE.piano

  const stepBy = (delta: -1 | 1) => {
    const nextIdx = (activeIdx + delta + total) % total
    const next = instruments[nextIdx]
    if (next) onSelect(next.id)
  }

  const handleTabListKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault()
      stepBy(-1)
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault()
      stepBy(1)
    } else if (e.key === 'Home') {
      e.preventDefault()
      const first = instruments[0]
      if (first) onSelect(first.id)
    } else if (e.key === 'End') {
      e.preventDefault()
      const last = instruments[total - 1]
      if (last) onSelect(last.id)
    }
  }

  // Hub center in SVG viewBox (380x220) aligned to the turntable orbit origin
  const cx = 190
  const cy = 148

  return (
    <section className="fp-wheel-card" aria-label="Vòng xoay nhạc cụ">
      <header className="fp-wheel-head">
        <span className="fp-wheel-badge">Vòng xoay nhạc cụ</span>
        <span className="fp-wheel-count-pill">{total} âm sắc</span>
      </header>

      {/* Active Instrument Stage Showcase Strip */}
      {activeMeta && (
        <div
          className="fp-wheel-showcase"
          style={{ ['--wheel-accent' as string]: showcase.accent } as CSSProperties}
        >
          <span className="fp-wheel-showcase-dot" aria-hidden="true" />
          <span className="fp-wheel-showcase-art" aria-hidden="true">
            <InstrumentArt id={activeMeta.artId} size={22} />
          </span>
          <span className="fp-wheel-showcase-copy">
            <strong className="fp-wheel-showcase-name">{showcase.fullName}</strong>
            <span className="fp-wheel-showcase-sub">{showcase.subtitle}</span>
          </span>
        </div>
      )}

      <div className="fp-wheel-stage">
        {/* Crafted semicircular wood/ivory/gold turntable dome + sunburst spokes + Hub Rosette */}
        <svg
          className="fp-wheel-bg-svg"
          viewBox="0 0 380 220"
          preserveAspectRatio="xMidYMax meet"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={rimGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#bae6fd" />
              <stop offset="55%" stopColor="#7dd3fc" />
              <stop offset="100%" stopColor="#38bdf8" />
            </linearGradient>
            <radialGradient id={domeGradId} cx="50%" cy="68%" r="68%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="54%" stopColor="#f4faff" />
              <stop offset="86%" stopColor="#e6f4fe" />
              <stop offset="100%" stopColor="#d5ecfc" />
            </radialGradient>
            <radialGradient id={hubGradId} cx="50%" cy="38%" r="65%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="65%" stopColor="#e0f2fe" />
              <stop offset="100%" stopColor="#bae6fd" />
            </radialGradient>
          </defs>

          {/* Outer luminous sky-porcelain turntable bezel + grounded base */}
          <path
            className="fp-wheel-bezel"
            d="M 10 156 A 180 144 0 0 1 370 156 L 370 206 Q 370 216 358 216 L 22 216 Q 10 216 10 206 Z"
            fill={`url(#${rimGradId})`}
            stroke="#7dd3fc"
            strokeWidth="1.6"
          />

          {/* Main luminous sky-porcelain semicircular turntable platter */}
          <path
            className="fp-wheel-dome"
            d="M 18 158 A 172 136 0 0 1 362 158 L 362 203 Q 362 210 354 210 L 26 210 Q 18 210 18 203 Z"
            fill={`url(#${domeGradId})`}
            stroke="#ffffff"
            strokeWidth="1.8"
          />

          {/* Subtle radial sunburst wedges radiating from hub */}
          <g className="fp-wheel-sunburst" opacity="0.58">
            {[-57, -19, 19, 57].map((startDeg, i) => {
              const a1 = ((startDeg - 19) * Math.PI) / 180
              const a2 = (startDeg * Math.PI) / 180
              const rx = 160
              const ry = 124
              const x1 = cx + rx * Math.sin(a1)
              const y1 = cy - ry * Math.cos(a1)
              const x2 = cx + rx * Math.sin(a2)
              const y2 = cy - ry * Math.cos(a2)
              return (
                <path
                  key={startDeg}
                  d={`M ${cx} ${cy} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${rx} ${ry} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)} Z`}
                  fill={i % 2 === 0 ? '#ffffff' : '#e0f2fe'}
                />
              )
            })}
          </g>

          {/* Outer & inner concentric precision orbit rings */}
          <path
            className="fp-wheel-arc"
            d="M 38 158 A 152 120 0 0 1 342 158"
            fill="none"
            stroke="#93c5fd"
            strokeWidth="1.5"
            strokeDasharray="4 5"
          />
          <path
            className="fp-wheel-arc"
            d="M 76 158 A 114 90 0 0 1 304 158"
            fill="none"
            stroke="#bae6fd"
            strokeWidth="1.25"
            strokeDasharray="3 5"
          />
          <path
            className="fp-wheel-arc-inner"
            d="M 114 158 A 76 58 0 0 1 266 158"
            fill="none"
            stroke="#7dd3fc"
            strokeWidth="1.2"
            opacity="0.7"
          />

          {/* 5 delicate radial spoke ticks pointing cleanly to the 5 instrument slots */}
          <g className="fp-wheel-spokes">
            {SPOKE_ANGLES.map((deg) => {
              const rad = (deg * Math.PI) / 180
              const s = Math.sin(rad)
              const c = Math.cos(rad)
              const x1 = cx + 62 * s
              const y1 = cy - 48 * c
              const x2 = cx + 134 * s
              const y2 = cy - 106 * c
              const tx = cx + 150 * s
              const ty = cy - 118 * c
              return (
                <g key={deg}>
                  <line
                    x1={x1.toFixed(1)}
                    y1={y1.toFixed(1)}
                    x2={x2.toFixed(1)}
                    y2={y2.toFixed(1)}
                    stroke={deg === 0 ? '#10b981' : '#7dd3fc'}
                    strokeWidth={deg === 0 ? '2.2' : '1.3'}
                    strokeLinecap="round"
                    opacity={deg === 0 ? '0.72' : '0.65'}
                  />
                  <circle
                    cx={tx.toFixed(1)}
                    cy={ty.toFixed(1)}
                    r={deg === 0 ? 3.2 : 2.3}
                    fill={deg === 0 ? '#10b981' : '#38bdf8'}
                    opacity={deg === 0 ? '0.9' : '0.7'}
                  />
                </g>
              )
            })}
          </g>

          {/* Crafted Sky-Emerald Hub Rosette cradling the lower-center spin dock */}
          <g className="fp-wheel-rosette">
            <ellipse
              cx={cx}
              cy={178}
              rx={128}
              ry={36}
              fill={`url(#${hubGradId})`}
              stroke="#7dd3fc"
              strokeWidth="1.8"
            />
            <ellipse
              cx={cx}
              cy={178}
              rx={121}
              ry={31}
              fill="none"
              stroke="#10b981"
              strokeWidth="1.2"
              strokeDasharray="3 4"
              opacity="0.65"
            />
            {/* Decorative sky-pearl corner rivets on the turntable base */}
            <circle cx={34} cy={196} r={3.2} fill="#38bdf8" stroke="#ffffff" strokeWidth="1" />
            <circle cx={346} cy={196} r={3.2} fill="#38bdf8" stroke="#ffffff" strokeWidth="1" />
          </g>
        </svg>

        {/* Crisp 12 o'clock golden-emerald pointer always perched directly above the active medallion */}
        <svg
          className="fp-wheel-pointer-svg"
          width="20"
          height="14"
          viewBox="0 0 20 14"
          aria-hidden="true"
          focusable="false"
        >
          <polygon
            className="fp-wheel-pointer"
            points="10,13 1.5,1.5 18.5,1.5"
            fill="#eab308"
            stroke="#b45309"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <polygon points="10,10.2 5,3.2 15,3.2" fill="#10b981" opacity="0.78" />
        </svg>

        {/* Orbiting interactive instrument medallions */}
        <div
          className="fp-wheel-orbit"
          role="tablist"
          aria-label="Chọn nhạc cụ"
          onKeyDown={handleTabListKeyDown}
        >
          {instruments.map((inst, idx) => {
            const slot = computeWheelSlot(idx, activeIdx, total)
            const slotStyle = {
              ['--slot-sin' as string]: slot.sin,
              ['--slot-cos' as string]: slot.cos,
            } as CSSProperties

            return (
              <button
                key={inst.id}
                type="button"
                role="tab"
                aria-selected={slot.isActive}
                aria-label={inst.label}
                tabIndex={slot.isActive ? 0 : -1}
                data-instrument-tab={inst.id}
                data-instrument={inst.id}
                data-wheel-slot={slot.delta}
                className="fp-wheel-slot"
                style={slotStyle}
                onClick={() => onSelect(inst.id)}
              >
                <span
                  key={slot.isActive ? `active-${inst.id}` : inst.id}
                  className="fp-wheel-disc"
                  data-active={slot.isActive ? 'true' : undefined}
                  aria-hidden="true"
                >
                  {slot.isActive && (
                    <>
                      <span className="fp-wheel-pop-ring" />
                      <span className="fp-wheel-spark fp-wheel-spark-1" />
                      <span className="fp-wheel-spark fp-wheel-spark-2" />
                      <span className="fp-wheel-spark fp-wheel-spark-3" />
                      <span className="fp-wheel-spark fp-wheel-spark-4" />
                    </>
                  )}
                  <InstrumentArt id={inst.artId} size={slot.isActive ? 36 : 26} />
                </span>
                <span className="fp-wheel-caption">{inst.label}</span>
              </button>
            )
          })}
        </div>

        {/* Nestled inside the Golden-Emerald Hub Rosette at the base of the turntable dome */}
        <div className="fp-wheel-dock">
          <button
            type="button"
            className="fp-wheel-nav-btn"
            aria-label="Nhạc cụ trước"
            title="Xoay sang nhạc cụ trước"
            onClick={() => stepBy(-1)}
          >
            <WheelChevron dir="left" />
          </button>

          {activeMeta && (
            <button
              type="button"
              className="fp-wheel-spin-pill"
              aria-label={`Đang chọn ${activeMeta.label} (${activeIdx + 1}/${total}). Bấm để xoay sang nhạc cụ tiếp theo`}
              title="Bấm để xoay sang nhạc cụ tiếp theo"
              onClick={() => stepBy(1)}
            >
              <span className="fp-wheel-pill-icon" aria-hidden="true">
                <InstrumentArt id={activeMeta.artId} size={22} />
              </span>
              <span className="fp-wheel-pill-copy">
                <span className="fp-wheel-pill-top">
                  <strong className="fp-wheel-pill-name">{activeMeta.label}</strong>
                  <span className="fp-wheel-pill-count">
                    {activeIdx + 1}/{total}
                  </span>
                </span>
                <span className="fp-wheel-pill-sub">
                  <span>Xoay tiếp</span>
                  <RotateNextIcon />
                </span>
              </span>
            </button>
          )}

          <button
            type="button"
            className="fp-wheel-nav-btn"
            aria-label="Nhạc cụ tiếp theo"
            title="Xoay sang nhạc cụ tiếp theo"
            onClick={() => stepBy(1)}
          >
            <WheelChevron dir="right" />
          </button>
        </div>
      </div>
    </section>
  )
}
