import {
  ANIMAL_LABELS,
  type AnimalId,
  type ClassDetail as ClassDetailData,
  type ClassSummary,
  type Grade,
  MAX_CLASS_NAME_LENGTH,
  MAX_CLASS_SIZE,
  planRoster,
  type Student,
  splitRosterText,
} from '@vonhac/contracts'
import { useEffect, useMemo, useState } from 'react'
import { teacherMessage, useApi, useQuery } from '@/shared/api'
import { ANIMALS } from '@/shared/assets/proto'
import { askConfirm } from '@/shared/lib/confirm'
import { navigate } from '@/shared/lib/router'
import {
  Avatar,
  Button,
  type Column,
  DataTable,
  Dialog,
  Drawer,
  EmptyState,
  Icon,
  PageHeader,
  QrCode,
  Segmented,
  StateGate,
  StatusChip,
  Switch,
  tintOf,
} from '@/shared/ui'
import { PrintSheet, QrCard } from './PrintCards'
import { gradeColor, joinUrl, useToast } from './parts'

const GRADES = [
  { value: '1', label: 'Khối 1' },
  { value: '2', label: 'Khối 2' },
  { value: '3', label: 'Khối 3' },
] as const

function ClassForm({
  open,
  title,
  initial,
  submitLabel,
  onClose,
  onSubmit,
}: {
  open: boolean
  title: string
  initial: { name: string; grade: Grade }
  submitLabel: string
  onClose: () => void
  onSubmit: (v: { name: string; grade: Grade }) => Promise<string | null>
}) {
  const [name, setName] = useState(initial.name)
  const [grade, setGrade] = useState<string>(String(initial.grade))
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open) {
      setName(initial.name)
      setGrade(String(initial.grade))
      setErr(null)
    }
  }, [open, initial.name, initial.grade])
  const save = async () => {
    if (!name.trim()) return setErr('Cô nhập tên lớp nhé, ví dụ 2A3.')
    setBusy(true)
    const e = await onSubmit({ name: name.trim(), grade: Number(grade) as Grade })
    setBusy(false)
    if (e) setErr(e)
  }
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      actions={
        <>
          <Button variant="neutral" onClick={onClose}>
            Thôi
          </Button>
          <Button onClick={() => void save()} disabled={busy}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form
        className="t-stack"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label className="sh-field">
          Tên lớp
          <input
            className="t-input"
            value={name}
            maxLength={MAX_CLASS_NAME_LENGTH}
            onChange={(e) => {
              setName(e.target.value)
              setErr(null)
            }}
            placeholder="2A3"
            data-autofocus
            aria-invalid={err !== null}
          />
        </label>
        <Segmented label="Khối" value={grade} options={GRADES} onChange={setGrade} />
        {err && (
          <p className="t-error" role="alert">
            {err}
          </p>
        )}
      </form>
    </Dialog>
  )
}

function ClassList() {
  const api = useApi()
  const q = useQuery(() => api.gvListClasses(), [api])
  const [adding, setAdding] = useState(false)
  const [toast, say] = useToast()
  const list = q.data?.classes ?? []
  const pupils = list.reduce((n, c) => n + c.studentCount, 0)
  const state = q.state === 'ready' && list.length === 0 ? 'empty' : q.state
  return (
    <>
      <PageHeader
        title="Lớp học"
        subtitle={q.data ? `${list.length} lớp · ${pupils} học sinh` : undefined}
        actions={
          <Button onClick={() => setAdding(true)}>
            <Icon name="them" size={18} tone="on-dark" />
            Thêm lớp
          </Button>
        }
      />
      <StateGate
        state={state}
        skeleton={
          <div className="t-cards">
            {[0, 1, 2].map((i) => (
              <div key={i} className="sh-card" style={{ height: 130 }}>
                <span className="sh-skel" style={{ width: '40%', height: 24 }} />
              </div>
            ))}
          </div>
        }
        emptyTitle="Chưa có lớp nào"
        emptyHint="Thêm lớp đầu tiên, rồi dán danh sách tên học sinh."
        emptyAction={<Button onClick={() => setAdding(true)}>Thêm lớp</Button>}
        onRetry={q.reload}
      >
        <div className="t-cards">
          {list.map((c) => (
            <a
              key={c.id}
              className="sh-card t-classcard"
              href={`/gv/lop/${encodeURIComponent(c.id)}`}
              style={{ '--tag': gradeColor(c.grade) } as React.CSSProperties}
              data-testid="class-card"
            >
              <h3>{c.name}</h3>
              <div className="t-small t-muted" style={{ marginBottom: 10 }}>
                Khối {c.grade} · {c.studentCount} học sinh
              </div>
              <div className="t-small t-muted">
                Mã lớp <b style={{ color: 'var(--ink-primary)' }}>{c.joinCode}</b>
              </div>
            </a>
          ))}
        </div>
      </StateGate>
      <ClassForm
        open={adding}
        title="Thêm lớp"
        initial={{ name: '', grade: 1 }}
        submitLabel="Thêm lớp"
        onClose={() => setAdding(false)}
        onSubmit={async (v) => {
          try {
            const c = await api.gvCreateClass(v)
            setAdding(false)
            say(`Đã thêm lớp ${c.name}`)
            q.reload()
            return null
          } catch (e) {
            return teacherMessage(e, 'class')
          }
        }}
      />
      {toast}
    </>
  )
}

const PIC_TITLE = 'Mã hình 4 con vật'

function PictureCodeShown({
  student,
  code,
  onClose,
}: {
  student: Student | null
  code: AnimalId[] | null
  onClose: () => void
}) {
  return (
    <Dialog
      open={student !== null && code !== null}
      title={`Mã hình của ${student?.displayName ?? ''}`}
      onClose={onClose}
      actions={<Button onClick={onClose}>Đã ghi lại</Button>}
    >
      <p style={{ marginTop: 0 }}>
        Mã chỉ hiện <b>một lần</b>. Cô ghi lại hoặc in thẻ cho em ngay bây giờ.
      </p>
      <div className="t-pic-show" data-testid="pic-code">
        {code?.map((id, i) => (
          <img
            key={`${id}-${i.toString()}`}
            src={ANIMALS.find((a) => a.id === id)?.src}
            alt={ANIMAL_LABELS[id]}
          />
        ))}
      </div>
    </Dialog>
  )
}

function ClassDetail({ id }: { id: string }) {
  const api = useApi()
  const q = useQuery(() => api.gvGetClass(id), [api, id])
  const [toast, say] = useToast()
  const [paste, setPaste] = useState(false)
  const [text, setText] = useState('')
  const [qr, setQr] = useState(false)
  const [rename, setRename] = useState(false)
  const [editing, setEditing] = useState<Student | null>(null)
  const [editName, setEditName] = useState('')
  const [editErr, setEditErr] = useState<string | null>(null)
  const [shown, setShown] = useState<{ student: Student; code: AnimalId[] } | null>(null)
  // Picture codes issued during this visit (the server only keeps a hash), so the cards can carry them.
  const [codes, setCodes] = useState<Record<string, AnimalId[]>>({})

  const detail: ClassDetailData | null = q.data
  const cls: ClassSummary | null = detail?.class ?? null
  const students = detail?.students ?? []
  const apply = (d: ClassDetailData) => q.setData(d)
  const refresh = async () => apply(await api.gvGetClass(id))
  const fail = (e: unknown) => say(teacherMessage(e))

  const names = useMemo(() => splitRosterText(text), [text])
  const plan = useMemo(
    () =>
      planRoster(
        students.map((s) => s.displayName),
        names,
      ),
    [students, names],
  )
  const room = Math.max(0, MAX_CLASS_SIZE - students.length)
  const willAdd = Math.min(plan.toCreate.length, room)

  if (q.state === 'error' && !detail) {
    return (
      <>
        <PageHeader title="Lớp học" crumbs={[{ label: 'Lớp học', href: '/gv/lop' }]} />
        <StateGate state={q.state} emptyTitle="" onRetry={q.reload}>
          {null}
        </StateGate>
      </>
    )
  }

  const columns: Column<Student>[] = [
    {
      key: 'name',
      header: 'Học sinh',
      render: (s) => (
        <span className="t-subrow">
          <Avatar animal={s.animal} tint={tintOf(s.color)} size={30} />
          <b>{s.displayName}</b>
        </span>
      ),
    },
    {
      key: 'pic',
      header: 'Mã hình',
      width: '150px',
      render: (s) =>
        s.hasPictureCode ? (
          <StatusChip tone="success" icon="xong">
            Đã có
          </StatusChip>
        ) : (
          <StatusChip tone="neutral">Chưa có</StatusChip>
        ),
    },
    {
      key: 'act',
      header: 'Thao tác',
      width: '250px',
      align: 'right',
      render: (s) => (
        <span className="t-actions">
          <Button
            variant="neutral"
            size="sm"
            aria-label={`${s.hasPictureCode ? 'Đặt lại' : 'Cấp'} mã hình cho ${s.displayName}`}
            onClick={async () => {
              if (s.hasPictureCode) {
                const ok = await askConfirm({
                  icon: '🔑',
                  title: `Đặt lại mã hình của ${s.displayName}? Thẻ đã in của em sẽ không dùng được nữa.`,
                  confirmLabel: 'Đặt lại mã',
                })
                if (!ok) return
              }
              try {
                const r = await api.gvIssuePictureCode(id, s.id)
                setCodes((c) => ({ ...c, [s.id]: r.pictureCode }))
                setShown({ student: s, code: r.pictureCode })
                await refresh()
              } catch (e) {
                fail(e)
              }
            }}
          >
            <Icon name="khoa" size={16} />
            {s.hasPictureCode ? 'Đặt lại' : 'Cấp mã'}
          </Button>
          <Button
            variant="neutral"
            size="sm"
            aria-label={`Đổi tên ${s.displayName}`}
            onClick={() => {
              setEditing(s)
              setEditName(s.displayName)
              setEditErr(null)
            }}
          >
            <Icon name="sua" size={16} />
          </Button>
          <Button
            variant="neutral"
            size="sm"
            aria-label={`Xoá ${s.displayName}`}
            onClick={async () => {
              const ok = await askConfirm({
                icon: '🗑️',
                title: `Xoá ${s.displayName} khỏi lớp? Bài đã nộp của em cũng mất.`,
                confirmLabel: 'Xoá em',
                danger: true,
              })
              if (!ok) return
              try {
                await api.gvRemoveStudent(id, s.id)
                await refresh()
                say(`Đã xoá ${s.displayName}`)
              } catch (e) {
                fail(e)
              }
            }}
          >
            <Icon name="xoa" size={16} />
          </Button>
        </span>
      ),
    },
  ]

  const missing = cls?.pictureCodeEnabled ? students.filter((s) => !s.hasPictureCode).length : 0

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Lớp học', href: '/gv/lop' }, { label: cls ? cls.name : '…' }]}
        title={cls ? `Lớp ${cls.name}` : 'Đang tải…'}
        subtitle={cls ? `Khối ${cls.grade} · ${students.length} học sinh` : undefined}
        actions={
          cls && (
            <>
              <Button variant="neutral" onClick={() => setRename(true)}>
                <Icon name="sua" size={18} />
                Đổi tên lớp
              </Button>
              <Button
                variant="neutral"
                disabled={students.length === 0}
                onClick={() => setQr(true)}
              >
                <Icon name="in" size={18} />
                In thẻ QR
              </Button>
              <Button
                onClick={() => {
                  setText('')
                  setPaste(true)
                }}
              >
                <Icon name="them" size={18} tone="on-dark" />
                Dán danh sách tên
              </Button>
            </>
          )
        }
      />
      <StateGate
        state={q.state === 'ready' ? 'ready' : q.state}
        emptyTitle="Lớp chưa có học sinh"
        onRetry={q.reload}
      >
        {cls && (
          <div className="t-class-grid">
            <DataTable
              columns={columns}
              rows={students}
              rowKey={(s) => s.id}
              caption={`Học sinh lớp ${cls.name}`}
              empty={
                <EmptyState
                  icon="hoc-sinh"
                  title="Lớp chưa có học sinh"
                  hint="Dán danh sách tên để thêm cả lớp một lần."
                  action={
                    <Button
                      onClick={() => {
                        setText('')
                        setPaste(true)
                      }}
                    >
                      Dán danh sách tên
                    </Button>
                  }
                />
              }
            />
            <div className="t-stack">
              <section className="sh-card" aria-labelledby="cls-code">
                <h2 id="cls-code">Mã vào lớp</h2>
                <div className="t-code" data-testid="join-code">
                  {cls.joinCode}
                </div>
                <div className="t-qr-box">
                  <QrCode
                    text={joinUrl(cls.joinCode)}
                    size={132}
                    label={`Mã QR vào lớp ${cls.name}`}
                  />
                  <Button
                    variant="neutral"
                    size="sm"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(joinUrl(cls.joinCode))
                        say('Đã chép liên kết vào lớp')
                      } catch {
                        say(`Liên kết: ${joinUrl(cls.joinCode)}`)
                      }
                    }}
                  >
                    <Icon name="sao-chep" size={16} />
                    Chép liên kết
                  </Button>
                </div>
                <p className="t-small t-muted" style={{ margin: 0 }}>
                  Học sinh quét QR hoặc gõ mã, rồi chọn tên mình.
                </p>
                <button
                  type="button"
                  className="t-linkbtn"
                  onClick={async () => {
                    const ok = await askConfirm({
                      icon: '🔑',
                      title: 'Đổi mã lớp? Mã cũ và thẻ QR đã in sẽ không dùng được nữa.',
                      confirmLabel: 'Đổi mã',
                    })
                    if (!ok) return
                    try {
                      await api.gvUpdateClass(id, { regenerateJoinCode: true })
                      await refresh()
                      say('Đã đổi mã lớp')
                    } catch (e) {
                      fail(e)
                    }
                  }}
                >
                  Đổi mã lớp
                </button>
              </section>
              <section className="sh-card" aria-labelledby="cls-pic">
                <h2 id="cls-pic">Chống nhầm tên</h2>
                <Switch
                  checked={cls.pictureCodeEnabled}
                  label={PIC_TITLE}
                  onChange={async (v) => {
                    try {
                      await api.gvUpdateClass(id, { pictureCodeEnabled: v })
                      await refresh()
                    } catch (e) {
                      fail(e)
                    }
                  }}
                />
                <p className="t-small t-muted" style={{ marginBottom: 0 }}>
                  Mỗi em có 4 con vật riêng, nhập sau khi chọn tên.
                </p>
                {missing > 0 && (
                  <p className="t-warn" role="status">
                    {missing} em chưa có mã hình nên chưa vào được. Cô bấm “Cấp mã” ở bảng.
                  </p>
                )}
              </section>
            </div>
          </div>
        )}
        {cls && (
          <section className="t-danger-zone" aria-labelledby="cls-danger">
            <h2 id="cls-danger">Vùng nguy hiểm</h2>
            <p className="t-small t-muted">
              Cuối năm học, cô có thể xoá cả lớp: học sinh và bài nộp sẽ mất và không lấy lại được.
            </p>
            <Button
              variant="neutral"
              className="danger-text"
              onClick={async () => {
                const ok = await askConfirm({
                  icon: '🗑️',
                  title: `Xoá lớp ${cls.name}? Học sinh và bài nộp của lớp sẽ mất hết.`,
                  confirmLabel: 'Xoá lớp',
                  danger: true,
                })
                if (!ok) return
                try {
                  await api.gvDeleteClass(id)
                  navigate('/gv/lop')
                } catch (e) {
                  fail(e)
                }
              }}
            >
              <Icon name="xoa" size={18} />
              Xoá lớp (cuối năm)
            </Button>
          </section>
        )}
      </StateGate>

      <Dialog
        open={paste}
        title="Dán danh sách tên"
        onClose={() => setPaste(false)}
        actions={
          <>
            <Button variant="neutral" onClick={() => setPaste(false)}>
              Thôi
            </Button>
            <Button
              disabled={willAdd === 0}
              onClick={async () => {
                try {
                  const r = await api.gvPasteRoster(id, { text })
                  setPaste(false)
                  await refresh()
                  say(
                    `Đã thêm ${r.created.length} học sinh` +
                      (r.skipped.length ? `, bỏ qua ${r.skipped.length} tên trùng` : '') +
                      (r.overflow.length ? `, ${r.overflow.length} tên không còn chỗ` : ''),
                  )
                } catch (e) {
                  fail(e)
                }
              }}
            >
              Thêm {willAdd} học sinh
            </Button>
          </>
        }
      >
        <p style={{ marginTop: 0 }}>
          Mỗi dòng một tên. Hệ thống tự gán con vật đại diện cho từng em.
        </p>
        <textarea
          className="t-paste"
          aria-label="Danh sách tên, mỗi dòng một tên"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={'Nguyễn Minh Anh\nTrần Gia Bảo\n…'}
          data-autofocus
        />
        {names.length > 0 && (
          <p className="t-small" data-testid="roster-plan" style={{ marginBottom: 0 }}>
            {plan.toCreate.length} tên mới
            {plan.skipped.length > 0 && ` · ${plan.skipped.length} tên trùng sẽ bỏ qua`}
            {plan.toCreate.length > room && ` · chỉ còn chỗ cho ${room} em`}
          </p>
        )}
        {plan.toCreate.length > 0 && (
          <ol className="t-roster-preview" aria-label="Xem trước">
            {plan.toCreate.slice(0, 50).map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ol>
        )}
      </Dialog>

      <ClassForm
        open={rename}
        title="Đổi tên lớp"
        initial={{ name: cls?.name ?? '', grade: cls?.grade ?? 1 }}
        submitLabel="Lưu"
        onClose={() => setRename(false)}
        onSubmit={async (v) => {
          try {
            await api.gvUpdateClass(id, v)
            await refresh()
            setRename(false)
            say('Đã đổi tên lớp')
            return null
          } catch (e) {
            return teacherMessage(e, 'class')
          }
        }}
      />

      <Dialog
        open={editing !== null}
        title="Đổi tên học sinh"
        onClose={() => setEditing(null)}
        actions={
          <>
            <Button variant="neutral" onClick={() => setEditing(null)}>
              Thôi
            </Button>
            <Button
              onClick={async () => {
                if (!editing) return
                try {
                  await api.gvUpdateStudent(id, editing.id, { displayName: editName })
                  setEditing(null)
                  await refresh()
                  say('Đã đổi tên')
                } catch (e) {
                  setEditErr(teacherMessage(e, 'student'))
                }
              }}
            >
              Lưu
            </Button>
          </>
        }
      >
        <label className="sh-field">
          Tên hiển thị
          <input
            className="t-input"
            value={editName}
            onChange={(e) => {
              setEditName(e.target.value)
              setEditErr(null)
            }}
            data-autofocus
          />
        </label>
        {editErr && (
          <p className="t-error" role="alert">
            {editErr}
          </p>
        )}
      </Dialog>

      <PictureCodeShown
        student={shown?.student ?? null}
        code={shown?.code ?? null}
        onClose={() => setShown(null)}
      />

      {cls && (
        <Drawer
          open={qr}
          title={`Thẻ QR lớp ${cls.name}`}
          onClose={() => setQr(false)}
          footer={
            <>
              <Button variant="neutral" onClick={() => setQr(false)}>
                Đóng
              </Button>
              <Button onClick={() => window.print()}>
                <Icon name="in" size={18} tone="on-dark" />
                In {students.length} thẻ
              </Button>
            </>
          }
        >
          <p className="t-small t-muted" style={{ marginTop: 0 }}>
            Mỗi thẻ có mã QR của lớp, tên và con vật của em. Thẻ của em vừa được cấp mã hình sẽ in
            kèm mã đó.
          </p>
          <div className="t-qr-sheet">
            {students.slice(0, 8).map((s) => (
              <QrCard key={s.id} cls={cls} student={s} pictureCode={codes[s.id]} qr={64} />
            ))}
          </div>
          {students.length > 8 && (
            <p className="t-small t-muted">
              Xem trước 8 thẻ đầu, khi in sẽ có đủ {students.length} thẻ.
            </p>
          )}
          {qr && <PrintSheet cls={cls} students={students} codes={codes} />}
        </Drawer>
      )}
      {toast}
    </>
  )
}

export function Classes({ id }: { id?: string }) {
  return id ? <ClassDetail key={id} id={id} /> : <ClassList />
}
