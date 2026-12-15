import type { CSSProperties, KeyboardEvent } from 'react'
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

interface InstrumentPickerMeta {
  readonly fullName: string
  readonly subtitle: string
  readonly accent: string
  readonly tint: string
}

const PICKER_META: Record<PlaygroundInstrumentId, InstrumentPickerMeta> = {
  piano: {
    fullName: 'Đàn Piano Cầu Vồng',
    subtitle: '3 quãng · Đô 3 – Đô 6',
    accent: '#ef4444',
    tint: '#fff1f2',
  },
  xylophone: {
    fullName: 'Mộc Cầm Gỗ',
    subtitle: '3 quãng · Đô 3 – Đô 6',
    accent: '#f59e0b',
    tint: '#fffbeb',
  },
  sao: {
    fullName: 'Sáo Trúc Việt',
    subtitle: '3 quãng · Đô 3 – Đô 6',
    accent: '#10b981',
    tint: '#ecfdf5',
  },
  'dan-bau': {
    fullName: 'Đàn Bầu Độc Huyền',
    subtitle: '3 quãng · Đô 3 – Đô 6',
    accent: '#8b5cf6',
    tint: '#f5f3ff',
  },
  percussion: {
    fullName: 'Bộ Gõ Tiểu Học',
    subtitle: '8 nhạc cụ gõ lớp học',
    accent: '#d97706',
    tint: '#fef3c7',
  },
}

/**
 * Retained helper for modular slot offset calculation (used by unit tests).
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

/**
 * Direct 1-Tap 5-Instrument Studio Picker ("Chọn nhạc cụ") for Mode 2.
 * - Desktop: sleek 244px vertical 5-card list freeing +92px extra width for the music staff.
 * - Tablet / Phone (<= 960px): compact single-row horizontal 5-chip strip (~52px tall).
 * - Full keyboard navigation (ArrowUp/Down/Left/Right, Home/End).
 * - Only GPU `transform` and `opacity` animate; respects `prefers-reduced-motion`.
 */
export function InstrumentWheel({
  activeInstrument,
  onSelect,
  instruments = PLAYGROUND_INSTRUMENTS,
}: InstrumentWheelProps) {
  const total = instruments.length
  const activeIdx = Math.max(
    0,
    instruments.findIndex((inst) => inst.id === activeInstrument),
  )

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
    <section className="fp-wheel-card fp-picker-card" aria-label="Chọn nhạc cụ">
      <header className="fp-wheel-head">
        <span className="fp-wheel-badge">Chọn nhạc cụ</span>
        <span className="fp-wheel-count-pill">{total} âm sắc</span>
      </header>

      <div
        className="fp-picker-list"
        role="tablist"
        aria-label="Danh sách 5 nhạc cụ"
        onKeyDown={handleTabListKeyDown}
      >
        {instruments.map((inst) => {
          const isActive = inst.id === activeInstrument
          const meta = PICKER_META[inst.id]
          const itemStyle = {
            ['--picker-accent' as string]: meta.accent,
            ['--picker-tint' as string]: meta.tint,
          } as CSSProperties

          return (
            <button
              key={inst.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={inst.label}
              tabIndex={isActive ? 0 : -1}
              data-instrument-tab={inst.id}
              data-instrument={inst.id}
              data-active={isActive ? 'true' : undefined}
              className="fp-picker-item"
              style={itemStyle}
              onClick={() => onSelect(inst.id)}
            >
              <span className="fp-picker-disc" aria-hidden="true">
                <InstrumentArt id={inst.artId} size={28} />
              </span>
              <span className="fp-picker-copy">
                <strong
                  className={isActive ? 'fp-picker-name fp-wheel-showcase-name' : 'fp-picker-name'}
                >
                  {meta.fullName}
                </strong>
                <span className="fp-picker-sub">{meta.subtitle}</span>
              </span>
              <span className="fp-picker-short">{inst.label}</span>
              <span className="fp-picker-active-dot" aria-hidden="true" />
            </button>
          )
        })}
      </div>
    </section>
  )
}
