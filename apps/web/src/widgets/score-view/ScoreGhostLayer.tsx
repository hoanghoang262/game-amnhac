import { midiToStep, noteName } from '@vonhac/core'
import { type Fit, G } from './fit'
import { Flags, Rest } from './Glyphs'
import {
  type DragDropZone,
  type Ghost,
  REST_SHAPE_LABEL,
  SHORT_SHAPE_LABEL,
  v8PitchColor,
} from './scoreGeometry'

/** Floating hover/drag pitch + shape bubble (`Son · Đen`, `La · Móc đơn`, `Lặng đen`) above the ghost. */
export function NameTag({
  x,
  y,
  p,
  staffTopY,
  staffLeft,
  staffRight,
  text,
  fillOverride,
}: {
  x: number
  y: number
  p: number
  staffTopY: number
  staffLeft: number
  staffRight: number
  text?: string
  fillOverride?: string
}) {
  const label = text ?? `${noteName(p)} ♪`
  const w = Math.max(G * 2.4, G * 0.44 * label.length + G * 1.1)
  const h = G * 1.3
  const flipBelow = y <= staffTopY + G * 0.5
  const cy = flipBelow ? y + G * 1.75 : y - G * 1.75
  const minCx = staffLeft + w / 2 + 4
  const maxCx = Math.max(minCx, staffRight - w / 2 - 4)
  const cx = Math.max(minCx, Math.min(maxCx, x))
  const fill = fillOverride ?? v8PitchColor(p)
  const isLight = !fillOverride && ((p % 12) + 12) % 12 === 4

  return (
    <g className="name-tag" transform={`translate(${cx} ${cy})`}>
      <rect
        className="name-tag-pill"
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={h / 2}
        style={{ fill }}
      />
      <text
        x={0}
        y={G * 0.34}
        textAnchor="middle"
        className="name-tag-text"
        data-light={isLight ? 'true' : 'false'}
      >
        {label}
      </text>
    </g>
  )
}

export function PitchGhost({
  x,
  y,
  p,
  staffTopY,
  staffLeft,
  staffRight,
}: {
  x: number
  y: number
  p: number
  staffTopY: number
  staffLeft: number
  staffRight: number
}) {
  return (
    <g className="ghost" pointerEvents="none">
      <ellipse
        cx={x}
        cy={y}
        rx={G * 0.65}
        ry={G * 0.48}
        transform={`rotate(-24 ${x} ${y})`}
        style={{ fill: v8PitchColor(p) }}
        className="ghost-head"
      />
      <NameTag
        x={x}
        y={y}
        p={p}
        staffTopY={staffTopY}
        staffLeft={staffLeft}
        staffRight={staffRight}
      />
    </g>
  )
}

export function GhostView({
  g,
  tool,
  metrics: m,
}: {
  g: NonNullable<Ghost>
  tool: { base: number; dot: boolean; rest: boolean }
  metrics: Fit['layout']['metrics']
}) {
  if (g.kind === 'note') {
    const showDot = tool.dot && tool.base !== 1 && tool.base !== 16
    if (g.rest) {
      const restLabel = `${REST_SHAPE_LABEL[tool.base] ?? 'Dấu lặng'}${showDot ? ' •' : ''}`
      return (
        <g className="ghost" pointerEvents="none">
          <Rest base={tool.base} x={g.x} midY={g.y} />
          {showDot && (
            <circle
              className="ink-fill"
              cx={g.x + m.headRx + G * 0.55}
              cy={g.y - G * 0.45}
              r={G * 0.17}
            />
          )}
          <NameTag
            x={g.x}
            y={g.y}
            p={g.p}
            staffTopY={g.staffTopY}
            staffLeft={g.staffLeft}
            staffRight={g.staffRight}
            text={restLabel}
            fillOverride="#7c3aed"
          />
        </g>
      )
    }
    const col = v8PitchColor(g.p)
    const step = midiToStep(g.p) ?? 0
    const stemUp = step < 4
    const stemX = g.x + (stemUp ? m.headRx - 1 : -(m.headRx - 1))
    const stemEndY = tool.base < 16 ? g.y + (stemUp ? -G * 3.6 : G * 3.6) : null
    const flags = tool.base === 2 ? 1 : tool.base === 1 ? 2 : 0
    const open = tool.base >= 8
    const shapeLabel = SHORT_SHAPE_LABEL[tool.base] ?? 'Đen'
    const tagText = `${noteName(g.p)} · ${shapeLabel}${showDot ? ' •' : ''}`

    return (
      <g className="ghost" pointerEvents="none">
        {g.ledgers.map((ly) => (
          <line key={ly} x1={g.x - G} x2={g.x + G} y1={ly} y2={ly} className="ledger" />
        ))}
        <circle cx={g.x} cy={g.y} r={G * 0.98} className="ghost-ring" style={{ stroke: col }} />
        {stemEndY !== null && (
          <line className="stem" x1={stemX} x2={stemX} y1={g.y + (stemUp ? -2 : 2)} y2={stemEndY} />
        )}
        {flags > 0 && stemEndY !== null && <Flags it={{ stemX, stemEndY, stemUp }} count={flags} />}
        {open ? (
          <>
            <ellipse
              className="head-outer-dark"
              cx={g.x}
              cy={g.y}
              rx={m.headRx * 1.08 + 1.4}
              ry={m.headRy * 1.08 + 1.4}
              transform={`rotate(-24 ${g.x} ${g.y})`}
            />
            <ellipse
              cx={g.x}
              cy={g.y}
              rx={m.headRx * 1.04}
              ry={m.headRy * 1.04}
              transform={`rotate(-24 ${g.x} ${g.y})`}
              className="ghost-head"
              style={{
                fill: '#fffefb',
                stroke: col,
                strokeWidth: 4.1,
              }}
            />
          </>
        ) : (
          <>
            <ellipse
              cx={g.x}
              cy={g.y}
              rx={m.headRx}
              ry={m.headRy}
              transform={`rotate(-24 ${g.x} ${g.y})`}
              className="ghost-head"
              style={{
                fill: col,
                stroke: '#231914',
                strokeWidth: 1.6,
              }}
            />
            <ellipse
              className="head-gloss"
              cx={g.x - m.headRx * 0.24}
              cy={g.y - m.headRy * 0.28}
              rx={m.headRx * 0.42}
              ry={m.headRy * 0.22}
              transform={`rotate(-24 ${g.x - m.headRx * 0.24} ${g.y - m.headRy * 0.28})`}
            />
          </>
        )}
        {showDot && (
          <circle
            className="ink-fill"
            cx={g.x + m.headRx + G * 0.48}
            cy={step % 2 === 0 ? g.y - G / 2 : g.y}
            r={G * 0.17}
          />
        )}
        <NameTag
          x={g.x}
          y={g.y}
          p={g.p}
          staffTopY={g.staffTopY}
          staffLeft={g.staffLeft}
          staffRight={g.staffRight}
          text={tagText}
        />
      </g>
    )
  }
  if (g.kind === 'slot') {
    return (
      <rect
        className="ghost-slot"
        x={g.x}
        y={g.y}
        width={g.w}
        height={G * 2.7}
        rx={G * 0.4}
        pointerEvents="none"
      />
    )
  }
  return (
    <rect
      className="ghost-lane"
      x={g.x - G * 1.3}
      y={g.y - G * 0.75}
      width={G * 2.6}
      height={G * 1.5}
      rx={G * 0.3}
      pointerEvents="none"
    />
  )
}

/** Floating pill + dashed highlight when dragging an instrument over a staff/percussion lane. */
export function LaneDropOverlay({
  x,
  y,
  w,
  h,
  hot,
  label,
}: {
  x: number
  y: number
  w: number
  h: number
  hot: boolean
  label?: string
}) {
  const pillW = label ? Math.max(150, label.length * 7.6 + 24) : 0
  return (
    <g className="lane-drop-overlay" pointerEvents="none">
      <rect
        className="lane-drop-highlight"
        data-hot={hot ? 'true' : undefined}
        x={x}
        y={y}
        width={w}
        height={h}
        rx={10}
      />
      {hot && label && (
        <g transform={`translate(${x + w / 2} ${y + 16})`}>
          <rect
            className="lane-drop-pill"
            x={-pillW / 2}
            y={-12}
            width={pillW}
            height={24}
            rx={12}
          />
          <text className="lane-drop-pill-txt" x={0} y={4.5} textAnchor="middle">
            {label}
          </text>
        </g>
      )}
    </g>
  )
}

/** Magnetic modifier/accidental drop target ring + pill over a hovered notehead. */
export function ModifierDropOverlay({
  zone,
}: {
  zone: Extract<NonNullable<DragDropZone>, { kind: 'modifier-note' }>
}) {
  return (
    <g className="sv-mod-drop" pointerEvents="none">
      <circle
        className={`sv-mod-ring sv-mod-ring-${zone.modifier}`}
        cx={zone.x}
        cy={zone.y}
        r={G * 1.25}
      />
      <g transform={`translate(${zone.x} ${Math.max(18, zone.y - G * 1.9)})`}>
        <rect
          className={`sv-mod-pill sv-mod-pill-${zone.modifier}`}
          x={-68}
          y={-12}
          width={136}
          height={24}
          rx={12}
        />
        <text className="sv-mod-pill-txt" x={0} y={4.5} textAnchor="middle">
          {zone.label}
        </text>
      </g>
    </g>
  )
}
