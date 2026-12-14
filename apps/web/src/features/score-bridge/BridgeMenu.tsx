import { useState, useSyncExternalStore } from 'react'
import { draftHasContent, useInstrumentDraft } from '@/entities/instrument-draft'
import { getEditor, subscribeEditor } from '@/entities/score'
import { Popover } from '@/shared/ui'
import {
  appendDraftToOpenSong,
  copyOpenSongToDraft,
  createNewSongFromDraft,
  mergeDraftIntoOpenSongPart,
} from './bridge'

export interface BridgeMenuProps {
  onOpenCompose?: () => void
}

function SendArrowIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M3.5 12.5L12.5 3.5M6.2 3.5h6.3v6.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

function NewPageIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M4 2.2h5.2l3.3 3.3v8.3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V3.2a1 1 0 0 1 1-1Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M8 7v4M6 9h4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

function AppendPhraseIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M2.2 5.2h7.6M2.2 8.2h7.6M2.2 11.2h5.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M11.6 8.2v4.6M9.3 10.5h4.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  )
}

function ParallelPartIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M2.5 4.8h11M2.5 8h11M2.5 11.2h11"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.65"
      />
      <circle cx="6.2" cy="4.8" r="1.8" fill="currentColor" />
      <circle cx="10.2" cy="11.2" r="1.8" fill="currentColor" />
    </svg>
  )
}

function CopyFromSongIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      <path
        d="M12.5 3.5L3.5 12.5M9.8 12.5H3.5V6.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/**
 * Explicit, non-destructive bridge menu between `Nhạc cụ` (`entities/instrument-draft`)
 * and `Vở Sáng Tác` (`entities/score`). Uses inline SVG icons only (zero OS emojis).
 */
export function BridgeMenu({ onOpenCompose }: BridgeMenuProps) {
  const [open, setOpen] = useState(false)
  const draftScore = useInstrumentDraft((s) => s.score)
  const openSongTitle = useSyncExternalStore(
    subscribeEditor,
    () => getEditor().score.title,
    () => getEditor().score.title,
  )
  const hasDraft = draftHasContent(draftScore)

  const handleNewSong = () => {
    setOpen(false)
    createNewSongFromDraft(onOpenCompose)
  }

  const handleAppend = () => {
    setOpen(false)
    appendDraftToOpenSong(onOpenCompose)
  }

  const handleParallel = () => {
    setOpen(false)
    mergeDraftIntoOpenSongPart(onOpenCompose)
  }

  const handleCopyFromSong = () => {
    setOpen(false)
    void copyOpenSongToDraft()
  }

  return (
    <Popover
      open={open}
      onClose={() => setOpen(false)}
      label="Đưa bản nháp vào Vở Sáng Tác"
      align="end"
      side="bottom"
      trigger={
        <button
          type="button"
          className="fp-tb-bridge-btn"
          data-bridge-trigger="true"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((v) => !v)}
        >
          <SendArrowIcon />
          <span>Đưa vào Vở Sáng Tác</span>
        </button>
      }
    >
      <div className="fp-bridge-menu" data-bridge-menu="true">
        <div className="fp-bridge-head">
          <strong className="fp-bridge-title">Chuyển bản nháp sang Vở</strong>
          <span className="fp-bridge-sub">Bài đang mở: {openSongTitle || 'Bài hát mới'}</span>
        </div>

        <button
          type="button"
          className="fp-bridge-item"
          data-bridge-action="new-song"
          disabled={!hasDraft}
          onClick={handleNewSong}
        >
          <span className="fp-bridge-item-ico" aria-hidden="true">
            <NewPageIcon />
          </span>
          <span className="fp-bridge-item-body">
            <strong>Tạo thành bài mới trong Vở</strong>
            <span>Giữ nguyên bài đang mở, mở bản nháp thành bài mới</span>
          </span>
        </button>

        <button
          type="button"
          className="fp-bridge-item"
          data-bridge-action="append-phrase"
          disabled={!hasDraft}
          onClick={handleAppend}
        >
          <span className="fp-bridge-item-ico" aria-hidden="true">
            <AppendPhraseIcon />
          </span>
          <span className="fp-bridge-item-body">
            <strong>Nối thêm làm Câu mới</strong>
            <span>Nối tiếp vào cuối bài đang mở (Hoàn tác 1 bước)</span>
          </span>
        </button>

        <button
          type="button"
          className="fp-bridge-item"
          data-bridge-action="parallel-part"
          disabled={!hasDraft}
          onClick={handleParallel}
        >
          <span className="fp-bridge-item-ico" aria-hidden="true">
            <ParallelPartIcon />
          </span>
          <span className="fp-bridge-item-body">
            <strong>Thêm làm Bè nhạc cụ song song</strong>
            <span>Ghép thêm bè hoà âm hoặc bộ gõ cho bài đang mở</span>
          </span>
        </button>

        <div className="fp-bridge-sep" role="separator" />

        <button
          type="button"
          className="fp-bridge-item fp-bridge-item-import"
          data-bridge-action="copy-from-song"
          onClick={handleCopyFromSong}
        >
          <span className="fp-bridge-item-ico" aria-hidden="true">
            <CopyFromSongIcon />
          </span>
          <span className="fp-bridge-item-body">
            <strong>Tải bản sao bài đang mở qua Đàn</strong>
            <span>Chép giai điệu qua đây để tập, không sửa bài gốc</span>
          </span>
        </button>
      </div>
    </Popover>
  )
}
