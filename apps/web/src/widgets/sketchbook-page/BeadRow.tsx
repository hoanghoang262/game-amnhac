import {
  capacity,
  MAX_ROWS,
  MEASURES_PER_ROW,
  noteName,
  type Piece,
  rowCount,
  slotOfNote,
} from '@vonhac/core'
import { useEffect, useRef, useState } from 'react'
import { Bead, Flower } from '@/entities/note'
import { actions, reportRefusal, useHint } from '@/entities/page'
import { placeBuild } from '@/features/build-pieces'
import { dropBead, placeBead } from '@/features/nb-place-note'
import { beginPress, registerDropHandler, useDrag } from '@/shared/lib/drag'

interface BeadRowProps {
  piece: Piece
  selectedId?: string | null
  playingId?: string | null
  paletteIndex?: number | null // reserved
  selectedPiece?: { kind: string; row: number } | null
  fixedWidth?: number
  print?: boolean
}

function slotAt(x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-slot]')
  return el ? Number(el.dataset.slot) : null
}

/** Lớp 1: bead strings. Each string is 4 measures of 2 slots; the strong beat has a red flower, the weak a yellow one. */
export function BeadRow({
  piece,
  selectedId = null,
  playingId = null,
  selectedPiece = null,
  fixedWidth,
  print = false,
}: BeadRowProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(fixedWidth ?? 600)
  const drag = useDrag()
  const hint = useHint()
  const latest = useRef({ piece })
  latest.current = { piece }

  useEffect(() => {
    if (fixedWidth !== undefined) return
    const el = ref.current
    if (!el) return
    const update = () => setW(Math.floor(el.clientWidth))
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [fixedWidth])

  const width = fixedWidth ?? w
  const per = capacity(piece) / 2
  const rows = rowCount(piece)
  // bead size follows the width: 8 slots + string margins
  const slot = Math.max(36, Math.min(66, Math.floor((width - 70) / (MEASURES_PER_ROW * per)) - 14))

  useEffect(() => {
    if (print) return
    return registerDropHandler((payload, x, y) => {
      if (payload.kind === 'tile') {
        if (payload.tile !== 'row') return false
        void placeBuild({ kind: 'row' })
        return true
      }
      if (payload.kind === 'built') return false
      const s = slotAt(x, y)
      if (s === null) {
        if (
          latest.current.piece.measures.length === 0 &&
          document.elementFromPoint(x, y)?.closest('.composition')
        ) {
          reportRefusal('no-row')
        }
        return false
      }
      if (payload.kind === 'palette') return placeBead(payload.index, s)
      const from = slotOfNote(latest.current.piece, payload.id)
      return from === null ? false : dropBead(from, s)
    })
  }, [print])

  const overSlot = drag && !print ? slotAt(drag.x, drag.y) : null
  const draggedId = drag?.payload.kind === 'note' ? drag.payload.id : null
  const activeTile = drag?.payload.kind === 'tile' ? drag.payload.tile : null

  return (
    <div
      ref={ref}
      className="bead-wrap"
      data-beads
      style={{ '--slot': `${slot}px` } as React.CSSProperties}
    >
      {Array.from({ length: rows }, (_, r) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a string is identified by its position
        <div className="bead-string" key={r} data-piece={`row-${r}`}>
          {!print && r === rows - 1 && (
            <button
              type="button"
              className="string-knot"
              data-selected={selectedPiece?.kind === 'row'}
              aria-label="Sợi dây"
              onPointerDown={(e) =>
                beginPress(e, { kind: 'built', piece: 'row', row: r }, () =>
                  actions.selectPiece(
                    selectedPiece?.kind === 'row' ? null : { kind: 'row', row: r },
                  ),
                )
              }
            />
          )}
          <svg
            className="thread"
            viewBox="0 0 100 20"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M0 10 Q 12.5 2 25 10 T 50 10 T 75 10 T 100 10" />
          </svg>
          {Array.from({ length: MEASURES_PER_ROW }, (_, k) => {
            const mi = r * MEASURES_PER_ROW + k
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: measure position is the identity
              <div className="bead-measure" key={k}>
                {Array.from({ length: per }, (_, si) => {
                  const slotIndex = mi * per + si
                  const note = piece.measures[mi]?.[si]
                  const midi = note?.midi ?? null
                  const id = note?.id ?? null
                  const sel = id !== null && selectedId === id
                  const playing = id !== null && playingId === id
                  const tap = () => {
                    const s = actions.getState()
                    if (s.paletteIndex !== null) placeBead(s.paletteIndex, slotIndex)
                    else actions.select(id && s.selectedNoteId !== id ? id : null)
                  }
                  return (
                    // biome-ignore lint/suspicious/noArrayIndexKey: slot position is the identity
                    <div className="bead-cell" key={si}>
                      <div
                        role="button"
                        tabIndex={print ? -1 : 0}
                        aria-label={
                          midi === null
                            ? `Ô trống ${slotIndex + 1}`
                            : `${noteName(midi)}${midi >= 72 ? ' cao' : ''}, ô ${slotIndex + 1}`
                        }
                        data-slot={slotIndex}
                        data-filled={midi !== null}
                        data-sel={sel}
                        data-playing={playing}
                        data-over={overSlot === slotIndex}
                        data-ghost={draggedId !== null && draggedId === id}
                        className="bead-slot"
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            tap()
                          }
                        }}
                        onClick={print || midi !== null ? undefined : tap}
                        onPointerDown={
                          print || id === null || midi === null
                            ? undefined
                            : (e) => beginPress(e, { kind: 'note', id }, tap)
                        }
                      >
                        {midi !== null && <Bead midi={midi} size={slot} label={noteName(midi)} />}
                      </div>
                      <Flower strong={si === 0} size={Math.max(18, slot * 0.4)} />
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      ))}
      {rows < MAX_ROWS && !print && (
        <div
          className="bead-string ghost"
          data-socket="row"
          data-pulse={hint?.piece === 'row'}
          data-hot={activeTile === 'row'}
        >
          <svg
            className="thread"
            viewBox="0 0 100 20"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M0 10 Q 12.5 2 25 10 T 50 10 T 75 10 T 100 10" />
          </svg>
          {Array.from({ length: MEASURES_PER_ROW * per }, (_, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static decoration
            <span key={i} className="ghost-bead" />
          ))}
        </div>
      )}
    </div>
  )
}
