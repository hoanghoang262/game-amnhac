import { LEVELS } from '@vonhac/core'
import { Check, Cog } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { actions, useApp } from '@/entities/page'
import { PlayButton, usePlayback } from '@/features/nb-playback'
import { useLibrary } from '@/features/pages-library'
import { ART } from '@/shared/assets/art'
import { askConfirm } from '@/shared/lib/confirm'
import { IconButton, Popover } from '@/shared/ui'
import { BeadRow } from './BeadRow'
import { SelectionBar } from './SelectionBar'
import { StaffView } from './StaffView'

/** Faint ✓ that shows for a moment after the page is saved. */
function SaveTick() {
  const lib = useLibrary()
  const [show, setShow] = useState(false)
  const saves = useRef(0)
  // biome-ignore lint/correctness/useExhaustiveDependencies: flash on every save (library change)
  useEffect(() => {
    setShow(true)
    saves.current += 1
    const t = setTimeout(() => setShow(false), 1800)
    return () => clearTimeout(t)
  }, [lib])
  return (
    <span
      className="save-tick"
      data-show={show}
      data-saves={saves.current}
      role="status"
      aria-label="Đã lưu"
    >
      <Check size={16} aria-hidden="true" />
      <span className="sr-only">Đã lưu</span>
    </span>
  )
}

function PageMenu() {
  const [open, setOpen] = useState(false)
  return (
    <Popover
      open={open}
      onClose={() => setOpen(false)}
      label="Trang này"
      trigger={
        <IconButton
          label="Trang này"
          icon={<Cog size={22} />}
          pressed={open}
          onClick={() => setOpen((v) => !v)}
          tip={!open}
        />
      }
    >
      <div className="pop-row">
        <button
          type="button"
          className="chip-pick"
          aria-label="Xóa sạch trang"
          title="Xóa sạch trang"
          onClick={async () => {
            setOpen(false)
            if (
              await askConfirm({
                icon: '🧹',
                title: 'Xóa sạch?',
                confirmLabel: 'Xóa',
                danger: true,
              })
            )
              actions.clear()
          }}
        >
          🧹
        </button>
      </div>
    </Popover>
  )
}

function EmptyHint() {
  const piece = useApp((s) => s.piece)
  const trayTab = useApp((s) => s.trayTab)
  if (piece.measures.length > 0) return null
  return (
    <div className="empty-hint" aria-hidden="true">
      <span className="empty-arrow" data-pointing={trayTab}>
        👈
      </span>
    </div>
  )
}

/** The page: paper, then the drawing-layer slot, then the music, then overlays and the control tray. */
export function Page() {
  const title = useApp((s) => s.title)
  const level = useApp((s) => s.level)
  const piece = useApp((s) => s.piece)
  const selectedId = useApp((s) => s.selectedNoteId)
  const selectedPiece = useApp((s) => s.selectedPiece)
  const paletteIndex = useApp((s) => s.paletteIndex)
  const colorNotes = useApp((s) => s.colorNotes)
  const { currentId } = usePlayback()
  const staff = LEVELS[level].staff
  return (
    <div className="page" data-level={level}>
      <div className="spiral" aria-hidden="true" />
      <div className="page-play">
        <PlayButton />
      </div>
      <div className="page-head">
        <input
          className="title-input"
          value={title}
          maxLength={80}
          aria-label="Tên trang"
          placeholder="Đặt tên"
          onChange={(e) => actions.setTitle(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
        />
        <SaveTick />
        <PageMenu />
      </div>
      <div className="page-paper">
        <div className="layer layer-corners" aria-hidden="true">
          {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
            <img
              key={c}
              className={`corner corner-${c}`}
              src={ART.corners[c]}
              alt=""
              draggable={false}
            />
          ))}
        </div>
        <div className="layer layer-draw" data-slot="draw" aria-hidden="true" />
        <div
          className="composition layer layer-music"
          data-composition
          data-coach="page"
          key={level}
        >
          {staff ? (
            <StaffView
              piece={piece}
              level={level}
              colorNotes={colorNotes}
              selectedId={selectedId}
              playingId={currentId}
              paletteIndex={paletteIndex}
              selectedPiece={selectedPiece}
            />
          ) : (
            <BeadRow
              piece={piece}
              selectedId={selectedId}
              playingId={currentId}
              paletteIndex={paletteIndex}
              selectedPiece={selectedPiece}
            />
          )}
          <EmptyHint />
        </div>
        <div className="layer layer-overlay">
          <SelectionBar />
        </div>
      </div>
    </div>
  )
}
