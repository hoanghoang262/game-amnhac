import { go, hrefTo } from '@/shared/lib/hash-router'
import { useProtoState } from '@/shared/lib/proto-state'
import {
  ASSIGNMENTS,
  CLASSES,
  dayLabel,
  LESSONS,
  TEACHER,
  TO_GRADE_TOTAL,
  TODAY_LABEL,
} from '@/shared/mock/data'
import { Button, Icon, type IconName, PageHeader, StateGate, StatusChip } from '@/shared/ui'
import { ClassTag, Progress } from './parts'

const QUICK: { label: string; icon: IconName; href: string }[] = [
  { label: 'Giao bài mới', icon: 'bai-tap', href: hrefTo('gv', 'bai-tap', 'moi') },
  { label: 'Soạn tiết học', icon: 'tiet-hoc', href: hrefTo('gv', 'tiet-hoc', 'l1') },
  { label: 'Dán danh sách lớp', icon: 'lop-hoc', href: hrefTo('gv', 'lop', '2A3') },
  { label: 'Nhập bài hát', icon: 'kho-bai-hat', href: hrefTo('gv', 'bai-hat') },
]

/** Teacher "Tổng quan": today's to-do first, quick actions last. */
export function Overview() {
  const pending = ASSIGNMENTS.filter((a) => a.toGrade > 0)
  const total = TO_GRADE_TOTAL
  const state = useProtoState()
  const lagging = ASSIGNMENTS.filter((a) => a.status === 'mo' && a.submitted / a.total < 0.5)
  return (
    <>
      <PageHeader
        title={`Chào ${TEACHER.name.replace('Cô Nguyễn Thị ', 'cô ')}`}
        subtitle={`${TODAY_LABEL} · hôm nay có 1 tiết học và ${total} bài chờ chấm`}
        actions={
          <Button onClick={() => go('gv', 'bai-tap', 'moi')}>
            <Icon name="them" size={18} tone="on-dark" />
            Giao bài mới
          </Button>
        }
      />
      <StateGate
        state={state}
        skeleton={
          <div className="t-grid t-grid-2">
            <div className="sh-card" style={{ height: 260 }}>
              <span className="sh-skel" style={{ width: '30%', height: 20 }} />
            </div>
            <div className="sh-card" style={{ height: 260 }}>
              <span className="sh-skel" style={{ width: '50%', height: 20 }} />
            </div>
          </div>
        }
        emptyTitle="Hôm nay chưa có việc"
        emptyHint="Giao bài hoặc soạn tiết học để bắt đầu."
        onRetry={() => location.reload()}
      >
        <div className="t-grid t-grid-2">
          <div className="t-stack">
            <section className="sh-card" aria-labelledby="ov-grade">
              <div className="t-row" style={{ marginBottom: 6 }}>
                <h2 id="ov-grade" style={{ margin: 0 }}>
                  Bài chờ chấm
                </h2>
                <StatusChip tone="warning">{total} bài</StatusChip>
                <span className="t-spacer" />
                <a href={hrefTo('gv', 'bai-tap')} className="t-small">
                  Xem tất cả bài tập
                </a>
              </div>
              <ul className="t-list">
                {pending.map((a) => (
                  <li key={a.id}>
                    <ClassTag id={a.classId} />
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ fontWeight: 600 }}>{a.title}</b>
                      <br />
                      <span className="t-small t-muted">Hạn {dayLabel(a.due)}</span>
                    </span>
                    <span className="t-big-num" style={{ fontSize: 22 }}>
                      {a.toGrade}
                    </span>
                    <Button variant="neutral" size="sm" onClick={() => go('gv', 'bai-tap', a.id)}>
                      Chấm
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
            <section className="sh-card" aria-labelledby="ov-miss">
              <h2 id="ov-miss">Lớp chưa nộp đủ bài</h2>
              <ul className="t-list">
                {lagging.map((a) => (
                  <li key={a.id}>
                    <ClassTag id={a.classId} />
                    <span style={{ width: 190 }}>{a.title}</span>
                    <span style={{ flex: 1 }}>
                      <Progress done={a.submitted} total={a.total} />
                    </span>
                    <Button variant="neutral" size="sm">
                      Nhắc lớp
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
          <div className="t-stack">
            <section className="sh-card t-hero-lesson" aria-labelledby="ov-next">
              <div className="t-row t-small t-muted" style={{ marginBottom: 6 }}>
                <Icon name="lich" size={16} />
                Tiết sắp tới · hôm nay, tiết 3 (14:10)
              </div>
              <h2 id="ov-next" style={{ fontSize: 20 }}>
                {LESSONS[0]?.title}
              </h2>
              <div className="t-row" style={{ marginBottom: 14 }}>
                <ClassTag id="2A3" />
                <ClassTag id="2A1" />
                <span className="t-small t-muted">{LESSONS[0]?.steps} bước</span>
              </div>
              <div className="t-row">
                <Button onClick={() => go('gv', 'tiet-hoc', 'l1', 'truc-tiep')}>
                  <Icon name="chieu-tv" size={18} tone="on-dark" />
                  Bắt đầu trên TV
                </Button>
                <Button variant="neutral" onClick={() => go('gv', 'tiet-hoc', 'l1')}>
                  Sửa tiết
                </Button>
              </div>
            </section>
            <section className="sh-card" aria-labelledby="ov-quick">
              <h2 id="ov-quick">Việc hay làm</h2>
              <div className="t-quick">
                {QUICK.map((q) => (
                  <a key={q.label} href={q.href}>
                    <Icon name={q.icon} size={22} />
                    {q.label}
                  </a>
                ))}
              </div>
            </section>
            <p className="t-small t-muted" style={{ margin: 0 }}>
              {CLASSES.length} lớp · {CLASSES.reduce((n, c) => n + c.students.length, 0)} học sinh
            </p>
          </div>
        </div>
      </StateGate>
    </>
  )
}
