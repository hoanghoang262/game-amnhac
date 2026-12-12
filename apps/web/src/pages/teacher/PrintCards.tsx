import type { AnimalId, ClassSummary, Student } from '@vonhac/contracts'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { ANIMALS } from '@/shared/assets/proto'
import { Avatar, QrCode, tintOf } from '@/shared/ui'
import { joinUrl } from './parts'

interface CardProps {
  cls: ClassSummary
  student: Student
  /** Only known right after the teacher issued it (the server keeps a hash). */
  pictureCode?: AnimalId[]
  qr: number
}

export function QrCard({ cls, student, pictureCode, qr }: CardProps) {
  return (
    <div className="t-qr-card" data-testid="qr-card">
      <QrCode text={joinUrl(cls.joinCode)} size={qr} label={`Mã QR vào lớp ${cls.name}`} />
      <div>
        <Avatar animal={student.animal} tint={tintOf(student.color)} size={28} />
        <strong>{student.displayName}</strong>
        <small>Lớp {cls.name}</small>
        <small>
          Mã lớp <b className="t-qr-code">{cls.joinCode}</b>
        </small>
        <small>
          Trang <b>{window.location.host}</b>
        </small>
        {pictureCode && (
          <span className="t-qr-pic" role="img" aria-label="Mã hình">
            {pictureCode.map((id, i) => (
              <img
                key={`${id}-${i.toString()}`}
                src={ANIMALS.find((a) => a.id === id)?.src}
                alt={id}
                width={26}
                height={26}
              />
            ))}
          </span>
        )}
      </div>
    </div>
  )
}

/**
 * The sheet that is really printed: mounted into <body> while the print drawer is open, and the
 * print CSS hides everything else (see teacher.css, `body.t-printing`).
 */
export function PrintSheet({
  cls,
  students,
  codes,
}: {
  cls: ClassSummary
  students: Student[]
  codes: Record<string, AnimalId[]>
}) {
  useEffect(() => {
    document.body.classList.add('t-printing')
    return () => document.body.classList.remove('t-printing')
  }, [])
  return createPortal(
    <div className="t-print-sheet" aria-hidden="true" data-testid="print-sheet">
      <h1>
        Thẻ vào lớp {cls.name} · mã {cls.joinCode}
      </h1>
      <div className="t-print-grid">
        {students.map((s) => (
          <QrCard key={s.id} cls={cls} student={s} pictureCode={codes[s.id]} qr={96} />
        ))}
      </div>
    </div>,
    document.body,
  )
}
