import type { PaletteItem } from '@vonhac/core'
import { GAP, noteColor, noteInk } from '@vonhac/core'
import { INK, NoteDrawing, RestShape } from './NoteDrawing'

/** Palette picture of a note or rest, drawn with the same shapes as on the staff. */
export function PaletteGlyph({
  item,
  size = 64,
}: {
  item: Exclude<PaletteItem, { kind: 'bead' }>
  size?: number
}) {
  // viewBox sized for a stem-up note: head near the bottom, stem up
  const w = 56
  const h = 108
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      width={(size * w) / h}
      height={size}
      role="img"
      aria-label={item.label}
      className="shrink-0"
    >
      {item.kind === 'note' ? (
        <NoteDrawing cx={22} cy={h - 26} ticks={item.ticks} up />
      ) : (
        <RestShape cx={w / 2} middleY={h / 2 + GAP * 0.2} ticks={item.ticks} ink={INK} />
      )}
    </svg>
  )
}

interface BeadProps {
  midi: number
  size?: number
  label?: string
  className?: string
}

/** A coloured note bead (Lớp 1). Colour and label follow the pitch. */
export function Bead({ midi, size = 56, label, className = '' }: BeadProps) {
  const color = noteColor(midi) ?? '#999'
  // A dot above the name marks the high note (Đô cao), as in the number notation children know.
  const high = midi >= 72
  return (
    <span
      className={`bead ${className}`}
      style={{ width: size, height: size, background: color, color: noteInk(midi) }}
      title={high ? `${label ?? 'Đô'} cao` : undefined}
    >
      {high && <span className="bead-dot" aria-hidden="true" />}
      {label}
      {high && <span className="sr-only"> cao</span>}
    </span>
  )
}

/** Five-petal flower used under bead beats: red = strong beat, yellow = weak beat. */
export function Flower({ strong, size = 24 }: { strong: boolean; size?: number }) {
  const petal = strong ? '#d8382c' : '#f6bd1c'
  const edge = strong ? '#8f2418' : '#b98200'
  const angles = [0, 72, 144, 216, 288]
  return (
    <svg viewBox="-12 -12 24 24" width={size} height={size} aria-hidden="true">
      {angles.map((a) => (
        <ellipse
          key={a}
          cx={0}
          cy={-6}
          rx={4.6}
          ry={5.6}
          fill={petal}
          stroke={edge}
          strokeWidth={0.9}
          transform={`rotate(${a})`}
        />
      ))}
      <circle r={3.4} fill={strong ? '#ffe08a' : '#a65f12'} stroke={edge} strokeWidth={0.8} />
    </svg>
  )
}
