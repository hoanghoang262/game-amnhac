import { ART_BY_NAME } from './art'
import type { IconName } from './meta'
import { FILL_OFFSET, STROKE_WIDTH, TINTS, TONES } from './palette'
import type { IconArt, IconTone, InkPart } from './types'

export interface IconProps {
  name: IconName
  size?: 24 | 32 | 48 | number
  /** Accessible name. Without it the icon is decorative (aria-hidden). */
  title?: string
  className?: string
  tone?: IconTone
}

/** Exhaustive by type: every contract name has art (checked at compile time and in tests). */
const ART = ART_BY_NAME as Record<IconName, IconArt>

const ink = (part: InkPart) => (typeof part === 'string' ? { d: part } : part)

export function Icon({ name, size = 24, title, className, tone = 'ink' }: IconProps) {
  const full = ART[name]
  const art = size <= 28 && full.compact ? { ...full, ...full.compact } : full
  const t = TONES[tone]
  const transform = [art.transform, art.flip ? 'matrix(-1 0 0 1 24 0)' : undefined]
    .filter(Boolean)
    .join(' ')
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
      data-icon={name}
    >
      {title ? <title>{title}</title> : null}
      <g transform={transform || undefined}>
        {art.fills ? (
          <g
            transform={`translate(${FILL_OFFSET[0]} ${FILL_OFFSET[1]})`}
            fill={t.fill}
            fillOpacity={t.fillOpacity}
            stroke="none"
          >
            {art.fills.map(([d, tint]) => (
              <path key={`${tint}${d}`} d={d} fill={t.fill ?? TINTS[tint]} />
            ))}
          </g>
        ) : null}
        <g
          fill="none"
          stroke={t.stroke}
          strokeWidth={STROKE_WIDTH}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {art.ink.map((part) => {
            const p = ink(part)
            return (
              <path
                key={p.d}
                d={p.d}
                fill={p.solid ? t.stroke : undefined}
                strokeDasharray={p.dash}
              />
            )
          })}
        </g>
      </g>
    </svg>
  )
}
