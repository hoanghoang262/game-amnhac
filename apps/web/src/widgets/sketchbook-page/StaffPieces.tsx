import { CLEF_W, G_CLEF, GAP, SIDE_PAD, SIG_W, TIME_2, TIME_3, TIME_4 } from '@vonhac/core'
import { FONT_SCALE } from '@/entities/note'

interface SocketProps {
  x: number
  y: number
  w: number
  h: number
  /** The piece that belongs here (used by the hint pulse and the drag highlight). */
  piece: string
  pulse?: boolean
  hot?: boolean
  children?: React.ReactNode
}

/** A glowing dashed "ghost socket" where the next jigsaw piece snaps in. */
export function Socket({ x, y, w, h, piece, pulse, hot, children }: SocketProps) {
  return (
    <g
      className="socket"
      data-socket={piece}
      data-pulse={!!pulse}
      data-hot={!!hot}
      pointerEvents="none"
    >
      <rect x={x} y={y} width={w} height={h} rx={14} className="socket-box" />
      {children}
    </g>
  )
}

/** Faint preview of the clef inside its socket. */
export function GhostClef({ x, gLineY }: { x: number; gLineY: number }) {
  return (
    <path
      d={G_CLEF}
      className="socket-glyph"
      transform={`translate(${x} ${gLineY}) scale(${FONT_SCALE})`}
    />
  )
}

/** Faint "?" digits inside the time-signature socket. */
export function GhostSig({ x, bottomY }: { x: number; bottomY: number }) {
  return (
    <>
      <path
        d={TIME_2}
        className="socket-glyph"
        transform={`translate(${x} ${bottomY - 3 * GAP}) scale(${FONT_SCALE})`}
      />
      <path
        d={TIME_4}
        className="socket-glyph"
        transform={`translate(${x} ${bottomY - GAP}) scale(${FONT_SCALE})`}
      />
    </>
  )
}

/** Geometry of the header sockets of one strip (layout coordinates). */
export function headerBoxes(bottomY: number) {
  const top = bottomY - 4 * GAP
  return {
    clef: { x: SIDE_PAD + 2, y: top - GAP * 1.5, w: CLEF_W - 6, h: 4 * GAP + GAP * 3 },
    sig: { x: SIDE_PAD + CLEF_W, y: top - GAP * 0.5, w: SIG_W - 4, h: 4 * GAP + GAP },
  }
}

export { TIME_3 }
