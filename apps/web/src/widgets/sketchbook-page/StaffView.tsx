import {
  CLEF_W,
  type DropTarget,
  dropCheck,
  findNote,
  fitStaff,
  GAP,
  GHOST_H,
  HIT_RADIUS,
  headOffsetTicks,
  hitNote,
  insertionX,
  LEVELS,
  type LevelId,
  locate,
  type MeasureLayout,
  midiToStep,
  type NoteLayout,
  noteColor,
  noteName,
  type Piece,
  pieceHit,
  SIDE_PAD,
  STEM_LEN,
  systemAt,
} from '@vonhac/core'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BeamShape,
  Clef,
  INK,
  Ledgers,
  NoteDrawing,
  RestShape,
  stemX,
  TimeSigShape,
} from '@/entities/note'
import { actions, reportRefusal, useHint, useWiggle } from '@/entities/page'
import { type BuildTile, placeBuild } from '@/features/build-pieces'
import { dropNoteOnStaff, placePaletteOnStaff } from '@/features/nb-place-note'
import { previewNote } from '@/shared/audio/preview'
import { beginPress, type DragPayload, registerDropHandler, useDrag } from '@/shared/lib/drag'
import { useLastPlaced } from '@/shared/lib/fx'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { GhostClef, GhostSig, headerBoxes, Socket } from './StaffPieces'

interface StaffViewProps {
  piece: Piece
  level: LevelId
  /** Fixed drawing width (print). Otherwise the width of the container. */
  fixedWidth?: number
  colorNotes: boolean
  /** Editing on (false for print and read-only). */
  interactive?: boolean
  selectedId?: string | null
  playingId?: string | null
  paletteIndex?: number | null
  /** A placed building piece that is selected (shows a ring). */
  selectedPiece?: { kind: string; row: number } | null
  /** Draw in plain black for printing. */
  print?: boolean
}

/** Size of the staff container: its width, and the height it may use (Infinity when it grows freely). */
function useBox(fixed: number | undefined) {
  const ref = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: fixed ?? 600, h: Number.POSITIVE_INFINITY })
  useEffect(() => {
    if (fixed !== undefined) return
    const el = ref.current
    const parent = el?.parentElement
    if (!el || !parent) return
    const update = () => {
      const cs = getComputedStyle(parent)
      const limited = /(auto|scroll|hidden)/.test(cs.overflowY)
      const pad = Number.parseFloat(cs.paddingTop) + Number.parseFloat(cs.paddingBottom)
      setBox({
        w: Math.floor(el.clientWidth),
        h: limited ? Math.max(0, parent.clientHeight - pad) : Number.POSITIVE_INFINITY,
      })
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    ro.observe(parent)
    return () => ro.disconnect()
  }, [fixed])
  return { ref, ...box, w: fixed ?? box.w }
}

const TILE_OF: Record<string, BuildTile> = {
  row: { kind: 'row' },
  clef: { kind: 'clef' },
  'sig-2/4': { kind: 'sig', sig: '2/4' },
  'sig-3/4': { kind: 'sig', sig: '3/4' },
  end: { kind: 'end' },
}

/** Treble-clef staff built from pieces: strips, clefs, time signature, notes; sockets, ghosts, drag/tap editing. */
export function StaffView({
  piece,
  level,
  fixedWidth,
  colorNotes,
  interactive = true,
  selectedId = null,
  playingId = null,
  paletteIndex = null,
  selectedPiece = null,
  print = false,
}: StaffViewProps) {
  const { ref, w: width, h: maxHeight } = useBox(fixedWidth)
  const svgRef = useRef<SVGSVGElement>(null)
  // The staff is drawn smaller on narrow or short pages instead of scrolling.
  const { scale, layout } = useMemo(
    () => fitStaff(piece, width, fixedWidth !== undefined ? Number.POSITIVE_INFINITY : maxHeight),
    [piece, width, maxHeight, fixedWidth],
  )
  const wiggle = useWiggle()
  const prefs = usePrefs()
  const zoom = print ? 1 : prefs.staffZoom
  const hint = useHint()
  const placed = useLastPlaced()
  const drag = useDrag()
  const ink = print ? '#000' : INK

  const latest = useRef({ layout, level, piece, scale })
  latest.current = { layout, level, piece, scale }
  const suppressClick = useRef(false)

  /** Pointer position in layout coordinates, or null when not over the visible composition. */
  const toLocal = useCallback((cx: number, cy: number): { x: number; y: number } | null => {
    const svg = svgRef.current
    if (!svg) return null
    const over = document.elementFromPoint(cx, cy)
    if (!over?.closest('.composition')) return null
    const r = svg.getBoundingClientRect()
    const k = latest.current.layout.width / r.width
    return { x: (cx - r.left) * k, y: (cy - r.top) * k }
  }, [])

  const spotFor = useCallback(
    (cx: number, cy: number, excludeId?: string): DropTarget | null => {
      const p = toLocal(cx, cy)
      if (!p) return null
      const cur = latest.current
      return locate(cur.layout, p.x, p.y, cur.level, excludeId)
    },
    [toLocal],
  )

  // Drops from the tray (notes and building pieces) or from the page itself.
  useEffect(() => {
    if (!interactive) return
    return registerDropHandler((payload: DragPayload, x, y) => {
      const p = toLocal(x, y)
      if (!p) return false
      if (payload.kind === 'tile') {
        const tile = TILE_OF[payload.tile]
        if (!tile) return false
        if (tile.kind === 'clef') {
          // a clef lands on the strip under the pointer when that strip still lacks one
          const s = systemAt(latest.current.layout, p.y)
          const sys = latest.current.layout.systems[s]
          void placeBuild(sys && !sys.clef ? { kind: 'clef', row: s } : tile)
        } else void placeBuild(tile)
        return true
      }
      if (payload.kind === 'built') return false
      const spot = spotFor(x, y, payload.kind === 'note' ? payload.id : undefined)
      if (!spot) {
        if (latest.current.layout.systems.length === 0) reportRefusal('no-row')
        return false
      }
      if (payload.kind === 'palette') return placePaletteOnStaff(payload.index, spot)
      const loc = findNote(latest.current.piece, payload.id)
      if (!loc) return false
      return dropNoteOnStaff(payload.id, spot, loc.note.midi === null, loc.note.midi)
    })
  }, [interactive, spotFor, toLocal])

  const dragged = drag?.payload
  const dragNoteId = dragged?.kind === 'note' ? dragged.id : undefined

  // Live drop preview while dragging a note over the page.
  const over: DropTarget | null = useMemo(() => {
    if (!drag || !interactive || layout.systems.length === 0) return null
    if (drag.payload.kind !== 'palette' && drag.payload.kind !== 'note') return null
    return spotFor(drag.x, drag.y, dragNoteId)
  }, [drag, interactive, layout, spotFor, dragNoteId])

  const ghostItem = useMemo(() => {
    if (!dragged) return null
    if (dragged.kind === 'palette') {
      const it = LEVELS[level].palette[dragged.index]
      return it && it.kind !== 'bead' ? { ticks: it.ticks, rest: it.kind === 'rest' } : null
    }
    if (dragged.kind !== 'note') return null
    const loc = findNote(piece, dragged.id)
    return loc ? { ticks: loc.note.ticks, rest: loc.note.midi === null } : null
  }, [dragged, level, piece])

  // Sound for each new pitch under the finger while dragging.
  const lastPitch = useRef<number | null>(null)
  const ghostMidi = over && ghostItem && !ghostItem.rest ? over.midi : null
  useEffect(() => {
    if (ghostMidi === null) {
      lastPitch.current = null
      return
    }
    if (lastPitch.current !== null && lastPitch.current !== ghostMidi)
      previewNote(ghostMidi, 1, actions.getState().bpm)
    lastPitch.current = ghostMidi
  }, [ghostMidi])

  // Scroll the composition while something is dragged near its top or bottom edge.
  const dragPos = useRef({ x: 0, y: 0 })
  dragPos.current = { x: drag?.x ?? 0, y: drag?.y ?? 0 }
  const dragging = drag !== null
  useEffect(() => {
    if (!dragging || !interactive) return
    const box = svgRef.current?.closest<HTMLElement>('.composition')
    if (!box) return
    let raf = 0
    const tick = () => {
      const r = box.getBoundingClientRect()
      const { x, y } = dragPos.current
      if (x >= r.left && x <= r.right) {
        if (y >= r.top - 20 && y < r.top + 40) box.scrollTop -= 9
        else if (y <= r.bottom + 20 && y > r.bottom - 40) box.scrollTop += 9
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [dragging, interactive])

  /** Press on the staff: a note or a placed piece starts a tap/drag; on touch, empty staff scrolls. */
  const onPointerDown = (e: React.PointerEvent) => {
    if (!interactive) return
    suppressClick.current = false
    const p = toLocal(e.clientX, e.clientY)
    if (!p) return
    const hit = hitNote(layout, p.x, p.y, Math.max(HIT_RADIUS, 24 / latest.current.scale))
    if (hit) {
      suppressClick.current = true
      beginPress(e, { kind: 'note', id: hit.id }, () => {
        const s = actions.getState()
        if (s.paletteIndex !== null) {
          actions.select(hit.id)
          actions.setPalette(null)
        } else actions.select(s.selectedNoteId === hit.id ? null : hit.id)
      })
      return
    }
    const pc = pieceHit(layout, p.x, p.y)
    if (pc) {
      suppressClick.current = true
      beginPress(e, { kind: 'built', piece: pc.piece, row: pc.row }, () => {
        const sel = actions.getState().selectedPiece
        actions.selectPiece(
          sel && sel.kind === pc.piece && sel.row === pc.row
            ? null
            : { kind: pc.piece, row: pc.row },
        )
      })
      return
    }
    if (e.pointerType === 'touch') panByTouch(e, svgRef.current, suppressClick)
  }

  const onBackgroundClick = (e: React.MouseEvent) => {
    if (!interactive || suppressClick.current) return
    if (paletteIndex === null) {
      actions.select(null)
      return
    }
    const spot = spotFor(e.clientX, e.clientY)
    if (spot) placePaletteOnStaff(paletteIndex, spot)
    else if (layout.systems.length === 0) reportRefusal('no-row')
  }

  const colorOf = (n: NoteLayout): string | null =>
    !print && colorNotes && n.midi !== null ? noteColor(n.midi) : null

  const playhead = playingId
    ? layout.measures.flatMap((m) => m.items).find((i) => i.id === playingId)
    : undefined
  const playheadSystem = playhead
    ? layout.systems[layout.measures[playhead.measure]?.system ?? 0]
    : undefined
  const activeTile = dragged?.kind === 'tile' ? dragged.tile : null
  const pulse = (p: string) => hint?.piece === p
  const snapClass = (id: string) => (placed?.id === id ? 'snap' : undefined)
  const snapKey = (id: string) => `${id}-${placed?.id === id ? placed.nonce : 0}`

  const renderNote = (n: NoteLayout, m: MeasureLayout) => {
    const sys = layout.systems[m.system]
    if (!sys) return null
    const bottomY = sys.bottomY
    const isSel = selectedId === n.id
    const isPlay = playingId === n.id
    const isDragged = dragNoteId === n.id
    const pair = layout.beams.find((b) => b.a.id === n.id || b.b.id === n.id)
    const justPlaced = placed?.id === n.id
    return (
      <g
        key={`${n.id}-${justPlaced ? placed.nonce : 0}`}
        opacity={isDragged ? 0.3 : 1}
        data-note-id={n.id}
        data-midi={n.midi ?? undefined}
      >
        <g
          className={justPlaced ? 'note-pop' : isPlay ? 'note-bounce' : undefined}
          style={{ transformOrigin: `${n.x}px ${n.y}px`, transformBox: 'view-box' }}
        >
          {isPlay && (
            <circle cx={n.x} cy={n.y} r={26} fill="#ffd54f" opacity={0.65} className="note-glow" />
          )}
          {isSel && <circle cx={n.x} cy={n.y} r={28} fill="url(#sel-glow)" className="sel-glow" />}
          {n.step !== null && <Ledgers cx={n.x} step={n.step} bottomY={bottomY} ink={ink} />}
          {n.midi === null ? (
            <RestShape cx={n.x} middleY={n.y} ticks={n.ticks} ink={ink} />
          ) : (
            <NoteDrawing
              cx={n.x}
              cy={n.y}
              ticks={n.ticks}
              up={n.stemUp}
              color={colorOf(n)}
              ink={ink}
              flag={!pair}
            />
          )}
        </g>
      </g>
    )
  }

  const ghost = over && ghostItem ? renderGhost(over, ghostItem) : null
  const ghostBottom = layout.ghostRow?.bottomY ?? 0
  const rowReady = (s: number) => !!piece.build.clefs[s] && piece.build.sig

  return (
    <div ref={ref} className="staff-wrap" data-staff>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: pointer surface; notes are also edited by dragging */}
      <svg
        ref={svgRef}
        width={layout.width * scale * zoom}
        height={layout.height * scale * zoom}
        viewBox={`0 0 ${layout.width} ${layout.height}`}
        role="img"
        aria-label="Khuông nhạc"
        onClick={onBackgroundClick}
        onPointerDown={onPointerDown}
        style={{ touchAction: 'none', display: 'block' }}
      >
        <defs>
          <radialGradient id="sel-glow">
            <stop offset="0" stopColor="#ffd54f" stopOpacity="0.95" />
            <stop offset="0.6" stopColor="#ffd54f" stopOpacity="0.55" />
            <stop offset="1" stopColor="#ffd54f" stopOpacity="0" />
          </radialGradient>
        </defs>
        {layout.systems.map((sys) => {
          const last = layout.measures.filter((m) => m.system === sys.index).at(-1)
          const endX = last ? last.x + last.width : layout.width
          const box = headerBoxes(sys.bottomY)
          const sel = selectedPiece
          const isSel = (k: string) =>
            !print && sel?.kind === k && (k !== 'clef' || sel.row === sys.index)
          return (
            <g key={sys.index} data-system={sys.index} data-piece={`row-${sys.index}`}>
              <g
                key={snapKey(`row-${sys.index}`)}
                className={snapClass(`row-${sys.index}`) ?? 'strip-in'}
              >
                {[0, 1, 2, 3, 4].map((i) => (
                  <line
                    key={i}
                    x1={SIDE_PAD}
                    x2={endX}
                    y1={sys.bottomY - i * GAP}
                    y2={sys.bottomY - i * GAP}
                    stroke={print ? '#000' : '#3a3633'}
                    strokeWidth={1.6}
                  />
                ))}
                <line
                  x1={SIDE_PAD}
                  x2={SIDE_PAD}
                  y1={sys.bottomY}
                  y2={sys.bottomY - 4 * GAP}
                  stroke={ink}
                  strokeWidth={2}
                />
                {!print && sys.index === layout.systems.length - 1 && (
                  <rect
                    x={2}
                    y={sys.bottomY - 4 * GAP}
                    width={SIDE_PAD - 6}
                    height={4 * GAP}
                    rx={5}
                    className="strip-handle"
                  />
                )}
              </g>
              {sys.clef ? (
                <g
                  key={snapKey(`clef-${sys.index}`)}
                  className={snapClass(`clef-${sys.index}`)}
                  data-piece={`clef-${sys.index}`}
                  style={{
                    transformOrigin: `${SIDE_PAD + 30}px ${sys.bottomY - 2 * GAP}px`,
                    transformBox: 'view-box',
                  }}
                >
                  {isSel('clef') && <rect {...box.clef} rx={12} className="piece-sel" />}
                  <Clef x={SIDE_PAD + 8} gLineY={sys.bottomY - GAP} ink={ink} />
                </g>
              ) : (
                !print && (
                  <Socket
                    {...box.clef}
                    piece="clef"
                    pulse={pulse('clef')}
                    hot={activeTile === 'clef'}
                  >
                    <GhostClef x={SIDE_PAD + 8} gLineY={sys.bottomY - GAP} />
                  </Socket>
                )
              )}
              {sys.sigSlot &&
                (sys.sig ? (
                  <g
                    key={snapKey('sig')}
                    className={snapClass('sig')}
                    data-piece="sig"
                    style={{
                      transformOrigin: `${SIDE_PAD + CLEF_W + 18}px ${sys.bottomY - 2 * GAP}px`,
                      transformBox: 'view-box',
                    }}
                  >
                    {isSel('sig') && <rect {...box.sig} rx={10} className="piece-sel" />}
                    <TimeSigShape
                      x={SIDE_PAD + CLEF_W + 4}
                      bottomY={sys.bottomY}
                      sig={piece.timeSig}
                      ink={ink}
                    />
                  </g>
                ) : (
                  !print &&
                  sys.clef && (
                    <Socket
                      {...box.sig}
                      piece="sig"
                      pulse={pulse('sig')}
                      hot={activeTile === 'sig-2/4' || activeTile === 'sig-3/4'}
                    >
                      <GhostSig x={SIDE_PAD + CLEF_W + 4} bottomY={sys.bottomY} />
                    </Socket>
                  )
                ))}
              {!rowReady(sys.index) && !print && <title>Dòng nhạc chưa đủ mảnh</title>}
            </g>
          )
        })}

        {layout.ghostRow && !print && layout.systems.length > 0 && (
          <Socket
            x={SIDE_PAD}
            y={layout.ghostRow.y + 10}
            w={layout.width - SIDE_PAD * 2}
            h={GHOST_H - 24}
            piece="row"
            pulse={pulse('row')}
            hot={activeTile === 'row'}
          >
            <path
              d={`M ${layout.width / 2 - 14} ${layout.ghostRow.y + GHOST_H / 2 - 2} h 28 M ${layout.width / 2} ${layout.ghostRow.y + GHOST_H / 2 - 16} v 28`}
              className="socket-line"
              strokeLinecap="round"
              strokeWidth={5}
            />
          </Socket>
        )}
        {layout.ghostRow && !print && layout.systems.length === 0 && (
          <Socket
            x={SIDE_PAD}
            y={layout.ghostRow.bottomY - 4 * GAP - GAP * 1.5}
            w={layout.width - SIDE_PAD * 2}
            h={4 * GAP + GAP * 3}
            piece="row"
            pulse={pulse('row')}
            hot={activeTile === 'row'}
          >
            {[0, 1, 2, 3, 4].map((i) => (
              <line
                key={i}
                x1={SIDE_PAD + 14}
                x2={layout.width - SIDE_PAD - 14}
                y1={ghostBottom - i * GAP}
                y2={ghostBottom - i * GAP}
                className="socket-line"
              />
            ))}
          </Socket>
        )}

        {layout.measures.map((m) => {
          const sys = layout.systems[m.system]
          if (!sys) return null
          const w = wiggle?.measure === m.index ? wiggle.nonce : 0
          const free = m.cap - m.used
          const ready = rowReady(m.system)
          const isTarget = over?.measure === m.index
          const top = sys.bottomY - 4 * GAP
          return (
            <g key={`${m.index}-${w}`} className={w ? 'wiggle' : undefined} data-measure={m.index}>
              {isTarget && ghostItem && ready && (
                <rect
                  x={m.x + 2}
                  y={top - 26}
                  width={m.width - 4}
                  height={4 * GAP + 52}
                  rx={12}
                  fill={over && over.used + ghostItem.ticks > m.cap ? '#e5393522' : '#ffd54f33'}
                />
              )}
              {free > 0 && !print && ready && (
                <rect
                  className="measure-socket"
                  x={m.innerX + m.used * m.unit}
                  y={top - 14}
                  width={free * m.unit}
                  height={4 * GAP + 28}
                  rx={10}
                />
              )}
              {!print && interactive && ready && (
                <g
                  className="m-badge"
                  data-sel={
                    prefs.fromMeasure !== null &&
                    m.index >= prefs.fromMeasure &&
                    m.index <= (prefs.toMeasure ?? prefs.fromMeasure)
                  }
                  data-measure-badge={m.index}
                  role="button"
                  aria-label={`Ô nhịp ${m.index + 1}`}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation()
                    actions.select(null)
                    const single = prefs.fromMeasure === m.index && prefs.toMeasure === null
                    setPrefs(
                      single
                        ? { fromMeasure: null, toMeasure: null }
                        : { fromMeasure: m.index, toMeasure: null },
                    )
                  }}
                >
                  <circle cx={m.x + m.width / 2} cy={top - 34} r={14} />
                  <text x={m.x + m.width / 2} y={top - 29} textAnchor="middle">
                    {m.index + 1}
                  </text>
                </g>
              )}
              {m.items.map((n) => renderNote(n, m))}
              {m.barlines && (
                <line
                  className="barline-in"
                  x1={m.x + m.width}
                  x2={m.x + m.width}
                  y1={sys.bottomY}
                  y2={top}
                  stroke={ink}
                  strokeWidth={2}
                />
              )}
            </g>
          )
        })}

        {layout.systems.map((sys) => {
          const last = layout.measures.filter((m) => m.system === sys.index).at(-1)
          if (!last) return null
          const x = last.x + last.width
          const top = sys.bottomY - 4 * GAP
          const isLastRow = sys.index === layout.systems.length - 1
          if (sys.end) {
            const selEnd = !print && selectedPiece?.kind === 'end'
            return (
              <g
                key={snapKey('end')}
                data-piece="end"
                className={snapClass('end')}
                style={{
                  transformOrigin: `${x}px ${sys.bottomY - 2 * GAP}px`,
                  transformBox: 'view-box',
                }}
              >
                {selEnd && (
                  <rect
                    x={x - 10}
                    y={top - 14}
                    width={24}
                    height={4 * GAP + 28}
                    rx={8}
                    className="piece-sel"
                  />
                )}
                <line x1={x} x2={x} y1={sys.bottomY} y2={top} stroke={ink} strokeWidth={2} />
                <line
                  x1={x + 5}
                  x2={x + 5}
                  y1={sys.bottomY}
                  y2={top}
                  stroke={ink}
                  strokeWidth={5}
                />
              </g>
            )
          }
          if (!print && isLastRow && piece.build.sig) {
            return (
              <Socket
                key="end-socket"
                x={x - 4}
                y={top - 14}
                w={22}
                h={4 * GAP + 28}
                piece="end"
                pulse={pulse('end')}
                hot={activeTile === 'end'}
              />
            )
          }
          return null
        })}

        {layout.beams.map((b) => {
          const sys = layout.systems[layout.measures[b.a.measure]?.system ?? 0]
          if (!sys) return null
          const xa = stemX(b.a.x, b.up)
          const xb = stemX(b.b.x, b.up)
          const tip = b.up ? Math.min(b.a.y, b.b.y) - STEM_LEN : Math.max(b.a.y, b.b.y) + STEM_LEN
          return (
            <g
              key={`${b.a.id}-${b.b.id}`}
              opacity={dragNoteId && (dragNoteId === b.a.id || dragNoteId === b.b.id) ? 0.3 : 1}
            >
              {[b.a, b.b].map((n) => (
                <line
                  key={n.id}
                  x1={stemX(n.x, b.up)}
                  x2={stemX(n.x, b.up)}
                  y1={n.y}
                  y2={tip}
                  stroke={colorOf(n) ?? ink}
                  strokeWidth={2.4}
                />
              ))}
              <BeamShape
                xa={xa}
                xb={xb}
                tipY={tip}
                up={b.up}
                ink={ink}
                colorA={colorOf(b.a)}
                colorB={colorOf(b.b)}
              />
            </g>
          )
        })}

        {playhead && playheadSystem && (
          <rect
            className="playhead"
            x={-20}
            y={-GAP * 0.8}
            width={40}
            height={4 * GAP + GAP * 1.6}
            rx={20}
            fill="url(#glow)"
            style={{
              transform: `translate(${playhead.x}px, ${playheadSystem.bottomY - 4 * GAP}px)`,
            }}
          />
        )}
        <defs>
          <radialGradient id="glow">
            <stop offset="0" stopColor="#ffd54f" stopOpacity="0.75" />
            <stop offset="1" stopColor="#ffd54f" stopOpacity="0" />
          </radialGradient>
        </defs>

        {ghost}
      </svg>
    </div>
  )

  function renderGhost(t: DropTarget, item: { ticks: number; rest: boolean }) {
    const m = layout.measures[t.measure]
    const sys = layout.systems[t.system]
    if (!m || !sys) return null
    const allowed = dropCheck(piece, t.measure, level) === null
    const fits = allowed && t.used + item.ticks <= m.cap
    const left = insertionX(m, t.startTick)
    const cx = left + headOffsetTicks(item.ticks) * m.unit
    const gStep = midiToStep(t.midi) ?? 0
    const cy = item.rest ? sys.bottomY - 2 * GAP : sys.bottomY - (gStep * GAP) / 2
    const colour = fits ? INK : '#e53935'
    return (
      <g pointerEvents="none" opacity={fits ? 0.75 : 0.5}>
        <line
          x1={left}
          x2={left}
          y1={sys.bottomY - 4 * GAP - 20}
          y2={sys.bottomY + 20}
          stroke={fits ? '#1e88e5' : '#e53935'}
          strokeWidth={3}
          strokeLinecap="round"
        />
        {item.rest ? (
          <RestShape cx={cx} middleY={cy} ticks={item.ticks} ink={colour} />
        ) : (
          <>
            <Ledgers cx={cx} step={gStep} bottomY={sys.bottomY} ink={colour} />
            <NoteDrawing
              cx={cx}
              cy={cy}
              ticks={item.ticks}
              up={gStep < 4}
              ink={colour}
              color={colorNotes ? noteColor(t.midi) : null}
            />
            <g transform={`translate(${cx + 26} ${cy - 22})`}>
              <rect
                x={-4}
                y={-17}
                rx={12}
                width={Math.max(46, noteName(t.midi).length * 14 + 16)}
                height={28}
                fill="#fffdf8"
                stroke="#bea886"
                strokeWidth={1.5}
              />
              <text
                x={8}
                y={3}
                fontFamily="Quicksand, sans-serif"
                fontWeight={700}
                fontSize={16}
                fill={INK}
              >
                {noteName(t.midi)}
              </text>
            </g>
          </>
        )}
      </g>
    )
  }
}

/** Nearest ancestor that can scroll vertically right now (the composition, else the page area). */
function scrollParent(el: Element | null): HTMLElement | null {
  for (let n = el?.parentElement ?? null; n; n = n.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(n).overflowY) && n.scrollHeight > n.clientHeight + 1)
      return n
  }
  return null
}

/**
 * Touch scrolling that starts on empty staff (the staff itself must not pan natively, or note drags
 * would be cancelled). Scrolls the composition if it overflows, otherwise the page.
 */
function panByTouch(
  e: React.PointerEvent,
  from: Element | null,
  suppressClick: { current: boolean },
): void {
  const box = scrollParent(from)
  if (!box) return
  const id = e.pointerId
  const startY = e.clientY
  const startTop = box.scrollTop
  let panning = false
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return
    const dy = ev.clientY - startY
    if (!panning && Math.abs(dy) < 8) return
    panning = true
    suppressClick.current = true
    box.scrollTop = startTop - dy
  }
  const end = (ev: PointerEvent) => {
    if (ev.pointerId !== id) return
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', end)
    window.removeEventListener('pointercancel', end)
  }
  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', end)
  window.addEventListener('pointercancel', end)
}
