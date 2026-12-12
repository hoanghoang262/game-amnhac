import { lostNotes, type PieceKind, rowCount, type TimeSig } from '@vonhac/core'
import { actions, reportRefusal } from '@/entities/page'
import { audio } from '@/shared/audio'
import { askConfirm } from '@/shared/lib/confirm'
import { bloomAtElement } from '@/shared/lib/fx'

/** Which tray tile is being dragged (the id carried by a `tile` drag payload). */
export type TileId = 'row' | 'clef' | 'sig-2/4' | 'sig-3/4' | 'end'

/** A jigsaw piece from the tray. */
export type BuildTile =
  | { kind: 'row' }
  | { kind: 'clef'; row?: number }
  | { kind: 'sig'; sig: TimeSig }
  | { kind: 'end' }

/**
 * Snap a building piece into place: spring + click + flower. A clef goes to the given row, or the
 * first row without one. Replacing the time signature on a page with notes asks first.
 */
export async function placeBuild(tile: BuildTile): Promise<boolean> {
  const s = actions.getState()
  let r: ReturnType<typeof actions.placeRow>
  let target = ''
  switch (tile.kind) {
    case 'row':
      r = actions.placeRow()
      target = `row-${rowCount(actions.getState().piece) - 1}`
      break
    case 'clef': {
      const row = tile.row ?? s.piece.build.clefs.findIndex((c) => !c)
      r =
        row < 0
          ? { ok: false, reason: s.piece.measures.length === 0 ? 'no-row' : 'invalid' }
          : actions.placeClef(row)
      target = `clef-${row}`
      break
    }
    case 'sig': {
      if (s.piece.build.sig && s.piece.timeSig !== tile.sig && lostNotes(s.piece, 'sig') > 0) {
        const yes = await askConfirm({ icon: '🔄', title: 'Đổi số chỉ nhịp?', confirmLabel: 'Đổi' })
        if (!yes) return false
      }
      r = actions.placeSig(tile.sig)
      target = 'sig'
      break
    }
    case 'end':
      r = actions.placeEnd()
      target = 'end'
      break
  }
  if (!r.ok) {
    if (r.reason !== 'invalid') reportRefusal(r.reason)
    return false
  }
  audio.snap()
  bloomAtElement(`.composition [data-piece="${target}"]`, '#e5646b')
  return true
}

/** Take a placed piece out (asks first when notes would fall off). Undo restores everything. */
export async function removeBuilt(kind: PieceKind, row = 0): Promise<boolean> {
  const s = actions.getState()
  const lost = lostNotes(s.piece, kind, row)
  if (lost > 0) {
    const yes = await askConfirm({
      icon: '🍂',
      title: 'Bỏ mảnh này?',
      confirmLabel: 'Bỏ',
      danger: true,
    })
    if (!yes) return false
  }
  return actions.removePiece(kind, row).ok
}
