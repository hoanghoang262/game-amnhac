import { useEffect, useRef, useState } from 'react'
import { go, hrefTo } from '@/shared/lib/hash-router'
import { useLiveHost } from '@/shared/lib/live-channel'
import { useProtoState } from '@/shared/lib/proto-state'
import {
  ASSIGNMENTS,
  LESSONS,
  type MockStep,
  STEP_TYPES,
  submissionsFor,
  TEAMS,
} from '@/shared/mock/data'
import {
  Avatar,
  Button,
  ConfirmDialog,
  Icon,
  PageHeader,
  StateGate,
  StatusChip,
  Switch,
} from '@/shared/ui'
import { ClassTag, Progress, useToast } from './parts'
import { draft } from './state'

const NOTE_COLORS = [
  'var(--note-do)',
  'var(--note-re)',
  'var(--note-mi)',
  'var(--note-fa)',
  'var(--note-son)',
  'var(--note-la)',
  'var(--note-si)',
]
const iconOf = (t: MockStep['type']) => STEP_TYPES.find((x) => x.type === t)?.icon ?? 'tiet-hoc'

function List() {
  const state = useProtoState()
  return (
    <>
      <PageHeader
        title="Tiết học"
        subtitle="Soạn kịch bản từng bước, rồi chiếu lên TV."
        actions={
          <Button onClick={() => go('gv', 'tiet-hoc', 'l1')}>
            <Icon name="them" size={18} tone="on-dark" />
            Soạn tiết mới
          </Button>
        }
      />
      <StateGate
        state={state}
        emptyTitle="Chưa có tiết học nào"
        emptyHint="Soạn tiết đầu tiên: chọn các bước rồi chiếu lên TV."
        emptyAction={<Button onClick={() => go('gv', 'tiet-hoc', 'l1')}>Soạn tiết mới</Button>}
        onRetry={() => location.reload()}
      >
        <div className="t-stack">
          {LESSONS.map((l) => (
            <div className="sh-card t-row" key={l.id} style={{ minHeight: 76 }}>
              <span className="t-classtag" style={{ width: 44, height: 44, padding: 0 }}>
                <Icon name="tiet-hoc" size={24} />
              </span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <a
                  href={hrefTo('gv', 'tiet-hoc', l.id)}
                  style={{
                    fontWeight: 700,
                    fontSize: 16,
                    color: 'inherit',
                    textDecoration: 'none',
                  }}
                >
                  {l.title}
                </a>
                <div className="t-small t-muted">
                  {l.when} · {l.steps} bước
                </div>
              </div>
              <span className="t-row" style={{ gap: 4 }}>
                {l.classes.split(' · ').map((c) => (
                  <ClassTag key={c} id={c} />
                ))}
              </span>
              <Button variant="neutral" onClick={() => go('gv', 'tiet-hoc', l.id)}>
                Sửa
              </Button>
              <Button onClick={() => go('gv', 'tiet-hoc', l.id, 'truc-tiep')}>
                <Icon name="chieu-tv" size={18} tone="on-dark" />
                Bắt đầu trên TV
              </Button>
            </div>
          ))}
        </div>
      </StateGate>
    </>
  )
}

function Editor({ id }: { id: string }) {
  const [steps, setSteps] = useState<MockStep[]>(draft.steps)
  const [sel, setSel] = useState(steps[2]?.id ?? '')
  const [dragId, setDragId] = useState<string | null>(null)
  const [overId, setOverId] = useState<string | null>(null)
  const lesson = LESSONS.find((l) => l.id === id) ?? LESSONS[0]
  const commit = (next: MockStep[]) => {
    draft.steps = next
    setSteps(next)
  }
  const move = (from: number, to: number) => {
    if (to < 0 || to >= steps.length || from === to) return
    const next = [...steps]
    const [it] = next.splice(from, 1)
    if (it) next.splice(to, 0, it)
    commit(next)
  }
  const cur = steps.find((s) => s.id === sel)
  return (
    <>
      <PageHeader
        crumbs={[
          { label: 'Tiết học', href: hrefTo('gv', 'tiet-hoc') },
          { label: lesson?.title ?? '' },
        ]}
        title={lesson?.title ?? 'Tiết học'}
        subtitle={`${steps.length} bước · kéo để đổi thứ tự`}
        actions={
          <Button onClick={() => go('gv', 'tiet-hoc', id, 'truc-tiep')}>
            <Icon name="chieu-tv" size={18} tone="on-dark" />
            Bắt đầu trên TV
          </Button>
        }
      />
      <div className="t-editor">
        <div className="t-stack">
          <ol className="t-steps" aria-label="Các bước của tiết học">
            {steps.map((s, i) => (
              <li
                key={s.id}
                className="t-step"
                draggable
                data-drag={dragId === s.id}
                data-over={overId === s.id && dragId !== s.id}
                onDragStart={() => setDragId(s.id)}
                onDragOver={(e) => {
                  e.preventDefault()
                  setOverId(s.id)
                }}
                onDrop={() => {
                  const from = steps.findIndex((x) => x.id === dragId)
                  move(from, i)
                  setDragId(null)
                  setOverId(null)
                }}
                onDragEnd={() => {
                  setDragId(null)
                  setOverId(null)
                }}
                style={
                  sel === s.id
                    ? { borderColor: 'var(--sh-primary)', background: 'var(--sh-info-wash)' }
                    : undefined
                }
              >
                <span className="grip" aria-hidden="true">
                  <Icon name="keo-tha" size={20} />
                </span>
                <span className="num" style={{ '--n': NOTE_COLORS[i % 7] } as React.CSSProperties}>
                  {i + 1}
                </span>
                <Icon name={iconOf(s.type)} size={22} />
                <button
                  type="button"
                  className="body"
                  onClick={() => setSel(s.id)}
                  style={{
                    background: 'none',
                    border: 0,
                    textAlign: 'left',
                    font: 'inherit',
                    cursor: 'pointer',
                  }}
                >
                  <strong>{s.title}</strong>
                  <small>{s.note}</small>
                </button>
                <span className="acts">
                  <button
                    type="button"
                    className="sh-iconbtn"
                    aria-label={`Đưa bước ${i + 1} lên`}
                    onClick={() => move(i, i - 1)}
                    disabled={i === 0}
                  >
                    <Icon name="len" size={18} />
                  </button>
                  <button
                    type="button"
                    className="sh-iconbtn"
                    aria-label={`Đưa bước ${i + 1} xuống`}
                    onClick={() => move(i, i + 1)}
                    disabled={i === steps.length - 1}
                  >
                    <Icon name="xuong" size={18} />
                  </button>
                  <button
                    type="button"
                    className="sh-iconbtn"
                    aria-label={`Xoá bước ${i + 1}`}
                    onClick={() => commit(steps.filter((x) => x.id !== s.id))}
                  >
                    <Icon name="xoa" size={18} />
                  </button>
                </span>
              </li>
            ))}
          </ol>
          <section aria-labelledby="add-step">
            <h2 id="add-step" style={{ fontSize: 14, margin: '4px 0 8px' }}>
              Thêm bước
            </h2>
            <div className="t-addrow">
              {STEP_TYPES.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  className="t-addtype"
                  onClick={() => {
                    const n: MockStep = {
                      id: `st${Date.now()}`,
                      type: t.type,
                      title: t.label,
                      note: 'Bấm để sửa ghi chú',
                    }
                    commit([...steps, n])
                    setSel(n.id)
                  }}
                >
                  <Icon name={t.icon} size={18} />
                  {t.label}
                </button>
              ))}
            </div>
          </section>
        </div>
        <div className="t-stack">
          {cur && (
            <section className="sh-card t-stack" aria-labelledby="step-detail">
              <h2 id="step-detail" style={{ margin: 0 }}>
                Bước đang chọn
              </h2>
              <label className="sh-field">
                Tiêu đề trên TV
                <input
                  value={cur.title}
                  onChange={(e) =>
                    commit(
                      steps.map((s) => (s.id === cur.id ? { ...s, title: e.target.value } : s)),
                    )
                  }
                />
              </label>
              <label className="sh-field">
                Ghi chú cho cô
                <textarea
                  value={cur.note}
                  style={{ minHeight: 60 }}
                  onChange={(e) =>
                    commit(steps.map((s) => (s.id === cur.id ? { ...s, note: e.target.value } : s)))
                  }
                />
              </label>
            </section>
          )}
        </div>
      </div>
    </>
  )
}

function fmt(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const TV_CODE = 'K7Q2'
const TV_URL = `vonhac.hoangnh.online/tv/${TV_CODE}`

function Live({ id }: { id: string }) {
  const lesson = LESSONS.find((l) => l.id === id) ?? LESSONS[0]
  const [live, set] = useLiveHost()
  const steps = draft.steps
  const assignment = ASSIGNMENTS.find((a) => a.id === 'bt2') ?? ASSIGNMENTS[0]
  const subs = assignment ? submissionsFor(assignment) : []
  const done = subs.filter((s) => s.state !== 'chua-lam')
  const waiting = subs.filter((s) => s.state === 'chua-lam')
  const [now, setNow] = useState(0)
  const [endAsk, setEndAsk] = useState(false)
  const [toast, say] = useToast()
  // Start the live session once when this screen opens.
  // biome-ignore lint/correctness/useExhaustiveDependencies: run once on mount
  useEffect(() => {
    set({
      active: true,
      steps: steps.map((s) => ({ id: s.id, type: s.type, title: s.title })),
      className: '2A3',
      stepIndex: Math.min(live.stepIndex, steps.length - 1),
    })
    return () => set({ active: false, locked: false })
  }, [])
  useEffect(() => {
    if (!live.countdownEnd) return
    const t = setInterval(() => setNow(Date.now()), 250)
    return () => clearInterval(t)
  }, [live.countdownEnd])

  const idx = Math.min(live.stepIndex, steps.length - 1)
  const cur = steps[idx]
  const nextStep = steps[idx + 1]
  const goto = (i: number) =>
    set({ stepIndex: Math.max(0, Math.min(steps.length - 1, i)), countdownEnd: null })
  // Presentation-clicker keys: right/PageDown next, left/PageUp previous (not while typing or in a dialog).
  const key = useRef({ idx, goto })
  key.current = { idx, goto }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if ((e.target as HTMLElement | null)?.closest('input, textarea, select, [role="dialog"]'))
        return
      const { idx: i, goto: g } = key.current
      if (e.key === 'ArrowRight' || e.key === 'PageDown') g(i + 1)
      else if (e.key === 'ArrowLeft' || e.key === 'PageUp') g(i - 1)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const tvHref = `${window.location.pathname}${hrefTo('tv', TV_CODE)}`
  const remain = live.countdownEnd ? live.countdownEnd - now : 120000
  if (!cur) return null
  return (
    <>
      <PageHeader
        crumbs={[
          { label: 'Tiết học', href: hrefTo('gv', 'tiet-hoc') },
          { label: lesson?.title ?? '' },
        ]}
        title="Đang chiếu: lớp 2A3"
        actions={
          <>
            <a
              className="tactile-btn"
              data-variant="neutral"
              href={tvHref}
              target="_blank"
              rel="noreferrer"
              style={{ textDecoration: 'none' }}
            >
              <Icon name="chieu-tv" size={18} />
              Mở màn hình TV (tab mới)
            </a>
            <Button variant="danger" onClick={() => setEndAsk(true)}>
              Kết thúc tiết
            </Button>
          </>
        }
      />
      <div className="t-live">
        <div className="t-stack">
          <section className="sh-card t-live-now" aria-live="polite" aria-label="Bước đang chiếu">
            <div className="kicker">
              <Icon name={iconOf(cur.type)} size={22} />
              Bước {idx + 1} trên {steps.length} · đang chiếu trên TV
            </div>
            <h2>{cur.title}</h2>
            <p style={{ margin: 0, fontSize: 16, color: 'var(--ink-secondary)' }}>{cur.note}</p>
            {cur.type === 'dem-nguoc' && (
              <div className="t-row" style={{ marginTop: 12 }}>
                <span className="t-big-num" style={{ fontSize: 44 }}>
                  {fmt(remain)}
                </span>
                <Button
                  variant="neutral"
                  onClick={() =>
                    set({ countdownEnd: live.countdownEnd ? null : Date.now() + 120000 })
                  }
                >
                  {live.countdownEnd ? 'Dừng' : 'Bắt đầu 2 phút'}
                </Button>
              </div>
            )}
            <div className="t-live-nav">
              <Button variant="neutral" onClick={() => goto(idx - 1)} disabled={idx === 0}>
                <Icon name="buoc-truoc" size={20} />
                Bước trước <kbd>←</kbd>
              </Button>
              <Button onClick={() => goto(idx + 1)} disabled={idx === steps.length - 1}>
                Bước tiếp <kbd>→</kbd>
                <Icon name="buoc-tiep" size={20} tone="on-dark" />
              </Button>
            </div>
          </section>
          <section className="sh-card t-next" aria-label="Bước kế tiếp">
            {nextStep ? (
              <>
                <span className="t-classtag" style={{ width: 44, height: 44, padding: 0 }}>
                  <Icon name={iconOf(nextStep.type)} size={24} />
                </span>
                <div>
                  <div className="t-small t-muted">Tiếp theo (xem trước)</div>
                  <b style={{ fontSize: 16 }}>{nextStep.title}</b>
                </div>
              </>
            ) : (
              <b>Đây là bước cuối cùng.</b>
            )}
          </section>
          <nav className="t-rail" aria-label="Nhảy tới bước">
            {steps.map((s, i) => (
              <button
                key={s.id}
                type="button"
                aria-current={i === idx ? 'step' : undefined}
                data-done={i < idx}
                onClick={() => goto(i)}
              >
                {i + 1}. {s.title}
              </button>
            ))}
          </nav>
          <section
            className="sh-card t-row"
            aria-label="Màn hình TV khác"
            style={{ flexWrap: 'wrap' }}
          >
            <Icon name="chieu-tv" size={22} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="t-small t-muted">Mở trên TV hoặc máy chiếu khác</div>
              <b>
                Mã TV <span className="t-tvcode">{TV_CODE}</span>
              </b>{' '}
              <span className="t-small t-muted">{TV_URL}</span>
            </div>
            <Button
              variant="neutral"
              size="sm"
              onClick={() => {
                void navigator.clipboard?.writeText(`https://${TV_URL}`)
                say('Đã chép địa chỉ TV')
              }}
            >
              <Icon name="sao-chep" size={16} />
              Chép địa chỉ
            </Button>
            <Button
              variant="neutral"
              size="sm"
              aria-pressed={live.tvTheme === 'dark'}
              onClick={() => set({ tvTheme: live.tvTheme === 'dark' ? 'light' : 'dark' })}
            >
              <Icon name="phong-toi" size={16} />
              Phòng tối
            </Button>
            <Switch
              checked={live.active}
              onChange={(v) => set({ active: v })}
              label="Học sinh thấy “Cô đang gọi!”"
            />
          </section>
        </div>
        <div className="t-stack">
          <section className="sh-card" aria-labelledby="lc-team">
            <h2 id="lc-team">Điểm đội</h2>
            {TEAMS.map((t, i) => (
              <div className="t-team" key={t.id}>
                <i style={{ '--c': t.color } as React.CSSProperties} />
                <span style={{ flex: 1 }}>{t.name}</span>
                <button
                  type="button"
                  className="sh-iconbtn t-minus"
                  aria-label={`Trừ 1 điểm đội ${t.name}`}
                  disabled={(live.scores[i] ?? 0) <= 0}
                  onClick={() => set({ scores: live.scores.map((v, k) => (k === i ? v - 1 : v)) })}
                >
                  <span aria-hidden="true">−1</span>
                </button>
                <b>{live.scores[i]}</b>
                <button
                  type="button"
                  className="sh-iconbtn t-plus"
                  aria-label={`Cộng 1 điểm cho đội ${t.name}`}
                  onClick={() => set({ scores: live.scores.map((v, k) => (k === i ? v + 1 : v)) })}
                >
                  <span aria-hidden="true">+1</span>
                </button>
              </div>
            ))}
          </section>
          <section className="sh-card t-stack" aria-labelledby="lc-stu" style={{ gap: 8 }}>
            <h2 id="lc-stu" style={{ margin: 0 }}>
              Máy học sinh
            </h2>
            <Button
              className="t-lockbtn"
              variant="neutral"
              aria-pressed={live.locked}
              onClick={() => set({ locked: !live.locked })}
            >
              <Icon
                name={live.locked ? 'khoa' : 'mo-khoa'}
                size={18}
                tone={live.locked ? 'on-dark' : 'ink'}
              />
              {live.locked ? 'Đang khoá · bấm để mở' : 'Khoá máy HS'}
            </Button>
            <Button variant="neutral" onClick={() => set({ pushed: assignment?.title ?? null })}>
              <Icon name="day-bai" size={18} />
              Đẩy bài xuống máy HS
            </Button>
            {live.pushed && (
              <StatusChip tone="success" icon="xong">
                Đã đẩy: {live.pushed}
              </StatusChip>
            )}
          </section>
          <section className="sh-card t-stack" aria-labelledby="lc-who" style={{ gap: 6 }}>
            <h2 id="lc-who" style={{ margin: 0 }}>
              Ai đã nộp
            </h2>
            <Progress done={done.length} total={subs.length} />
            <div className="t-row" style={{ flexWrap: 'wrap', gap: 6 }}>
              <span className="t-small t-muted">Chưa nộp ({waiting.length})</span>
              {waiting.slice(0, 8).map((s) => (
                <span key={s.studentId} title={s.name}>
                  <Avatar animal={s.animal} tint={s.tint} size={26} />
                </span>
              ))}
            </div>
          </section>
        </div>
      </div>
      <ConfirmDialog
        open={endAsk}
        title="Kết thúc tiết học?"
        message="TV và máy học sinh sẽ ngừng theo cô. Điểm đội được giữ lại."
        confirmLabel="Kết thúc tiết"
        cancelLabel="Tiếp tục dạy"
        danger
        onCancel={() => setEndAsk(false)}
        onConfirm={() => {
          setEndAsk(false)
          go('gv', 'tiet-hoc')
        }}
      />
      {toast}
    </>
  )
}

export function Lessons({ id, mode }: { id?: string; mode?: string }) {
  if (id && mode === 'truc-tiep') return <Live key={id} id={id} />
  if (id) return <Editor key={id} id={id} />
  return <List />
}
