import type { PercId } from '@vonhac/contracts'
import {
  addBarToLine,
  addMelodyTrack,
  melodyTrackBars,
  type ScoreHit,
  type ScoreLayout,
  setLineInstrument,
  setMelodyTrackInstrument,
  setNoteDurationOnTrack,
  setTimeSig,
  toggleTieOnTrack,
} from '@vonhac/core'
import { type Dispatch, type RefObject, type SetStateAction, useCallback, useEffect } from 'react'
import {
  apply,
  assembleAll,
  commit,
  getEditor,
  isAssemblyReady,
  select,
  setActiveMelody,
  setAssemblyPiece,
  showStaff,
} from '@/entities/score'
import { toggleNoteAccidental } from '@/features/edit-note'
import { type DragKind, placeAt, registerDropTarget } from '@/features/place-note'
import { setLiveTrack } from '@/features/playback'
import { addRow, setInstrument, tapRhythm } from '@/features/rhythm-edit'
import { audio, previewPerc } from '@/shared/audio'
import { melodyMeta, percMeta } from '@/shared/lib/bandMeta'
import { showToast } from '@/shared/lib/toast'
import { type Fit, G } from './fit'
import {
  computeTrackBounds,
  type DragDropZone,
  type Ghost,
  laneGeometry,
  playFanfareChime,
  playSnapChime,
  sameGhost,
  toggleDottedDuration,
} from './scoreGeometry'

/**
 * Registers the score sheet as the active drop target for all toolbox drag kinds:
 * jigsaw assembly pieces, note values, modifiers, accidentals, melodic instruments, and percussion.
 */
export function useScoreDropTarget({
  paginated,
  fit,
  layout,
  shown,
  showLaneColumn,
  paperRef,
  appendDropRef,
  toVirtual,
  hitAt,
  ghostFor,
  setGhost,
  setDragZone,
  handleAppendSystem,
  triggerSparkleAtClient,
}: {
  paginated: boolean
  fit: Fit | null
  layout: ScoreLayout | undefined
  shown: number
  showLaneColumn: boolean
  paperRef: RefObject<HTMLDivElement | null>
  appendDropRef: RefObject<HTMLButtonElement | null>
  toVirtual: (clientX: number, clientY: number) => { x: number; y: number; inside: boolean } | null
  hitAt: (clientX: number, clientY: number) => ScoreHit | null
  ghostFor: (h: ScoreHit | null, kind?: DragKind) => Ghost
  setGhost: Dispatch<SetStateAction<Ghost>>
  setDragZone: Dispatch<SetStateAction<DragDropZone>>
  handleAppendSystem: () => void
  triggerSparkleAtClient: (clientX: number, clientY: number) => void
}) {
  // Detect if client (x, y) is over an existing melody lane badge or magnetic socket
  const findMelodyBadgeAt = useCallback(
    (clientX: number, clientY: number): { trackId: string; sysIndex: number } | null => {
      const root = paperRef.current
      if (!root) return null
      for (const el of root.querySelectorAll<HTMLElement>(
        '[data-lane-badge-track][data-lane-kind="melody"]',
      )) {
        const r = el.getBoundingClientRect()
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
          const trackId = el.dataset.laneBadgeTrack
          if (!trackId) continue
          const rawSys =
            el.dataset.sysDropMelody ??
            el.dataset.sysBadge ??
            el.closest<HTMLElement>('[data-sys-index]')?.dataset.sysIndex ??
            '0'
          const sysIndex = Number(rawSys)
          return { trackId, sysIndex: Number.isFinite(sysIndex) ? sysIndex : 0 }
        }
      }
      return null
    },
    [paperRef],
  )

  // Detect if client (x, y) is directly over any melody staff lane anywhere across its width
  const findMelodyLaneAt = useCallback(
    (clientX: number, clientY: number): { trackId: string; sysIndex: number } | null => {
      const v = toVirtual(clientX, clientY)
      if (!v?.inside || !layout || layout.melodyHidden) return null
      const pageLayout = layout.pages[shown]
      if (!pageLayout) return null
      const primTid =
        layout.focusedTrackId && layout.focusedTrackId !== 'melody'
          ? layout.focusedTrackId
          : 'melody'
      const showLyrics = getEditor().score.showLyrics
      for (const sys of pageLayout.systems) {
        const lastB = sys.bars[sys.bars.length - 1]
        const left = showLaneColumn ? 0 : laneGeometry(sys.staff.left).laneLeft
        const right = (lastB ? lastB.x + lastB.width : sys.staff.right) + 12
        if (v.x < left || v.x > right) continue
        const bounds = computeTrackBounds(sys, layout.metrics, showLyrics, layout.melodyHidden)
        if (bounds.primary && v.y >= bounds.primary.top && v.y <= bounds.primary.bottom) {
          return { trackId: primTid, sysIndex: sys.index }
        }
        for (const em of bounds.extras) {
          if (v.y >= em.top && v.y <= em.bottom) {
            return { trackId: em.id, sysIndex: sys.index }
          }
        }
      }
      return null
    },
    [toVirtual, layout, shown, showLaneColumn],
  )

  // Find which system line (Câu) a dragged barline piece is targeting
  const findBarlineSystemAt = useCallback(
    (clientX: number, clientY: number): number => {
      const pageLayout = layout?.pages[shown]
      if (!pageLayout || pageLayout.systems.length === 0) return 0
      const v = toVirtual(clientX, clientY)
      if (!v) return pageLayout.systems.length - 1
      let bestSys = pageLayout.systems[pageLayout.systems.length - 1]?.index ?? 0
      let bestDist = Number.POSITIVE_INFINITY
      for (const sys of pageLayout.systems) {
        const cy = sys.staff.topY + 2 * G
        const d = Math.abs(v.y - cy)
        if (d < bestDist) {
          bestDist = d
          bestSys = sys.index
        }
      }
      return bestSys
    },
    [toVirtual, layout, shown],
  )

  // Detect if client (x, y) is directly over any existing percussion lane
  const findPercLaneAt = useCallback(
    (clientX: number, clientY: number): string | null => {
      const v = toVirtual(clientX, clientY)
      if (!v?.inside || !layout) return null
      const pageLayout = layout.pages[shown]
      if (!pageLayout) return null
      for (const sys of pageLayout.systems) {
        const lastB = sys.bars[sys.bars.length - 1]
        const left = layout.melodyHidden
          ? sys.header.startX - G * 0.4 - 10
          : showLaneColumn
            ? 0
            : laneGeometry(sys.staff.left).laneLeft
        const right = (lastB ? lastB.x + lastB.width : sys.staff.right) + 12
        if (v.x < left || v.x > right) continue
        for (const rl of sys.rhythmRows) {
          if (v.y >= rl.top && v.y <= rl.top + rl.height) {
            return rl.rowId
          }
        }
      }
      return null
    },
    [toVirtual, layout, shown, showLaneColumn],
  )

  // Locate an existing melody note within a 30px magnetic snap radius for draggable modifiers & accidentals
  const findNoteAt = useCallback(
    (
      clientX: number,
      clientY: number,
      pitchedOnly = false,
    ): {
      bar: number
      index: number
      trackId: string
      x: number
      y: number
      p: number | null
    } | null => {
      const h = hitAt(clientX, clientY)
      if (h?.kind === 'note' && layout) {
        const sys = layout.systems[h.system]
        if (sys) {
          const trackId = h.trackId ?? 'melody'
          const em =
            layout.focusedTrackId === trackId
              ? undefined
              : trackId === 'melody'
                ? undefined
                : sys.extraMelodies.find((x) => x.id === trackId)
          const notes = em ? em.notes : sys.notes
          const n = notes.find((x) => x.bar === h.bar && x.index === h.index)
          if (n && (!pitchedOnly || n.p !== null)) {
            return { bar: h.bar, index: h.index, trackId, x: n.x, y: n.y, p: n.p }
          }
        }
      }
      // Magnetic proximity snap within 30 CSS px around noteheads
      const v = toVirtual(clientX, clientY)
      const sScale = fit?.s ?? 1
      const pageLayout = layout?.pages[shown]
      if (!v || !layout || !pageLayout) return null
      const radiusV = 30 / Math.max(0.4, sScale)
      const primTid =
        layout.focusedTrackId && layout.focusedTrackId !== 'melody'
          ? layout.focusedTrackId
          : 'melody'
      let best: {
        bar: number
        index: number
        trackId: string
        x: number
        y: number
        p: number | null
        dist: number
      } | null = null
      for (const sys of pageLayout.systems) {
        for (const n of sys.notes) {
          if (pitchedOnly && n.p === null) continue
          const d = Math.hypot(v.x - n.x, v.y - n.y)
          if (d <= radiusV && (!best || d < best.dist)) {
            best = { bar: n.bar, index: n.index, trackId: primTid, x: n.x, y: n.y, p: n.p, dist: d }
          }
        }
        for (const em of sys.extraMelodies) {
          for (const n of em.notes) {
            if (pitchedOnly && n.p === null) continue
            const d = Math.hypot(v.x - n.x, v.y - n.y)
            if (d <= radiusV && (!best || d < best.dist)) {
              best = { bar: n.bar, index: n.index, trackId: em.id, x: n.x, y: n.y, p: n.p, dist: d }
            }
          }
        }
      }
      if (!best) return null
      return {
        bar: best.bar,
        index: best.index,
        trackId: best.trackId,
        x: best.x,
        y: best.y,
        p: best.p,
      }
    },
    [hitAt, toVirtual, fit, layout, shown],
  )

  useEffect(() => {
    if (paginated) return
    const insidePaper = (x: number, y: number) => {
      const r = paperRef.current?.getBoundingClientRect()
      if (!r) return false
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    }
    const insideAppendDrop = (x: number, y: number) => {
      const r = appendDropRef.current?.getBoundingClientRect()
      if (!r) return false
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom
    }

    return registerDropTarget({
      hover: (x, y, kind) => {
        if (!insidePaper(x, y)) {
          setGhost(null)
          setDragZone(null)
          return false
        }
        const ed = getEditor()
        const hasStaff = ed.assembly.hasStaff

        if (kind.kind === 'piece') {
          setGhost(null)
          if (kind.piece === 'staff') {
            setDragZone(
              hasStaff
                ? { kind: 'append-zone', label: 'Thả để thêm Câu mới (+4 ô nhịp)' }
                : { kind: 'blank-sheet', label: 'Thả Khuông nhạc vào đây để bắt đầu Câu 1' },
            )
            return true
          }
          if (kind.piece === 'clef') {
            setDragZone(
              hasStaff
                ? { kind: 'clef-slot' }
                : { kind: 'blank-sheet', label: 'Thả để đặt Khóa Son trên Khuông nhạc' },
            )
            return true
          }
          if (kind.piece === 'timesig') {
            setDragZone(
              hasStaff
                ? { kind: 'timesig-slot', sig: kind.sig }
                : { kind: 'blank-sheet', label: `Thả để đặt nhịp ${kind.sig ?? '2/4'}` },
            )
            return true
          }
          if (kind.piece === 'barline') {
            setDragZone(
              hasStaff
                ? { kind: 'barline-edge', sysIndex: findBarlineSystemAt(x, y) }
                : { kind: 'blank-sheet', label: 'Thả để thêm Ô nhịp' },
            )
            return true
          }
          if (kind.piece === 'endbar') {
            setDragZone(
              hasStaff
                ? { kind: 'endbar-slot' }
                : { kind: 'blank-sheet', label: 'Thả để đặt Vạch kết ||' },
            )
            return true
          }
        }

        if (kind.kind === 'modifier' || kind.kind === 'accidental') {
          setGhost(null)
          if (!hasStaff) {
            setDragZone(null)
            return false
          }
          const isAcc = kind.kind === 'accidental'
          const found = findNoteAt(x, y, isAcc)
          if (!found) {
            setDragZone(null)
            return false
          }
          const mod = isAcc ? kind.accidental : kind.modifier
          const label =
            mod === 'dot'
              ? 'Chấm dôi •'
              : mod === 'tie'
                ? 'Dấu nối ⌒'
                : mod === 'sharp'
                  ? 'Thăng ♯'
                  : mod === 'flat'
                    ? 'Giáng ♭'
                    : 'Bình ♮'
          setDragZone({
            kind: 'modifier-note',
            modifier: mod,
            bar: found.bar,
            index: found.index,
            trackId: found.trackId,
            x: found.x,
            y: found.y,
            label,
          })
          return true
        }

        if (kind.kind === 'melody') {
          setGhost(null)
          const meta = melodyMeta(kind.instrument)
          if (!hasStaff) {
            setDragZone({ kind: 'blank-sheet', label: `Thả để bắt đầu với ${meta.shortName}` })
            return true
          }
          if (insideAppendDrop(x, y)) {
            setDragZone({ kind: 'append-zone', label: `Thả để thêm dòng ${meta.shortName}` })
            return true
          }
          const target = findMelodyBadgeAt(x, y) ?? findMelodyLaneAt(x, y)
          if (target) {
            const perLine = ed.score.extraMelodies.length === 0 && target.trackId === 'melody'
            setDragZone({
              kind: 'melody-lane',
              trackId: target.trackId,
              sysIndex: target.sysIndex,
              instrument: kind.instrument,
              label: perLine
                ? `Gắn ${meta.shortName} cho Câu ${target.sysIndex + 1}`
                : `Đổi dòng này thành ${meta.shortName}`,
            })
            return true
          }
          setDragZone({ kind: 'append-zone', label: `Thả để thêm dòng ${meta.shortName}` })
          return true
        }

        if (kind.kind === 'perc') {
          const percId = kind.id as PercId
          const meta = percMeta(percId)
          setGhost(null)
          if (!hasStaff) {
            setDragZone({ kind: 'blank-sheet', label: `Thả để thêm ${meta.shortName}` })
            return true
          }
          if (insideAppendDrop(x, y)) {
            setDragZone({ kind: 'append-zone', label: `Thả để thêm dòng ${meta.shortName}` })
            return true
          }
          const targetRow = findPercLaneAt(x, y)
          if (targetRow) {
            setDragZone({
              kind: 'perc-lane',
              rowId: targetRow,
              percId,
              label: `Đổi dòng này thành ${meta.shortName}`,
            })
            return true
          }
          setDragZone({ kind: 'append-zone', label: `Thả để thêm dòng ${meta.shortName}` })
          return true
        }

        // kind.kind === 'value'
        if (!hasStaff) {
          setGhost(null)
          setDragZone({ kind: 'blank-sheet', label: 'Thả nốt để tự dựng khung nhạc và đặt nốt!' })
          return true
        }
        setDragZone(null)
        const h = hitAt(x, y)
        const g = ghostFor(h, kind)
        setGhost((cur) => (sameGhost(cur, g) ? cur : g))
        return g !== null && g.kind !== 'lane'
      },

      drop: (x, y, kind) => {
        setGhost(null)
        setDragZone(null)
        if (!insidePaper(x, y)) return false
        const ed = getEditor()
        const wasReady = isAssemblyReady(ed.assembly)

        if (kind.kind === 'piece') {
          if (kind.piece === 'staff') {
            if (!ed.assembly.hasStaff) {
              setAssemblyPiece('hasStaff', true)
              playSnapChime(67)
              triggerSparkleAtClient(x, y)
              showToast('Đã đặt Khuông nhạc!', 1800)
            } else {
              handleAppendSystem()
              triggerSparkleAtClient(x, y)
            }
            return true
          }
          if (kind.piece === 'clef') {
            setAssemblyPiece('hasClef', true)
            triggerSparkleAtClient(x, y)
            if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
            else playSnapChime(69)
            showToast('Đã đặt Khóa Son!', 1800)
            return true
          }
          if (kind.piece === 'timesig') {
            const sig = kind.sig ?? ed.score.timeSig
            apply(setTimeSig(getEditor().score, sig))
            setAssemblyPiece('hasTimeSig', true)
            triggerSparkleAtClient(x, y)
            if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
            else playSnapChime(71)
            showToast(`Đã chọn nhịp ${sig}!`, 1800)
            return true
          }
          if (kind.piece === 'barline') {
            setAssemblyPiece('hasStaff', true)
            const targetSys = findBarlineSystemAt(x, y)
            const r = addBarToLine(getEditor().score, targetSys)
            if (apply(r)) {
              playSnapChime(65)
              triggerSparkleAtClient(x, y)
              showToast(`Đã thêm 1 Ô nhịp vào Câu ${targetSys + 1}!`, 1800)
            }
            return true
          }
          if (kind.piece === 'endbar') {
            setAssemblyPiece('hasEndBar', true)
            triggerSparkleAtClient(x, y)
            if (!wasReady && isAssemblyReady(getEditor().assembly)) playFanfareChime()
            else playSnapChime(72)
            showToast('Đã đặt Vạch kết ||!', 1800)
            return true
          }
        }

        if (kind.kind === 'modifier') {
          const found = findNoteAt(x, y)
          if (!found) return false
          const bars = melodyTrackBars(ed.score, found.trackId)
          const old = bars?.[found.bar]?.[found.index]
          if (!old) return false
          const sel =
            found.trackId === 'melody'
              ? { kind: 'note' as const, bar: found.bar, index: found.index }
              : {
                  kind: 'note' as const,
                  bar: found.bar,
                  index: found.index,
                  trackId: found.trackId,
                }
          select(sel)
          if (kind.modifier === 'dot') {
            const nextD = toggleDottedDuration(old.d)
            if (nextD === null) {
              showToast('Nốt tròn và móc kép không dùng chấm dôi', 1800)
              return false
            }
            if (
              apply(
                setNoteDurationOnTrack(ed.score, found.trackId, found.bar, found.index, nextD),
                { bar: found.bar },
              )
            ) {
              playSnapChime(74)
              triggerSparkleAtClient(x, y)
              const addedDot = nextD > old.d
              showToast(addedDot ? 'Đã thêm chấm dôi •!' : 'Đã bỏ chấm dôi!', 1600)
              return true
            }
            return false
          }
          if (
            apply(toggleTieOnTrack(ed.score, found.trackId, found.bar, found.index), {
              bar: found.bar,
            })
          ) {
            playSnapChime(76)
            triggerSparkleAtClient(x, y)
            showToast(old.tie ? 'Đã bỏ dấu nối!' : 'Đã thêm dấu nối ⌒!', 1600)
            return true
          }
          return false
        }

        if (kind.kind === 'accidental') {
          const found = findNoteAt(x, y, true)
          if (!found) return false
          const sel =
            found.trackId === 'melody'
              ? { kind: 'note' as const, bar: found.bar, index: found.index }
              : {
                  kind: 'note' as const,
                  bar: found.bar,
                  index: found.index,
                  trackId: found.trackId,
                }
          select(sel)
          toggleNoteAccidental(kind.accidental)
          playSnapChime(75)
          triggerSparkleAtClient(x, y)
          const accLabel =
            kind.accidental === 'sharp'
              ? 'Dấu thăng ♯'
              : kind.accidental === 'flat'
                ? 'Dấu giáng ♭'
                : 'Dấu bình ♮'
          showToast(`Đã gắn ${accLabel}!`, 1500)
          return true
        }

        if (kind.kind === 'melody') {
          const meta = melodyMeta(kind.instrument)
          void audio.unlock()
          audio.noteWith(kind.instrument, 72, audio.now() + 0.01, 0.45)
          triggerSparkleAtClient(x, y)
          if (!ed.assembly.hasStaff) {
            const r = setLineInstrument(ed.score, 0, kind.instrument)
            if (r.ok) commit(r.score)
            else apply(setMelodyTrackInstrument(ed.score, 'melody', kind.instrument))
            setLiveTrack('melody', { instrument: kind.instrument })
            assembleAll()
            playFanfareChime()
            showToast(`Đã dựng khung với ${meta.shortName}!`, 1800)
            return true
          }
          const target = insideAppendDrop(x, y)
            ? null
            : (findMelodyBadgeAt(x, y) ?? findMelodyLaneAt(x, y))
          if (target) {
            if (ed.score.extraMelodies.length === 0 && target.trackId === 'melody') {
              const r = setLineInstrument(ed.score, target.sysIndex, kind.instrument)
              if (apply(r)) {
                playSnapChime(72)
                showToast(`Đã gắn ${meta.shortName} cho Câu ${target.sysIndex + 1}!`, 1800)
              }
              return true
            }
            if (apply(setMelodyTrackInstrument(ed.score, target.trackId, kind.instrument))) {
              setLiveTrack(target.trackId, { instrument: kind.instrument })
              playSnapChime(72)
              showToast(`Đã đổi dòng này thành ${meta.shortName}!`, 1800)
            }
            return true
          }
          const beforeIds = new Set(ed.score.extraMelodies.map((m) => m.id))
          const res = addMelodyTrack(ed.score, kind.instrument)
          if (apply(res) && res.ok) {
            showStaff()
            const added = res.score.extraMelodies.find((m) => !beforeIds.has(m.id))
            if (added) setActiveMelody(added.id)
            showToast(`Đã thêm dòng ${meta.shortName}!`, 1800)
          }
          return true
        }

        if (kind.kind === 'perc') {
          const percId = kind.id as PercId
          previewPerc(percId, true)
          triggerSparkleAtClient(x, y)
          if (!ed.assembly.hasStaff) {
            assembleAll()
            addRow(percId)
            showToast(`Đã thêm ${percMeta(percId).shortName}!`, 1800)
            return true
          }
          const targetRow = insideAppendDrop(x, y) ? null : findPercLaneAt(x, y)
          if (targetRow) {
            setInstrument(targetRow, percId)
            playSnapChime(69)
            showToast(`Đã đổi dòng này thành ${percMeta(percId).shortName}!`, 1800)
            return true
          }
          if (addRow(percId)) {
            showToast(`Đã thêm dòng ${percMeta(percId).shortName}!`, 1800)
          }
          return true
        }

        // kind.kind === 'value'
        if (!ed.assembly.hasStaff) {
          assembleAll()
          playFanfareChime()
          triggerSparkleAtClient(x, y)
          return placeAt(0, 0, 60, 'melody')
        }
        const h = hitAt(x, y)
        if (!h) return false
        if (!wasReady) assembleAll()
        if (h.kind === 'staff-position') {
          triggerSparkleAtClient(x, y)
          return placeAt(h.bar, h.tick, h.pitch, h.trackId ?? 'melody')
        }
        if (h.kind === 'rhythm') {
          triggerSparkleAtClient(x, y)
          return tapRhythm(h.row, h.bar, h.tick)
        }
        return false
      },

      leave: () => {
        setGhost(null)
        setDragZone(null)
      },
    })
  }, [
    hitAt,
    ghostFor,
    paginated,
    paperRef,
    appendDropRef,
    setGhost,
    setDragZone,
    findMelodyBadgeAt,
    findMelodyLaneAt,
    findBarlineSystemAt,
    findPercLaneAt,
    findNoteAt,
    handleAppendSystem,
    triggerSparkleAtClient,
  ])
}
