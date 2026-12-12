import { LEVELS } from '@vonhac/core'
import { useApp } from '@/entities/page'
import { Logo } from '@/shared/ui/Logo'
import { BeadRow } from './BeadRow'
import { StaffView } from './StaffView'

/** Hidden on screen; the only thing shown when printing: the title and the composition in black on white. */
export function PrintSheet() {
  const title = useApp((s) => s.title)
  const level = useApp((s) => s.level)
  const piece = useApp((s) => s.piece)
  return (
    <div className="print-sheet" aria-hidden="true">
      <div className="print-brand">
        <Logo size={56} source={128} />
        <span>Lớp học Âm nhạc · Team cô Thúy</span>
      </div>
      <h1>{title || 'Trang không tên'}</h1>
      <p className="print-sub">
        {LEVELS[level].name} · {LEVELS[level].title} · nhịp {piece.timeSig}
      </p>
      {LEVELS[level].staff ? (
        <StaffView
          piece={piece}
          level={level}
          colorNotes={false}
          interactive={false}
          fixedWidth={700}
          print
        />
      ) : (
        <BeadRow piece={piece} fixedWidth={700} print />
      )}
    </div>
  )
}
