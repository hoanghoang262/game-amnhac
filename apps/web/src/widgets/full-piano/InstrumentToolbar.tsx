import type { ScoreTimeSig } from '@vonhac/contracts'
import { SCORE_TIME_SIGS } from '@vonhac/contracts'
import { type PointerEvent as ReactPointerEvent, useEffect, useRef } from 'react'
import {
  clearDraft,
  type DraftPlayMode,
  type DraftTool,
  draftHasContent,
  redoDraft,
  setDraftEraseMode,
  setDraftPlayMode,
  setDraftTimeSig,
  setDraftTool,
  stepWriteRest,
  undoDraft,
  useInstrumentDraft,
} from '@/entities/instrument-draft'
import { BridgeMenu } from '@/features/score-bridge'
import { NoteGlyph, valueName } from '@/shared/ui'
import type { PaletteDragPreview } from './InstrumentScoreStage'

const PALETTE_BASES: readonly { base: number; short: string; label: string }[] = [
  { base: 16, short: 'Tròn', label: 'Nốt tròn' },
  { base: 8, short: 'Trắng', label: 'Nốt trắng' },
  { base: 4, short: 'Đen', label: 'Nốt đen' },
  { base: 2, short: 'Đơn', label: 'Móc đơn' },
  { base: 1, short: 'Kép', label: 'Móc kép' },
]

const PLAY_MODES: readonly { id: DraftPlayMode; label: string; hint: string }[] = [
  { id: 'step', label: 'Ghi nốt', hint: 'Chạm phím sẽ ghi ngay vào khuông' },
  { id: 'live', label: 'Thu theo tay', hint: 'Thu theo nhịp tay chơi đàn rồi chép vào khuông' },
  { id: 'free', label: 'Dạo tự do', hint: 'Chỉ phát tiếng đàn, không ghi vào khuông' },
]

export interface InstrumentToolbarProps {
  playing: boolean
  onTogglePlay: () => void
  isLiveRecording: boolean
  onToggleLiveRecord: () => void
  onOpenCompose?: () => void
  onDragPreviewChange: (preview: PaletteDragPreview | null) => void
  onPaletteDrop: (clientX: number, clientY: number, item: DraftTool) => boolean
}

function PlayIcon({ playing }: { playing: boolean }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {playing ? (
        <rect x="3.2" y="3.2" width="9.6" height="9.6" rx="2" fill="currentColor" />
      ) : (
        <path d="M4.2 2.8L13.2 8l-9 5.2Z" fill="currentColor" />
      )}
    </svg>
  )
}

function UndoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M5.4 4.2L2.4 7.2l3 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M2.8 7.2h6.8a3.8 3.8 0 1 1 0 7.6H6.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function RedoIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M10.6 4.2l3 3-3 3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13.2 7.2H6.4a3.8 3.8 0 1 0 0 7.6h3.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  )
}

function TrashIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M2.8 4.4h10.4M6 4.4V3a.8.8 0 0 1 .8-.8h2.4a.8.8 0 0 1 .8.8v1.4M4.4 4.4l.7 8.4a1 1 0 0 0 1 .9h3.8a1 1 0 0 0 1-.9l.7-8.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function EraserIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M9.6 3.2l3.8 3.8-5.4 5.4H4.2L2.6 10.8 9.6 3.2Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M6.2 6.6l3.8 3.8" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  )
}

function RecordDotIcon({ active }: { active: boolean }) {
  return (
    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      {active ? (
        <rect x="2.2" y="2.2" width="7.6" height="7.6" rx="1.6" fill="currentColor" />
      ) : (
        <circle cx="6" cy="6" r="4.2" fill="currentColor" />
      )}
    </svg>
  )
}

/**
 * Compact, tactile top toolbar for the `Nhạc cụ` score stage:
 * - Time signature (2/4 · 3/4 · 4/4)
 * - Clickable & pointer-draggable full note palette (Tròn..Móc kép, Chấm dôi, Dấu lặng, Tẩy)
 * - 3 play modes (Ghi nốt · Thu theo tay · Dạo tự do)
 * - Transport (Phát/Dừng), Undo/Redo/Clear, and `<BridgeMenu />`.
 */
export function InstrumentToolbar({
  playing,
  onTogglePlay,
  isLiveRecording,
  onToggleLiveRecord,
  onOpenCompose,
  onDragPreviewChange,
  onPaletteDrop,
}: InstrumentToolbarProps) {
  const score = useInstrumentDraft((s) => s.score)
  const tool = useInstrumentDraft((s) => s.tool)
  const eraseMode = useInstrumentDraft((s) => s.eraseMode)
  const playMode = useInstrumentDraft((s) => s.playMode)
  const canUndo = useInstrumentDraft((s) => s.canUndo)
  const canRedo = useInstrumentDraft((s) => s.canRedo)

  const hasNotes = draftHasContent(score)
  const canDot = tool.base !== 1 && tool.base !== 16
  const cleanupDragRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.()
    }
  }, [])

  const startPalettePointer = (
    e: ReactPointerEvent<HTMLButtonElement>,
    base: number,
    isRestButton = false,
  ) => {
    if (e.button !== 0) return
    const pointerId = e.pointerId
    const startX = e.clientX
    const startY = e.clientY
    const item: DraftTool = {
      base,
      dot: base !== 1 && base !== 16 ? tool.dot : false,
      rest: isRestButton ? true : tool.rest,
    }
    let dragging = false

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== pointerId) return
      if (!dragging && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 6) return
      dragging = true
      onDragPreviewChange({
        ...item,
        clientX: ev.clientX,
        clientY: ev.clientY,
      })
    }

    const finish = (ev: PointerEvent, cancelled: boolean) => {
      if (ev.pointerId !== pointerId) return
      cleanup()
      onDragPreviewChange(null)
      if (cancelled) return
      if (dragging) {
        onPaletteDrop(ev.clientX, ev.clientY, item)
      }
    }

    const onUp = (ev: PointerEvent) => finish(ev, false)
    const onCancel = (ev: PointerEvent) => finish(ev, true)

    const cleanup = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      cleanupDragRef.current = null
    }

    cleanupDragRef.current?.()
    cleanupDragRef.current = cleanup
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
  }

  return (
    <div className="fp-score-toolbar" role="toolbar" aria-label="Công cụ ghi bản nháp nhạc cụ">
      {/* Row 1: Time Signature + Play Modes + Transport + Bridge */}
      <div className="fp-tb-row fp-tb-row-top">
        <div className="fp-tb-seg" role="radiogroup" aria-label="Số chỉ nhịp">
          {SCORE_TIME_SIGS.map((ts: ScoreTimeSig) => (
            <button
              key={ts}
              type="button"
              role="radio"
              aria-checked={score.timeSig === ts}
              className="fp-tb-seg-btn"
              data-draft-timesig={ts}
              onClick={() => setDraftTimeSig(ts)}
            >
              {ts}
            </button>
          ))}
        </div>

        <div className="fp-tb-seg fp-tb-modes" role="radiogroup" aria-label="Chế độ ghi nhạc">
          {PLAY_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={playMode === m.id}
              title={m.hint}
              className="fp-tb-seg-btn"
              data-play-mode={m.id}
              onClick={() => setDraftPlayMode(m.id)}
            >
              {m.label}
            </button>
          ))}
        </div>

        {playMode === 'live' && (
          <button
            type="button"
            className="fp-tb-rec-btn"
            data-live-rec-btn="true"
            aria-pressed={isLiveRecording}
            onClick={onToggleLiveRecord}
          >
            <RecordDotIcon active={isLiveRecording} />
            <span>{isLiveRecording ? 'Dừng thu' : 'Bắt đầu thu'}</span>
          </button>
        )}

        <div className="fp-tb-spacer" />

        <button
          type="button"
          className="fp-tb-play-btn"
          data-draft-play="true"
          data-playing={playing ? 'true' : 'false'}
          disabled={!hasNotes && !playing}
          onClick={onTogglePlay}
        >
          <PlayIcon playing={playing} />
          <span>{playing ? 'Dừng' : 'Phát'}</span>
        </button>

        <div className="fp-tb-icon-group">
          <button
            type="button"
            className="fp-tb-ico-btn"
            data-draft-undo="true"
            aria-label="Hoàn tác"
            title="Hoàn tác (Ctrl+Z)"
            disabled={!canUndo}
            onClick={() => undoDraft()}
          >
            <UndoIcon />
          </button>
          <button
            type="button"
            className="fp-tb-ico-btn"
            data-draft-redo="true"
            aria-label="Làm lại"
            title="Làm lại (Ctrl+Y)"
            disabled={!canRedo}
            onClick={() => redoDraft()}
          >
            <RedoIcon />
          </button>
          <button
            type="button"
            className="fp-tb-ico-btn fp-tb-ico-danger"
            data-draft-clear="true"
            aria-label="Xoá nháp"
            title="Xoá bản nháp"
            disabled={!hasNotes}
            onClick={() => clearDraft()}
          >
            <TrashIcon />
          </button>
        </div>

        <BridgeMenu onOpenCompose={onOpenCompose} />
      </div>

      {/* Row 2: Clickable & Pointer-Draggable Note Value Palette */}
      <div className="fp-tb-row fp-tb-palette" role="group" aria-label="Bảng hình nốt kéo thả">
        <div className="fp-tb-notes" role="radiogroup" aria-label="Hình nốt">
          {PALETTE_BASES.map((item) => {
            const dVal =
              tool.dot && item.base !== 1 && item.base !== 16 ? (item.base * 3) / 2 : item.base
            const active = !eraseMode && tool.base === item.base
            return (
              <button
                key={item.base}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={valueName(dVal, tool.rest)}
                title={`${item.label} — bấm chọn hoặc kéo thả lên khuông`}
                className="fp-tb-note-btn"
                data-draft-base={item.base}
                onPointerDown={(e) => startPalettePointer(e, item.base)}
                onClick={() => setDraftTool({ base: item.base })}
              >
                <NoteGlyph d={dVal} rest={tool.rest} size={17} />
                <span>{item.short}</span>
              </button>
            )
          })}
        </div>

        <span className="fp-tb-sep" aria-hidden="true" />

        <button
          type="button"
          className="fp-tb-chip-btn"
          data-draft-tool="dot"
          aria-pressed={tool.dot}
          disabled={!canDot}
          onClick={() => setDraftTool({ dot: !tool.dot })}
        >
          Chấm dôi
        </button>

        <button
          type="button"
          className="fp-tb-chip-btn"
          data-draft-tool="rest"
          aria-pressed={tool.rest}
          title="Chế độ dấu lặng (hoặc kéo thả lên khuông)"
          onPointerDown={(e) => startPalettePointer(e, tool.base, true)}
          onClick={() => {
            if (playMode === 'step' && tool.rest) {
              stepWriteRest()
            } else {
              setDraftTool({ rest: !tool.rest })
            }
          }}
        >
          Dấu lặng
        </button>

        {playMode === 'step' && (
          <button
            type="button"
            className="fp-tb-chip-btn fp-tb-chip-subtle"
            data-draft-step-rest="true"
            title="Chèn ngay một dấu lặng theo hình nốt đang chọn"
            onClick={() => stepWriteRest()}
          >
            + Lặng
          </button>
        )}

        <button
          type="button"
          className="fp-tb-chip-btn fp-tb-chip-erase"
          data-draft-tool="erase"
          aria-pressed={eraseMode}
          onClick={() => setDraftEraseMode(!eraseMode)}
        >
          <EraserIcon />
          <span>Tẩy</span>
        </button>
      </div>
    </div>
  )
}
