import { MAX_LINE_BARS, MAX_SCORE_BARS, type MelodyInstrument, type Score } from '@vonhac/contracts'
import {
  addBarToLine,
  barCount,
  clearBar,
  duplicateBar,
  removeBarFromLine,
  removeLine,
  type ScorePageLayout,
} from '@vonhac/core'
import { Minus, Plus, Trash2 } from 'lucide-react'
import {
  apply,
  getEditor,
  isAssemblyReady,
  type SheetAssembly,
  setAssemblyPiece,
} from '@/entities/score'
import type { DragKind } from '@/features/place-note'
import { play, playPhrase, setLoop, setRange, stop } from '@/features/playback'
import { showToast } from '@/shared/lib/toast'
import { Icon } from '@/shared/ui'
import { type Fit, G } from './fit'
import {
  computeTrackBounds,
  type DragDropZone,
  laneGeometry,
  playFanfareChime,
  playSnapChime,
} from './scoreGeometry'

export interface PhraseAnchor {
  idx: number
  sysIndex: number
  from: number
  to: number
  barIndex: number
  leftPx: number
  topPx: number
}

/** Static HTML Phrase Cards & Unified Integrated Track Bands behind the notation SVG. */
export function TrackBandsBackdrop({
  pg,
  metrics: m,
  scale: s,
  score,
  melodyHidden,
  showLaneColumn,
  laneColW,
  cardPadX,
  primaryTrackId,
  activeMelodyId,
  activeDragKind,
  resolveSysPrimaryInst,
}: {
  pg: ScorePageLayout
  metrics: Fit['layout']['metrics']
  scale: number
  score: Score
  melodyHidden: boolean
  showLaneColumn: boolean
  laneColW: number
  cardPadX: number
  primaryTrackId: string
  activeMelodyId: string
  activeDragKind: DragKind | null
  resolveSysPrimaryInst: (sysIndex: number) => MelodyInstrument | null
}) {
  return (
    <div className="sv-cards-bg" aria-hidden="true">
      {pg.systems.map((sys) => {
        const lastB = sys.bars[sys.bars.length - 1]
        const staffRightEdge = lastB ? lastB.x + lastB.width : sys.staff.right
        const bounds = computeTrackBounds(sys, m, score.showLyrics, melodyHidden)
        const fallbackGeom = laneGeometry(sys.staff.left)
        const cardLeftPx = showLaneColumn ? -laneColW : Math.round(fallbackGeom.cardX * s)
        const laneLeftPx = showLaneColumn
          ? 0
          : Math.round((melodyHidden ? sys.header.startX - G * 0.4 : fallbackGeom.laneLeft) * s)
        const laneRightPx = Math.round((staffRightEdge + 12) * s)
        const cardRightPx = laneRightPx + cardPadX
        const cardW = Math.max(0, cardRightPx - cardLeftPx)
        const cardTopPx = Math.round(sys.y * s)
        const cardBottomPx = Math.round(
          Math.max(sys.y + sys.height - m.systemGap + 12, bounds.lastRowBottom + 12) * s,
        )
        const cardH = Math.max(0, cardBottomPx - cardTopPx)
        const laneW = Math.max(0, laneRightPx - laneLeftPx)

        const multiMelodies = sys.extraMelodies.length > 0
        const isPrimaryActive = multiMelodies && activeMelodyId === primaryTrackId
        const isPrimaryInactive = multiMelodies && activeMelodyId !== primaryTrackId
        const resolvedPrimaryInst = resolveSysPrimaryInst(sys.index)
        const hasPrimaryBadge =
          showLaneColumn && (resolvedPrimaryInst !== null || activeDragKind?.kind === 'melody')
        const primLaneLeftPx = hasPrimaryBadge ? 0 : Math.round(fallbackGeom.laneLeft * s)
        const primLaneW = Math.max(0, laneRightPx - primLaneLeftPx)

        return (
          <div
            key={`card-${sys.index}`}
            className="phrase-card"
            data-sys-card={sys.index}
            style={{
              left: cardLeftPx,
              top: cardTopPx,
              width: cardW,
              height: cardH,
            }}
          >
            {bounds.primary &&
              (() => {
                const topPx = Math.round(bounds.primary.top * s)
                const heightPx = Math.max(32, Math.round(bounds.primary.bottom * s) - topPx)
                return (
                  <div
                    className="lane-band"
                    data-lane-inst={resolvedPrimaryInst ?? 'reading'}
                    data-band-track={primaryTrackId}
                    data-band-sys={sys.index}
                    data-connected={hasPrimaryBadge ? 'true' : undefined}
                    data-active={isPrimaryActive ? 'true' : undefined}
                    data-inactive={isPrimaryInactive ? 'true' : undefined}
                    style={{
                      left: primLaneLeftPx - cardLeftPx,
                      top: topPx - cardTopPx,
                      width: primLaneW,
                      height: heightPx,
                    }}
                  />
                )
              })()}
            {bounds.extras.map((em) => {
              const isActive = activeMelodyId === em.id
              const topPx = Math.round(em.top * s)
              const heightPx = Math.max(32, Math.round(em.bottom * s) - topPx)
              return (
                <div
                  key={`band-${em.id}`}
                  className="lane-band"
                  data-lane-inst={em.instrument}
                  data-band-track={em.id}
                  data-band-sys={sys.index}
                  data-connected={showLaneColumn ? 'true' : undefined}
                  data-active={isActive ? 'true' : undefined}
                  data-inactive={!isActive ? 'true' : undefined}
                  style={{
                    left: laneLeftPx - cardLeftPx,
                    top: topPx - cardTopPx,
                    width: laneW,
                    height: heightPx,
                  }}
                />
              )
            })}
            {bounds.rhythms.map((rl) => {
              const topPx = Math.round(rl.top * s)
              const heightPx = Math.max(32, Math.round(rl.bottom * s) - topPx)
              return (
                <div
                  key={`rband-${rl.rowId}`}
                  className="lane-band rrow-band"
                  data-lane-inst="perc"
                  data-band-track={rl.rowId}
                  data-band-sys={sys.index}
                  data-connected={showLaneColumn ? 'true' : undefined}
                  style={{
                    left: laneLeftPx - cardLeftPx,
                    top: topPx - cardTopPx,
                    width: laneW,
                    height: heightPx,
                  }}
                />
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

/** Interactive clickable Mid-Assembly Slots + 5 Magnetic Drop Beacons. */
export function AssemblySlotLayer({
  pg,
  metrics: m,
  scale: s,
  score,
  effectiveAssembly,
  dragZone,
  activeDragKind,
  triggerSparkleAtClient,
}: {
  pg: ScorePageLayout
  metrics: Fit['layout']['metrics']
  scale: number
  score: Score
  effectiveAssembly: SheetAssembly
  dragZone: DragDropZone
  activeDragKind: DragKind | null
  triggerSparkleAtClient: (x: number, y: number) => void
}) {
  const firstSys = pg.systems[0]
  if (!firstSys) return null
  const lastSys = pg.systems[pg.systems.length - 1]
  const lastBarOfSheet = lastSys?.bars[lastSys.bars.length - 1]
  const draggingAnyPiece = activeDragKind?.kind === 'piece'

  return (
    <div className="sv-slot-layer">
      {(!effectiveAssembly.hasClef || draggingAnyPiece) && (
        <button
          type="button"
          className="sv-slot-btn sv-slot-clef"
          data-drop-slot="clef"
          data-hot={dragZone?.kind === 'clef-slot' ? 'true' : undefined}
          data-beacon={
            activeDragKind?.kind === 'piece' && activeDragKind.piece === 'clef' ? 'true' : undefined
          }
          data-guide={
            draggingAnyPiece &&
            !(activeDragKind?.kind === 'piece' && activeDragKind.piece === 'clef')
              ? 'true'
              : undefined
          }
          style={{
            left: (firstSys.header.clefX - 4) * s,
            top: (firstSys.staff.topY - G * 0.65) * s,
            width: (m.clefW - 12) * s,
            height: (4 * G + G * 1.3) * s,
          }}
          title="Kéo hoặc bấm để đặt Khóa Son"
          onClick={(e) => {
            const wasReady = isAssemblyReady(getEditor().assembly)
            setAssemblyPiece('hasClef', true)
            triggerSparkleAtClient(e.clientX, e.clientY)
            if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
            else playSnapChime(69)
            showToast('Đã đặt Khóa Son!', 1600)
          }}
        >
          <span className="sv-slot-pill sv-slot-pill-coral">
            {activeDragKind?.kind === 'piece' && activeDragKind.piece === 'clef'
              ? 'Thả Khóa Son'
              : 'Khóa Son'}
          </span>
        </button>
      )}

      {(!effectiveAssembly.hasTimeSig || draggingAnyPiece) && (
        <button
          type="button"
          className="sv-slot-btn sv-slot-timesig"
          data-drop-slot="timesig"
          data-hot={dragZone?.kind === 'timesig-slot' ? 'true' : undefined}
          data-beacon={
            activeDragKind?.kind === 'piece' && activeDragKind.piece === 'timesig'
              ? 'true'
              : undefined
          }
          data-guide={
            draggingAnyPiece &&
            !(activeDragKind?.kind === 'piece' && activeDragKind.piece === 'timesig')
              ? 'true'
              : undefined
          }
          style={{
            left: ((firstSys.header.sigX ?? firstSys.header.clefX + m.clefW) - m.sigW * 0.36) * s,
            top: (firstSys.staff.topY - G * 0.3) * s,
            width: m.sigW * 0.92 * s,
            height: (4 * G + G * 0.6) * s,
          }}
          title="Kéo hoặc bấm để đặt Nhịp điệu"
          onClick={(e) => {
            const wasReady = isAssemblyReady(getEditor().assembly)
            setAssemblyPiece('hasTimeSig', true)
            triggerSparkleAtClient(e.clientX, e.clientY)
            if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
            else playSnapChime(71)
            showToast(`Đã chọn nhịp ${score.timeSig}!`, 1600)
          }}
        >
          <span className="sv-slot-pill sv-slot-pill-blue">
            {activeDragKind?.kind === 'piece' && activeDragKind.piece === 'timesig'
              ? `Thả nhịp ${activeDragKind.sig ?? score.timeSig}`
              : dragZone?.kind === 'timesig-slot'
                ? `Thả nhịp ${dragZone.sig ?? score.timeSig}`
                : 'Nhịp'}
          </span>
        </button>
      )}

      {draggingAnyPiece &&
        pg.systems.map((sys) => {
          const sysLastBar = sys.bars[sys.bars.length - 1]
          if (!sysLastBar) return null
          const isBarlineDrag =
            activeDragKind?.kind === 'piece' && activeDragKind.piece === 'barline'
          const isHot = dragZone?.kind === 'barline-edge' && dragZone.sysIndex === sys.index
          return (
            <div
              key={`slot-bar-${sys.index}`}
              className="sv-slot-btn sv-slot-barline"
              data-drop-slot="barline"
              data-barline-sys={sys.index}
              data-hot={isHot ? 'true' : undefined}
              data-beacon={isBarlineDrag ? 'true' : undefined}
              data-guide={!isBarlineDrag ? 'true' : undefined}
              style={{
                left: (sysLastBar.x + sysLastBar.width - G * 0.5) * s,
                top: (sys.staff.topY - G * 0.35) * s,
                width: G * 1.15 * s,
                height: (4 * G + G * 0.7) * s,
              }}
            >
              <span className="sv-slot-pill sv-slot-pill-blue">+ Ô nhịp</span>
            </div>
          )
        })}

      {(!effectiveAssembly.hasEndBar || draggingAnyPiece) && lastSys && lastBarOfSheet && (
        <button
          type="button"
          className="sv-slot-btn sv-slot-endbar"
          data-drop-slot="endbar"
          data-hot={dragZone?.kind === 'endbar-slot' ? 'true' : undefined}
          data-beacon={
            activeDragKind?.kind === 'piece' && activeDragKind.piece === 'endbar'
              ? 'true'
              : undefined
          }
          data-guide={
            draggingAnyPiece &&
            !(activeDragKind?.kind === 'piece' && activeDragKind.piece === 'endbar')
              ? 'true'
              : undefined
          }
          style={{
            left: (lastBarOfSheet.x + lastBarOfSheet.width - G * 0.85) * s,
            top: (lastSys.staff.topY - G * 0.35) * s,
            width: G * 1.25 * s,
            height: (4 * G + G * 0.7) * s,
          }}
          title="Kéo hoặc bấm để đặt Vạch kết thúc"
          onClick={(e) => {
            setAssemblyPiece('hasEndBar', true)
            triggerSparkleAtClient(e.clientX, e.clientY)
            playSnapChime(72)
            showToast('Đã đặt Vạch kết thúc!', 1600)
          }}
        >
          <span className="sv-slot-end-tag">
            {activeDragKind?.kind === 'piece' && activeDragKind.piece === 'endbar'
              ? 'Thả Vạch kết thúc'
              : 'Kết thúc'}
          </span>
        </button>
      )}
    </div>
  )
}

/** Phrase badges (Câu 1, Câu 2…) + uniform right-edge 26×26px `+ / − / 🗑` system controls. */
export function PhraseAndEdgeControls({
  pg,
  scale: s,
  cardPadX,
  score,
  normalBars,
  playing,
  phraseAnchors,
  activePhraseIdx,
  loopingPhraseIdx,
  setActivePhraseIdx,
  setLoopingPhraseIdx,
  triggerSparkleAtClient,
}: {
  pg: ScorePageLayout | undefined
  scale: number
  cardPadX: number
  score: Score
  normalBars: number
  playing: boolean
  phraseAnchors: readonly PhraseAnchor[]
  activePhraseIdx: number | null
  loopingPhraseIdx: number | null
  setActivePhraseIdx: (idx: number | null) => void
  setLoopingPhraseIdx: (idx: number | null) => void
  triggerSparkleAtClient: (x: number, y: number) => void
}) {
  return (
    <div
      className="sv-bar-triggers"
      data-playing={playing ? 'true' : undefined}
      aria-hidden={(playing && activePhraseIdx === null) || undefined}
    >
      {phraseAnchors.map((pa) => {
        const isPlayingThis = playing && activePhraseIdx === pa.idx
        const isLoopingThis = playing && loopingPhraseIdx === pa.idx
        return (
          <div
            key={`phrase-${pa.idx}`}
            className="sv-phrase-group"
            data-sys-index={pa.sysIndex}
            data-active-phrase={isPlayingThis ? 'true' : undefined}
            style={{ left: pa.leftPx, top: pa.topPx }}
          >
            <button
              type="button"
              className="sv-phrase-btn"
              data-phrase-index={pa.idx}
              data-phrase-alt={pa.idx % 2 === 1 ? 'true' : undefined}
              data-playing={isPlayingThis ? 'true' : undefined}
              aria-label={isPlayingThis ? `Dừng Câu ${pa.idx + 1}` : `Nghe Câu ${pa.idx + 1}`}
              title={
                isPlayingThis
                  ? `Bấm để dừng Câu ${pa.idx + 1}`
                  : `Bấm để nghe riêng Câu ${pa.idx + 1}`
              }
              onClick={(e) => {
                e.stopPropagation()
                if (isPlayingThis) {
                  stop()
                  setActivePhraseIdx(null)
                  setLoopingPhraseIdx(null)
                  return
                }
                setActivePhraseIdx(pa.idx)
                setLoopingPhraseIdx(null)
                playPhrase(pa.from, pa.to)
              }}
            >
              <Icon name={isPlayingThis ? 'dung' : 'phat'} size={11} />
              <span>Câu {pa.idx + 1}</span>
            </button>
            <button
              type="button"
              className="sv-phrase-loop-btn"
              aria-label={`Lặp Câu ${pa.idx + 1}`}
              aria-pressed={isLoopingThis}
              title={`Lặp lại riêng Câu ${pa.idx + 1}`}
              onClick={(e) => {
                e.stopPropagation()
                if (isLoopingThis) {
                  stop()
                  setRange(null)
                  setLoop(false)
                  setActivePhraseIdx(null)
                  setLoopingPhraseIdx(null)
                  return
                }
                setActivePhraseIdx(pa.idx)
                setLoopingPhraseIdx(pa.idx)
                setRange({ from: pa.from, to: pa.to })
                setLoop(true)
                play()
              }}
            >
              <Icon name="lap-lai" size={11} />
            </button>
          </div>
        )
      })}

      {/* Per-line right-edge + / − / Xóa dòng controls beside EVERY staff line */}
      {pg?.systems.map((sys) => {
        const sysLastBar = sys.bars[sys.bars.length - 1]
        if (!sysLastBar) return null
        const normalInSys = sys.bars.filter((b) => !b.isPickup).length
        const canAddInSys = normalBars < MAX_SCORE_BARS && normalInSys < MAX_LINE_BARS
        const multiLines = pg.systems.length > 1
        return (
          <div
            key={`edge-${sys.index}`}
            className="sv-edge-bar-cluster"
            data-sys-edge={sys.index}
            style={{
              left: Math.round((sysLastBar.x + sysLastBar.width + 12) * s) + cardPadX + 10,
              top: (sys.staff.topY + 2 * G) * s,
            }}
          >
            <button
              type="button"
              className="sv-edge-bar-btn sv-edge-add"
              data-sys-add-bar={sys.index}
              disabled={!canAddInSys}
              aria-label="Thêm 1 ô nhịp"
              title={`Thêm 1 ô nhịp vào Câu ${sys.index + 1} (đang có ${normalInSys} ô)`}
              onClick={(e) => {
                e.stopPropagation()
                const r = addBarToLine(getEditor().score, sys.index)
                if (apply(r)) {
                  playSnapChime(69)
                  triggerSparkleAtClient(e.clientX, e.clientY)
                  showToast(`Câu ${sys.index + 1}: ${normalInSys + 1} ô nhịp!`, 1400)
                }
              }}
            >
              <Plus size={14} strokeWidth={2.4} aria-hidden="true" />
            </button>

            {barCount(score) > 1 && (
              <button
                type="button"
                className="sv-edge-bar-btn sv-edge-remove"
                data-sys-remove-bar={sys.index}
                aria-label="Bớt 1 ô nhịp"
                title={
                  normalInSys > 1
                    ? `Bớt 1 ô nhịp ở Câu ${sys.index + 1}`
                    : `Xóa ô cuối của Câu ${sys.index + 1}`
                }
                onClick={(e) => {
                  e.stopPropagation()
                  const cur = getEditor().score
                  if (barCount(cur) <= 1) return
                  const r = removeBarFromLine(cur, sys.index)
                  if (apply(r)) {
                    playSnapChime(64)
                    showToast(`Đã bớt 1 ô ở Câu ${sys.index + 1}`, 1400)
                  }
                }}
              >
                <Minus size={14} strokeWidth={2.4} aria-hidden="true" />
              </button>
            )}

            {multiLines && (
              <button
                type="button"
                className="sv-edge-bar-btn sv-edge-del-line"
                data-sys-delete-line={sys.index}
                aria-label={`Xóa Câu ${sys.index + 1}`}
                title={`Xóa toàn bộ Câu ${sys.index + 1}`}
                onClick={(e) => {
                  e.stopPropagation()
                  const r = removeLine(getEditor().score, sys.index)
                  if (apply(r, { select: null })) {
                    playSnapChime(62)
                    showToast(`Đã xóa Câu ${sys.index + 1}`, 1500)
                  }
                }}
              >
                <Trash2 size={13} strokeWidth={2.2} aria-hidden="true" />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}

/** Contextual per-bar actions popover (Nghe ô / Nhân đôi / Xoá ô). */
export function BarActionsPopover({
  barMenu,
  onClose,
}: {
  barMenu: { bar: number; left: number; top: number }
  onClose: () => void
}) {
  return (
    <div
      className="sv-bar-actions"
      style={{ left: barMenu.left, top: barMenu.top }}
      role="toolbar"
      aria-label={`Ô nhịp ${barMenu.bar + 1}`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        className="sv-bar-act"
        onClick={() => {
          const b = barMenu.bar
          onClose()
          setRange({ from: b, to: b })
          play()
        }}
      >
        <Icon name="phat" size={14} />
        <span>Nghe ô</span>
      </button>
      <button
        type="button"
        className="sv-bar-act"
        onClick={() => {
          apply(duplicateBar(getEditor().score, barMenu.bar), { bar: barMenu.bar })
          onClose()
        }}
      >
        <Icon name="sao-chep" size={14} />
        <span>Nhân đôi</span>
      </button>
      <button
        type="button"
        className="sv-bar-act sv-bar-act-danger"
        onClick={() => {
          apply(clearBar(getEditor().score, barMenu.bar), {
            bar: barMenu.bar,
            select: null,
          })
          onClose()
        }}
      >
        <Icon name="xoa" size={14} />
        <span>Xoá ô</span>
      </button>
    </div>
  )
}
