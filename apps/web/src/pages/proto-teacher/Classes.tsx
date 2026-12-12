import { useState } from 'react'
import { ANIMALS } from '@/shared/assets/proto'
import { hrefTo } from '@/shared/lib/hash-router'
import { useProtoState } from '@/shared/lib/proto-state'
import {
  CLASSES,
  classProgress,
  type MockStudent,
  RING_COUNT,
  studentProgress,
} from '@/shared/mock/data'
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
  QrPlaceholder,
  StateGate,
  Switch,
} from '@/shared/ui'
import { Progress, useToast } from './parts'

function ClassList() {
  const state = useProtoState()
  const pupils = CLASSES.reduce((n, c) => n + c.students.length, 0)
  return (
    <>
      <PageHeader
        title="Lớp học"
        subtitle={`${CLASSES.length} lớp · ${pupils} học sinh`}
        actions={
          <Button>
            <Icon name="them" size={18} tone="on-dark" />
            Thêm lớp
          </Button>
        }
      />
      <StateGate
        state={state}
        skeleton={
          <div className="t-cards">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="sh-card" style={{ height: 130 }}>
                <span className="sh-skel" style={{ width: '40%', height: 24 }} />
              </div>
            ))}
          </div>
        }
        emptyTitle="Chưa có lớp nào"
        emptyHint="Thêm lớp đầu tiên, rồi dán danh sách tên học sinh."
        emptyAction={<Button>Thêm lớp</Button>}
        onRetry={() => location.reload()}
      >
        <div className="t-cards">
          {CLASSES.map((c) => {
            const { done, total: all } = classProgress(c.id)
            return (
              <a
                key={c.id}
                className="sh-card t-classcard"
                href={hrefTo('gv', 'lop', c.id)}
                style={
                  {
                    '--tag':
                      c.grade === 1
                        ? 'var(--note-re)'
                        : c.grade === 2
                          ? 'var(--note-son)'
                          : 'var(--note-si)',
                  } as React.CSSProperties
                }
              >
                <h3>{c.id}</h3>
                <div className="t-small t-muted" style={{ marginBottom: 10 }}>
                  Lớp {c.grade} · {c.students.length} học sinh
                </div>
                <Progress done={done} total={all} />
                <div className="t-small t-muted" style={{ marginTop: 8 }}>
                  Mã lớp <b style={{ color: 'var(--ink-primary)' }}>{c.code}</b>
                </div>
              </a>
            )
          })}
        </div>
      </StateGate>
    </>
  )
}

const PASTE_SAMPLE = 'Nguyễn Minh Anh\nTrần Gia Bảo\nLê Khánh Chi\nPhạm Đức Duy\nHoàng Thảo Nguyên'

function ClassDetail({ id }: { id: string }) {
  const cls = CLASSES.find((c) => c.id === id) ?? CLASSES[3]
  const [students, setStudents] = useState<MockStudent[]>(cls?.students ?? [])
  const [paste, setPaste] = useState(false)
  const [text, setText] = useState(PASTE_SAMPLE)
  const [qr, setQr] = useState(false)
  const [picCode, setPicCode] = useState(cls?.picCode ?? false)
  const [toast, say] = useToast()
  if (!cls) return null
  const names = text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)

  const columns: Column<MockStudent>[] = [
    {
      key: 'name',
      header: 'Học sinh',
      render: (s) => (
        <span className="t-subrow">
          <Avatar animal={s.animal} tint={s.tint} size={30} />
          <b>{s.name}</b>
        </span>
      ),
    },
    {
      key: 'last',
      header: 'Vào lần cuối',
      width: '150px',
      render: (s) => <span className="t-muted">{s.lastActive}</span>,
    },
    {
      key: 'sub',
      header: 'Bài đã nộp',
      width: '170px',
      render: (s) => {
        const p = studentProgress(cls.id, s.id)
        return p.total ? (
          <Progress done={p.done} total={p.total} />
        ) : (
          <span className="t-muted">Chưa có bài</span>
        )
      },
    },
  ]

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Lớp học', href: hrefTo('gv', 'lop') }, { label: cls.id }]}
        title={`Lớp ${cls.id}`}
        subtitle={`Khối ${cls.grade} · ${students.length} học sinh`}
        actions={
          <>
            <Button variant="neutral" onClick={() => setQr(true)}>
              <Icon name="in" size={18} />
              In thẻ QR
            </Button>
            <Button onClick={() => setPaste(true)}>
              <Icon name="them" size={18} tone="on-dark" />
              Dán danh sách tên
            </Button>
          </>
        }
      />
      <div className="t-class-grid">
        <DataTable
          columns={columns}
          rows={students}
          rowKey={(s) => s.id}
          caption={`Học sinh lớp ${cls.id}`}
          empty={
            <EmptyState
              icon="hoc-sinh"
              title="Lớp chưa có học sinh"
              hint="Dán danh sách tên để thêm cả lớp một lần."
            />
          }
        />
        <div className="t-stack">
          <section className="sh-card" aria-labelledby="cls-code">
            <h2 id="cls-code">Mã vào lớp</h2>
            <div className="t-code">{cls.code}</div>
            <div className="t-row" style={{ margin: '10px 0' }}>
              <Button variant="neutral" size="sm" onClick={() => say('Đã chép mã lớp')}>
                <Icon name="sao-chep" size={16} />
                Chép mã
              </Button>
              <span className="t-spacer" />
              <QrPlaceholder seed={cls.code} size={84} />
            </div>
            <p className="t-small t-muted" style={{ margin: 0 }}>
              Học sinh quét QR hoặc gõ mã, rồi chọn tên mình.
            </p>
          </section>
          <section className="sh-card" aria-labelledby="cls-pic">
            <h2 id="cls-pic">Chống nhầm tên</h2>
            <Switch checked={picCode} onChange={setPicCode} label="Mã hình 4 con vật" />
            <div
              className="t-animal-row"
              aria-hidden="true"
              style={{ opacity: picCode ? 1 : 0.35 }}
            >
              {ANIMALS.slice(0, 4).map((a) => (
                <img key={a.id} src={a.src} alt="" width={40} height={40} />
              ))}
            </div>
            <p className="t-small t-muted" style={{ marginBottom: 0 }}>
              Mỗi em có 4 con vật riêng, nhập sau khi chọn tên.
            </p>
          </section>
        </div>
      </div>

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
              onClick={() => {
                setStudents((prev) => [
                  ...prev,
                  ...names.map(
                    (n, i): MockStudent => ({
                      id: `new-${prev.length + i}`,
                      name: n,
                      animal: ANIMALS[(prev.length + i) % ANIMALS.length]?.id ?? 'meo',
                      tint: Math.floor((prev.length + i) / ANIMALS.length) % RING_COUNT,
                      lastActive: 'Chưa vào',
                    }),
                  ),
                ])
                setPaste(false)
                say(`Đã thêm ${names.length} học sinh`)
              }}
            >
              Thêm {names.length} học sinh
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
          data-autofocus
        />
      </Dialog>

      <Drawer
        open={qr}
        title={`Thẻ QR lớp ${cls.id}`}
        onClose={() => setQr(false)}
        footer={
          <>
            <Button variant="neutral" onClick={() => setQr(false)}>
              Đóng
            </Button>
            <Button onClick={() => say('Đã gửi tới máy in')}>
              <Icon name="in" size={18} tone="on-dark" />
              In 29 thẻ
            </Button>
          </>
        }
      >
        <p className="t-small t-muted" style={{ marginTop: 0 }}>
          Xem trước 8 thẻ đầu. Mỗi thẻ có mã QR của lớp, tên và con vật của em.
        </p>
        <div className="t-qr-sheet">
          {students.slice(0, 8).map((s) => (
            <div className="t-qr-card" key={s.id}>
              <QrPlaceholder seed={cls.code} size={64} />
              <div>
                <Avatar animal={s.animal} tint={s.tint} size={28} />
                <strong>{s.name}</strong>
                <small>
                  Lớp {cls.id} · {cls.code}
                </small>
              </div>
            </div>
          ))}
        </div>
      </Drawer>
      {toast}
    </>
  )
}

export function Classes({ id }: { id?: string }) {
  return id ? <ClassDetail key={id} id={id} /> : <ClassList />
}
