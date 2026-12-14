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
  [-2]: -69,
  [-1]: -39,
  0: 0,
  1: 39,
  2: 69,
}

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
  const total = instruments.length
  const activeIdx = Math.max(
    0,
    instruments.findIndex((inst) => inst.id === activeInstrument),
  )
  const activeMeta = instruments[activeIdx] ?? instruments[0]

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

  return (
    <section className="fp-wheel-card" aria-label="Vòng xoay nhạc cụ">
      <header className="fp-wheel-head">
        <span className="fp-wheel-badge">Vòng xoay nhạc cụ</span>
        <span className="fp-wheel-count-pill">{total} âm sắc</span>
      </header>

      <div className="fp-wheel-stage">
        {/* Semicircular wooden/parchment half-wheel dome + concentric dashed orbit arcs */}
        <svg
          className="fp-wheel-bg-svg"
          viewBox="0 0 380 210"
          preserveAspectRatio="xMidYMax meet"
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <linearGradient id={domeGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fffef8" />
              <stop offset="58%" stopColor="#fbf2dc" />
              <stop offset="100%" stopColor="#f2e2be" />
            </linearGradient>
          </defs>
          {/* Main semicircular dome */}
          <path
            className="fp-wheel-dome"
            d="M 14 202 A 176 176 0 0 1 366 202 L 366 204 Q 366 208 358 208 L 22 208 Q 14 208 14 204 Z"
            fill={`url(#${domeGradId})`}
            stroke="#dfc89a"
            strokeWidth="2.2"
          />
          {/* Outer delicate concentric dashed arc */}
          <path
            className="fp-wheel-arc"
            d="M 42 202 A 148 148 0 0 1 338 202"
            fill="none"
            stroke="#d8bf8e"
            strokeWidth="1.5"
            strokeDasharray="4 5"
          />
          {/* Inner delicate concentric dashed arc */}
          <path
            className="fp-wheel-arc"
            d="M 86 202 A 104 104 0 0 1 294 202"
            fill="none"
            stroke="#e2cca0"
            strokeWidth="1.3"
            strokeDasharray="3 5"
          />
          {/* Golden 12 o'clock pointer triangle */}
          <polygon
            className="fp-wheel-pointer"
            points="190,26 181,12 199,12"
            fill="#eab308"
            stroke="#b45309"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <polygon points="190,23 184.5,14 195.5,14" fill="#10b981" opacity="0.65" />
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
                  <InstrumentArt id={inst.artId} size={slot.isActive ? 38 : 28} />
                </span>
                <span className="fp-wheel-caption">{inst.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Bottom center: prev button + vibrant emerald spin pill + next button */}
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
              <InstrumentArt id={activeMeta.artId} size={24} />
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
    </section>
  )
}
