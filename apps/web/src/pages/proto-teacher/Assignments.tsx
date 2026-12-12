import { useEffect, useMemo, useRef, useState } from 'react'
import { go, hrefTo } from '@/shared/lib/hash-router'
import { pushToLive } from '@/shared/lib/live-channel'
import { useProtoState } from '@/shared/lib/proto-state'
import {
  ASSIGNMENTS,
  CLASSES,
  dayLabel,
  daysFromToday,
  type MockAssignment,
  type MockSubmission,
  SONGS,
  submissionsFor,
  TEMPLATES,
  TODAY,
} from '@/shared/mock/data'
import { samplePaper } from '@/shared/mock/pieces'
import {
  Avatar,
  Button,
  type Column,
  DataTable,
  EmptyState,
  Icon,
  PageHeader,
  StarRating,
  StateGate,
  StatusChip,
  Tabs,
} from '@/shared/ui'
import { BeadRow, StaffView } from '@/widgets/sketchbook-page'
import { ClassTag, Progress, useToast } from './parts'
import { draft } from './state'

const STATUS: Record<
  MockAssignment['status'],
  { label: string; tone: 'success' | 'neutral' | 'draft' }
> = {
  mo: { label: 'Đang mở', tone: 'success' },
  'het-han': { label: 'Hết hạn', tone: 'neutral' },
  nhap: { label: 'Nháp', tone: 'draft' },
}

const dueText = (a: MockAssignment) => (a.due ? dayLabel(a.due) : 'Chưa đặt')

function List() {
  const state = useProtoState()
  const [cls, setCls] = useState('')
  const [status, setStatus] = useState('')
  const [due, setDue] = useState('')
  const rows = ASSIGNMENTS.filter((a) => {
    const d = a.due ? daysFromToday(a.due) : null
    return (
      (!cls || a.classId === cls) &&
      (!status || a.status === status) &&
      (!due ||
        (due === 'soon'
          ? d !== null && d >= 0 && d <= 3
          : due === 'late'
            ? d !== null && d < 0
            : d === null))
    )
  })
  const columns: Column<MockAssignment>[] = [
    {
      key: 't',
      header: 'Bài tập',
      sort: (a, b) => a.title.localeCompare(b.title, 'vi'),
      render: (a) => {
        const t = TEMPLATES.find((x) => x.id === a.template)
        return (
          <span className="t-subrow">
            <span className="t-classtag" style={{ minWidth: 30, padding: 0 }}>
              <Icon name={t?.icon ?? 'bai-tap'} size={18} />
            </span>
            <span style={{ minWidth: 0 }}>
              <b>{a.title}</b>
              <br />
              <span className="t-small t-muted">{t?.name}</span>
            </span>
          </span>
        )
      },
    },
    { key: 'c', header: 'Lớp', width: '74px', render: (a) => <ClassTag id={a.classId} /> },
    {
      key: 'd',
      header: 'Hạn nộp',
      width: '130px',
      sort: (a, b) => (a.due || '9').localeCompare(b.due || '9'),
      render: (a) => (
        <span className={a.due && daysFromToday(a.due) < 0 ? 't-muted' : ''}>{dueText(a)}</span>
      ),
    },
    {
      key: 'p',
      header: 'Đã nộp',
      width: '150px',
      sort: (a, b) => a.submitted / a.total - b.submitted / b.total,
      render: (a) => <Progress done={a.submitted} total={a.total} />,
    },
    {
      key: 'g',
      header: 'Chờ chấm',
      width: '100px',
      sort: (a, b) => a.toGrade - b.toGrade,
      render: (a) =>
        a.toGrade ? (
          <StatusChip tone="warning">{a.toGrade} bài</StatusChip>
        ) : (
          <span className="t-muted">—</span>
        ),
    },
    {
      key: 's',
      header: 'Trạng thái',
      width: '110px',
      render: (a) => <StatusChip tone={STATUS[a.status].tone}>{STATUS[a.status].label}</StatusChip>,
    },
  ]
  const create = (
    <Button onClick={() => go('gv', 'bai-tap', 'moi')}>
      <Icon name="them" size={18} tone="on-dark" />
      Tạo bài tập
    </Button>
  )
  return (
    <>
      <PageHeader title="Bài tập" subtitle={`${ASSIGNMENTS.length} bài đã tạo`} actions={create} />
      <StateGate
        state={state}
        skeleton={
          <DataTable columns={columns} rows={[]} rowKey={() => ''} caption="Đang tải" loading />
        }
        emptyTitle="Chưa có bài tập nào"
        emptyHint="Tạo bài đầu tiên từ một mẫu có sẵn."
        emptyAction={create}
        onRetry={() => location.reload()}
      >
        <div className="t-toolbar" role="group" aria-label="Lọc bài tập">
          <Icon name="loc" size={18} />
          <select aria-label="Lớp" value={cls} onChange={(e) => setCls(e.target.value)}>
            <option value="">Tất cả lớp</option>
            {CLASSES.map((c) => (
              <option key={c.id}>{c.id}</option>
            ))}
          </select>
          <select
            aria-label="Trạng thái"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">Mọi trạng thái</option>
            <option value="mo">Đang mở</option>
            <option value="het-han">Hết hạn</option>
            <option value="nhap">Nháp</option>
          </select>
          <select aria-label="Hạn nộp" value={due} onChange={(e) => setDue(e.target.value)}>
            <option value="">Mọi hạn</option>
            <option value="soon">Sắp đến hạn (3 ngày)</option>
            <option value="late">Đã quá hạn</option>
            <option value="none">Chưa đặt hạn</option>
          </select>
          <span className="t-spacer" />
          <span className="t-small t-muted">{rows.length} bài</span>
        </div>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(a) => a.id}
          caption="Danh sách bài tập"
          onRowClick={(a) => go('gv', 'bai-tap', a.id)}
          empty={
            <EmptyState icon="bai-tap" title="Không có bài nào khớp" hint="Thử bỏ bớt bộ lọc." />
          }
        />
      </StateGate>
    </>
  )
}

const PHRASES = [
  { id: 'p1', title: 'Câu 1: Đô Mi Son Mi', note: '2/4 · 4 ô nhịp' },
  { id: 'p2', title: 'Câu 2: Son La Si Đô', note: '2/4 · 4 ô nhịp' },
  { id: 'p3', title: 'Câu 3: Đô Rê Mi Pha Son', note: '3/4 · 4 ô nhịp' },
]
type ContentKind = 'phrase' | 'song' | 'blank'
const CONTENT_LABEL: Record<ContentKind, { name: string; blurb: string }> = {
  phrase: { name: 'Một câu nhạc', blurb: 'Học sinh nghe hoặc nhìn câu mẫu' },
  song: { name: 'Bài hát trong kho', blurb: 'Chỉ bài cô đã duyệt' },
  blank: { name: 'Để trống', blurb: 'Học sinh tự làm từ đầu' },
}

function Create() {
  const [tpl, setTpl] = useState('sang-tac')
  const [kind, setKind] = useState<ContentKind>('blank')
  const [phrase, setPhrase] = useState('p1')
  const [song, setSong] = useState('s1')
  const [classId, setClassId] = useState('2A3')
  const [levelEdit, setLevelEdit] = useState(false)
  const [level, setLevel] = useState<number | null>(null)
  const [due, setDue] = useState('2026-12-14')
  const [title, setTitle] = useState('Bước chân nhỏ')
  const [toast, say] = useToast()
  const t = TEMPLATES.find((x) => x.id === tpl)
  const cls = CLASSES.find((c) => c.id === classId)
  const grade = cls?.grade ?? 2
  const lv = level ?? grade
  const todayIso = `${TODAY.getFullYear()}-${String(TODAY.getMonth() + 1).padStart(2, '0')}-${String(TODAY.getDate()).padStart(2, '0')}`
  const needs = tpl === 'chep-lai' ? 'phrase' : tpl === 'choi-theo' ? 'song' : null
  const contentOk = needs === null || kind === needs
  const [lo, hi] = (t?.grades.match(/\d/g) ?? ['1', '3']).map(Number)
  const gradeOk = grade >= (lo ?? 1) && grade <= (hi ?? 3)
  const dueOk = due >= todayIso
  const titleOk = title.trim().length > 0
  const ready = contentOk && dueOk && titleOk
  const approved = SONGS.filter((s) => s.status === 'da-duyet')

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Bài tập', href: hrefTo('gv', 'bai-tap') }, { label: 'Tạo bài tập' }]}
        title="Tạo bài tập"
        subtitle="Chọn mẫu, chọn nội dung, rồi giao cho lớp."
      />
      <div className="t-create">
        <div className="t-stack">
          <section aria-labelledby="mau">
            <h2 id="mau" className="t-step-title">
              1. Chọn mẫu bài
            </h2>
            <div className="t-templates">
              {TEMPLATES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className="t-template"
                  aria-pressed={tpl === m.id}
                  onClick={() => {
                    setTpl(m.id)
                    setKind(
                      m.id === 'chep-lai' ? 'phrase' : m.id === 'choi-theo' ? 'song' : 'blank',
                    )
                  }}
                >
                  <span className="ico">
                    <Icon name={m.icon} size={26} />
                  </span>
                  <span>
                    <strong>{m.name}</strong>
                    <p>{m.blurb}</p>
                    <small>
                      {m.grades} · {m.auto}
                    </small>
                  </span>
                </button>
              ))}
            </div>
          </section>
          <section aria-labelledby="nd">
            <h2 id="nd" className="t-step-title">
              2. Nội dung bài
            </h2>
            <div className="t-templates" role="radiogroup" aria-label="Loại nội dung">
              {(Object.keys(CONTENT_LABEL) as ContentKind[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  role="radio"
                  aria-checked={kind === k}
                  className="t-template"
                  style={{ minHeight: 64 }}
                  onClick={() => setKind(k)}
                >
                  <span>
                    <strong>{CONTENT_LABEL[k].name}</strong>
                    <p>{CONTENT_LABEL[k].blurb}</p>
                  </span>
                </button>
              ))}
            </div>
            {kind === 'phrase' && (
              <label className="sh-field" style={{ marginTop: 10, maxWidth: 360 }}>
                Chọn câu nhạc
                <select value={phrase} onChange={(e) => setPhrase(e.target.value)}>
                  {PHRASES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} ({p.note})
                    </option>
                  ))}
                </select>
              </label>
            )}
            {kind === 'song' && (
              <label className="sh-field" style={{ marginTop: 10, maxWidth: 360 }}>
                Chọn bài hát đã duyệt
                <select value={song} onChange={(e) => setSong(e.target.value)}>
                  {approved.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.level})
                    </option>
                  ))}
                </select>
              </label>
            )}
            {!contentOk && (
              <p className="t-error" role="alert">
                Mẫu “{t?.name}” cần {needs === 'phrase' ? 'một câu nhạc' : 'một bài hát'}. Hãy chọn
                nội dung.
              </p>
            )}
          </section>
        </div>
        <section
          className="sh-card t-stack"
          aria-labelledby="giao"
          style={{ position: 'sticky', top: 0 }}
        >
          <h2 id="giao" style={{ margin: 0 }}>
            3. Giao cho lớp
          </h2>
          <div className="t-small t-muted">
            Mẫu: <b style={{ color: 'var(--ink-primary)' }}>{t?.name}</b>
          </div>
          <label className="sh-field">
            Tên bài
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={!titleOk}
            />
          </label>
          <label className="sh-field">
            Lớp
            <select
              value={classId}
              onChange={(e) => {
                setClassId(e.target.value)
                setLevel(null)
                setLevelEdit(false)
              }}
            >
              {CLASSES.map((c) => (
                <option key={c.id}>{c.id}</option>
              ))}
            </select>
          </label>
          {!gradeOk && (
            <p className="t-error" role="alert">
              Mẫu này dành cho {t?.grades}. Lớp {classId} học khối {grade}.
            </p>
          )}
          <label className="sh-field">
            Hạn nộp
            <input
              type="date"
              value={due}
              min={todayIso}
              onChange={(e) => setDue(e.target.value)}
              aria-invalid={!dueOk}
            />
          </label>
          {!dueOk && (
            <p className="t-error" role="alert">
              Hạn nộp đã qua. Chọn từ hôm nay trở đi.
            </p>
          )}
          <div className="sh-field">
            Cấp độ
            <div className="t-row">
              <b style={{ fontWeight: 700 }}>Lớp {lv}</b>
              <span className="t-small t-muted">theo khối của lớp {classId}</span>
              <span className="t-spacer" />
              {!levelEdit && (
                <Button variant="neutral" size="sm" onClick={() => setLevelEdit(true)}>
                  Đổi
                </Button>
              )}
            </div>
            {levelEdit && (
              <div className="t-seg" role="group" aria-label="Cấp độ">
                {[1, 2, 3].map((l) => (
                  <button key={l} type="button" aria-pressed={lv === l} onClick={() => setLevel(l)}>
                    Lớp {l}
                  </button>
                ))}
              </div>
            )}
            {lv !== grade && (
              <p className="t-warn" role="alert">
                Lớp {classId} học khối {grade}. Cấp độ Lớp {lv} có thể{' '}
                {lv > grade ? 'quá khó' : 'quá dễ'} với các em.
              </p>
            )}
          </div>
          <Button
            disabled={!ready}
            onClick={() => {
              say(`Đã giao “${title}” cho lớp ${classId}`)
              setTimeout(() => go('gv', 'bai-tap'), 900)
            }}
          >
            <Icon name="xong" size={18} tone="on-dark" />
            Giao bài cho lớp {classId}
          </Button>
          <Button variant="neutral">Lưu nháp</Button>
        </section>
      </div>
      {toast}
    </>
  )
}

type Tab = 'cho' | 'da' | 'chua'
interface Grade {
  stars: number
  comment: string
  graded: boolean
  voice: boolean
}

/** Index of the "Chiếu bài hay" step in the running lesson (falls back to the default script). */
function liveStepIndex(): number {
  const steps = draft.steps
  const i = steps.findIndex((x) => x.type === 'bai-hay')
  return i < 0 ? 3 : i
}

function hintText(template: string, sig: string): string {
  switch (template) {
    case 'hat-mau':
      return 'Chuỗi đủ 8 ô hạt, đúng nhịp 2/4.'
    case 'chep-lai':
      return 'Khớp 7/8 nốt với câu mẫu.'
    case 'ghep-khuong':
      return 'Đủ mảnh: dòng nhạc, khóa Son, số chỉ nhịp.'
    case 'xep-cau':
      return 'Xếp đúng 3/4 câu.'
    case 'choi-theo':
      return 'Đúng 86% nốt, đúng nhịp 80%.'
    default:
      return `Đủ 4 ô nhịp, đúng nhịp ${sig}.`
  }
}

function Inbox({ a }: { a: MockAssignment }) {
  const subs = useMemo(() => submissionsFor(a), [a])
  const [grades, setGrades] = useState<Record<string, Grade>>(() =>
    Object.fromEntries(
      subs.map((s) => [
        s.studentId,
        { stars: s.stars, comment: s.comment, graded: s.state === 'da-xem', voice: false },
      ]),
    ),
  )
  const tabOf = (s: MockSubmission): Tab =>
    s.state === 'chua-lam' ? 'chua' : grades[s.studentId]?.graded ? 'da' : 'cho'
  const [tab, setTab] = useState<Tab>('cho')
  const list = subs.filter((s) => tabOf(s) === tab)
  const [sel, setSel] = useState<string | null>(
    () => subs.find((s) => s.state === 'da-nop')?.studentId ?? null,
  )
  const cur = list.find((s) => s.studentId === sel) ?? (tab === 'cho' ? null : (list[0] ?? null))
  const g = cur ? grades[cur.studentId] : undefined
  const [playing, setPlaying] = useState(false)
  const [rec, setRec] = useState(false)
  const [toast, say] = useToast()
  const count = (t: Tab) => subs.filter((s) => tabOf(s) === t).length
  const gradeIdx = subs.findIndex((s) => s.studentId === cur?.studentId)
  const cls = CLASSES.find((c) => c.id === a.classId)
  const paper = samplePaper(cls?.grade ?? 2, Math.max(gradeIdx, 0))

  const patch = (p: Partial<Grade>) => {
    if (!cur) return
    setGrades((all) => ({ ...all, [cur.studentId]: { ...(all[cur.studentId] as Grade), ...p } }))
  }
  const pick = (id: string | null) => {
    setSel(id)
    setPlaying(false)
    setRec(false)
  }
  const saveNext = () => {
    if (!cur || !g) return
    if (g.stars < 1) {
      say('Chọn số sao trước khi lưu')
      return
    }
    const idx = list.findIndex((s) => s.studentId === cur.studentId)
    const next = list[idx + 1] ?? list[idx - 1] ?? null
    patch({ graded: true })
    say(`Đã lưu bài của ${cur.name.split(' ').slice(-1)[0]}`)
    pick(tab === 'cho' ? (next?.studentId ?? null) : cur.studentId)
  }
  // Keys: 1/2/3 stars, A accept suggestion, Enter save and next.
  const latest = useRef({ cur, g, saveNext, patch })
  latest.current = { cur, g, saveNext, patch }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (t?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      const { cur: c, g: gr, saveNext: save, patch: p } = latest.current
      if (!c || !gr || tab === 'chua') return
      if (e.key === '1' || e.key === '2' || e.key === '3') p({ stars: Number(e.key) })
      else if (e.key === 'a' || e.key === 'A') p({ stars: c.hint })
      else if (e.key === 'Enter' && !t?.closest('button:not([role="radio"]), a, tr')) save()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [tab])

  const columns: Column<MockSubmission>[] = [
    {
      key: 'n',
      header: 'Học sinh',
      render: (s) => (
        <span className="t-subrow">
          <Avatar animal={s.animal} tint={s.tint} size={26} />
          <b>{s.name}</b>
        </span>
      ),
    },
    {
      key: 's',
      header: 'Tình trạng',
      width: '140px',
      render: (s) => {
        const gr = grades[s.studentId]
        if (s.state === 'chua-lam') return <StatusChip icon="chua-lam">Chưa nộp</StatusChip>
        return gr?.graded ? (
          <StarRating value={gr.stars} size="sm" />
        ) : (
          <StatusChip tone="info" icon="da-nop">
            Chờ chấm
          </StatusChip>
        )
      },
    },
  ]
  const sig = paper.piece.timeSig

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Bài tập', href: hrefTo('gv', 'bai-tap') }, { label: a.title }]}
        title={a.title}
        subtitle={`Lớp ${a.classId} · hạn ${dueText(a)} · ${count('cho') + count('da')}/${subs.length} bài đã nộp · ${count('cho')} chờ chấm`}
      />
      <Tabs
        label="Bài nộp"
        value={tab}
        onChange={(t) => {
          setTab(t as Tab)
          setSel(null)
        }}
        tabs={[
          { id: 'cho', label: 'Chờ chấm', count: count('cho') },
          { id: 'da', label: 'Đã chấm', count: count('da') },
          { id: 'chua', label: 'Chưa nộp', count: count('chua') },
        ]}
      />
      <div className="t-inbox">
        <DataTable
          columns={columns}
          rows={list}
          rowKey={(s) => s.studentId}
          caption="Bài nộp của học sinh"
          selectedKey={cur?.studentId ?? null}
          onRowClick={(s) => pick(s.studentId)}
          empty={<EmptyState icon="bai-tap" title="Không có bài nào ở mục này" />}
        />
        {tab === 'cho' && !cur ? (
          <section className="sh-card t-done" aria-live="polite">
            <Icon name="xong" size={48} />
            <h2>Xong cả lớp!</h2>
            <p className="t-muted">
              Cô đã chấm hết {count('da')} bài của lớp {a.classId}.
            </p>
            <div className="t-row">
              <Button variant="neutral" onClick={() => setTab('da')}>
                Xem bài đã chấm
              </Button>
              <Button onClick={() => go('gv', 'bai-tap')}>Về danh sách bài tập</Button>
            </div>
          </section>
        ) : cur && g && tab !== 'chua' ? (
          <section className="sh-card t-stack" aria-label={`Bài của ${cur.name}`}>
            <div className="t-row">
              <Avatar animal={cur.animal} tint={cur.tint} size={40} />
              <div>
                <b style={{ fontSize: 16 }}>{cur.name}</b>
                <div className="t-small t-muted">Nộp lúc {cur.when}</div>
              </div>
              <span className="t-spacer" />
              <Button
                variant="neutral"
                onClick={() => {
                  pushToLive({
                    active: true,
                    stepIndex: Math.max(0, liveStepIndex()),
                    showcase: {
                      name: cur.name,
                      animal: cur.animal,
                      tint: cur.tint,
                      stars: g.graded ? g.stars : 0,
                      grade: cls?.grade ?? 2,
                      idx: Math.max(gradeIdx, 0),
                    },
                  })
                  say('Đã chiếu bài lên TV')
                }}
              >
                <Icon name="chieu-tv" size={18} />
                Chiếu lên TV
              </Button>
            </div>
            <div className="t-preview-paper">
              <div className="ro-staff" role="group" aria-label="Bài đã nộp, chỉ để xem">
                {paper.level === 1 ? (
                  <BeadRow piece={paper.piece} fixedWidth={560} />
                ) : (
                  <StaffView
                    piece={paper.piece}
                    level={paper.level}
                    colorNotes
                    interactive={false}
                    playingId={playing ? paper.piece.measures[0]?.[0]?.id : null}
                  />
                )}
              </div>
            </div>
            <div className="t-row">
              <button
                type="button"
                className="t-play"
                onClick={() => setPlaying((p) => !p)}
                aria-pressed={playing}
              >
                <Icon name={playing ? 'dung' : 'phat'} size={22} tone="on-dark" />
                {playing ? 'Dừng' : 'Nghe bài'}
              </button>
              <div className="t-play-bar" data-on={playing} key={String(playing)}>
                <i />
              </div>
              <span className="t-small t-muted">0:04</span>
            </div>
            <div className="t-suggest">
              <StarRating value={cur.hint} suggestion size="sm" />
              <span>
                <b>Gợi ý: {cur.hint} sao.</b> {hintText(a.template, sig)} Cô quyết định.
              </span>
              <Button variant="neutral" size="sm" onClick={() => patch({ stars: cur.hint })}>
                Nhận gợi ý <kbd>A</kbd>
              </Button>
            </div>
            <div className="t-row" style={{ alignItems: 'flex-start' }}>
              <div style={{ width: 170 }}>
                <div className="t-small t-muted" style={{ marginBottom: 4 }}>
                  Cho sao <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>
                </div>
                <StarRating value={g.stars} onChange={(n) => patch({ stars: n })} size="lg" />
                {g.stars > 0 && (
                  <button type="button" className="t-linkbtn" onClick={() => patch({ stars: 0 })}>
                    Bỏ sao
                  </button>
                )}
              </div>
              <label className="sh-field" style={{ flex: 1 }}>
                Nhận xét
                <textarea
                  value={g.comment}
                  onChange={(e) => patch({ comment: e.target.value })}
                  style={{ minHeight: 48 }}
                  placeholder="Viết lời khen hoặc gợi ý cho em"
                />
              </label>
            </div>
            <div className="t-row">
              <Button
                variant="neutral"
                aria-pressed={rec}
                onClick={() => {
                  if (rec) patch({ voice: true })
                  setRec((r) => !r)
                }}
              >
                {rec ? (
                  <span className="t-rec">
                    <span className="t-rec-dot" /> Đang ghi 0:07 · bấm để dừng
                  </span>
                ) : (
                  <>
                    <Icon name="ghi-am" size={18} />
                    Ghi âm nhận xét
                  </>
                )}
              </Button>
              {g.voice && (
                <StatusChip tone="success" icon="xong">
                  Có ghi âm 0:07
                </StatusChip>
              )}
              <span className="t-spacer" />
              <Button onClick={saveNext} aria-disabled={g.stars < 1}>
                {tab === 'cho' ? 'Lưu và bạn kế tiếp' : 'Lưu'} <kbd>Enter</kbd>
              </Button>
            </div>
          </section>
        ) : (
          <EmptyState
            icon="bai-tap"
            title={tab === 'chua' ? 'Các em này chưa nộp bài' : 'Chọn một bài ở bên trái'}
            hint={tab === 'chua' ? 'Nhắc lớp ở trang Tổng quan.' : undefined}
          />
        )}
      </div>
      {toast}
    </>
  )
}

export function Assignments({ sub }: { sub?: string }) {
  if (sub === 'moi') return <Create />
  if (sub) {
    const a = ASSIGNMENTS.find((x) => x.id === sub)
    return a ? <Inbox key={sub} a={a} /> : <List />
  }
  return <List />
}
