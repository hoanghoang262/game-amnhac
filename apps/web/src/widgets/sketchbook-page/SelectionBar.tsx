import { findNote, LEVELS } from '@vonhac/core'
import {
  ArrowDown,
  ArrowUp,
  ChevronsRight,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Ear,
  Play,
  Repeat,
  Trash2,
  X,
} from 'lucide-react'
import { useLayoutEffect, useState } from 'react'
import { actions, reportRefusal, useApp } from '@/entities/page'
import { removeBuilt } from '@/features/build-pieces'
import { startPlayback } from '@/features/nb-playback'
import { previewNote } from '@/shared/audio/preview'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { IconButton } from '@/shared/ui'

/** Position of the selected note inside `.page-paper` (px), or null when it is not on screen. */
function useNotePos(id: string | null, dep: unknown) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-measure when the piece changes
  useLayoutEffect(() => {
    if (!id) return setPos(null)
    const measure = () => {
      const el = document.querySelector<HTMLElement>(`.composition [data-note-id="${id}"]`)
      const host = document.querySelector<HTMLElement>('.page-paper')
      if (!el || !host) return setPos(null)
      const a = el.getBoundingClientRect()
      const h = host.getBoundingClientRect()
      setPos({ x: a.left - h.left + a.width / 2, y: a.bottom - h.top })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [id, dep])
  return pos
}

/** Floating card for whatever is selected: a note ("Nghe · Xóa"), a placed piece, or a measure. */
export function SelectionBar() {
  const piece = useApp((s) => s.piece)
  const noteId = useApp((s) => s.selectedNoteId)
  const built = useApp((s) => s.selectedPiece)
  const bpm = useApp((s) => s.bpm)
  const level = useApp((s) => s.level)
  const prefs = usePrefs()
  const note = noteId ? findNote(piece, noteId) : null
  const pos = useNotePos(noteId, piece)
  const from = prefs.fromMeasure
  const to = prefs.toMeasure ?? from

  const step = (d: 1 | -1) => {
    if (note) done(actions.stepNote(note.note.id, d))
  }
  const done = (r: { ok: boolean; reason?: string }) => {
    if (!r.ok) reportRefusal((r.reason ?? 'invalid') as 'invalid')
  }

  if (note) {
    const style = pos ? { left: pos.x, top: pos.y + 6, transform: 'translateX(-50%)' } : undefined
    return (
      <div
        className="sel-bar sel-card"
        style={style}
        role="toolbar"
        aria-label="Nốt đã chọn"
        data-kind="note"
      >
        <button
          type="button"
          className="card-btn"
          aria-label="Nghe"
          onClick={() => previewNote(note.note.midi, note.note.ticks, bpm)}
        >
          <Ear size={22} />
          <span>Nghe</span>
        </button>
        <button
          type="button"
          className="card-btn danger"
          aria-label="Xóa nốt"
          onClick={() => actions.removeNote(note.note.id)}
        >
          <Trash2 size={22} />
          <span>Xóa</span>
        </button>
        {note.note.midi !== null && (
          <>
            <IconButton label="Cao lên" icon={<ArrowUp size={18} />} onClick={() => step(1)} />
            <IconButton
              label="Thấp xuống"
              icon={<ArrowDown size={18} />}
              onClick={() => step(-1)}
            />
          </>
        )}
      </div>
    )
  }
  if (built) {
    return (
      <div className="sel-bar" role="toolbar" aria-label="Mảnh đã chọn" data-kind="piece">
        <IconButton
          label="Gỡ mảnh"
          icon={<Trash2 size={22} />}
          className="danger"
          onClick={() => void removeBuilt(built.kind, built.row)}
        />
        <IconButton
          label="Bỏ chọn"
          icon={<X size={22} />}
          onClick={() => actions.selectPiece(null)}
        />
      </div>
    )
  }
  if (LEVELS[level].staff && from !== null && to !== null) {
    return (
      <div className="sel-bar" role="toolbar" aria-label="Ô nhịp đã chọn" data-kind="measure">
        <IconButton label="Phát từ đây" icon={<Play size={22} />} onClick={startPlayback} />
        <IconButton
          label="Thêm ô kế"
          icon={<ChevronsRight size={22} />}
          disabled={(to ?? 0) + 1 >= piece.measures.length}
          onClick={() => setPrefs({ toMeasure: (to ?? 0) + 1 })}
        />
        {prefs.toMeasure !== null && (
          <IconButton
            label="Lặp đoạn này"
            icon={<Repeat size={22} />}
            pressed={actions.getState().loop}
            onClick={() => actions.setLoop(!actions.getState().loop)}
          />
        )}
        {from === to && (
          <>
            <IconButton
              label="Chép ô"
              icon={<Copy size={22} />}
              onClick={() => actions.copyMeasure(from)}
            />
            <IconButton
              label="Dán vào ô"
              icon={<ClipboardPaste size={22} />}
              onClick={() => done(actions.pasteMeasure(from))}
            />
            <IconButton
              label="Nhân đôi sang ô kế"
              icon={<CopyPlus size={22} />}
              onClick={() => done(actions.duplicateMeasure(from))}
            />
          </>
        )}
        <IconButton
          label="Bỏ chọn"
          icon={<X size={22} />}
          onClick={() => setPrefs({ fromMeasure: null, toMeasure: null })}
        />
      </div>
    )
  }
  return null
}
