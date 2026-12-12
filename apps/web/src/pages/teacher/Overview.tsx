import type { TeacherMe } from '@vonhac/contracts'
import { useApi, useQuery } from '@/shared/api'
import { Icon, type IconName, PageHeader, StateGate } from '@/shared/ui'

const QUICK: { label: string; icon: IconName; href: string }[] = [
  { label: 'Quản lý lớp học', icon: 'lop-hoc', href: '/gv/lop' },
  { label: 'Tiết học (sắp có)', icon: 'tiet-hoc', href: '/gv/tiet-hoc' },
  { label: 'Bài tập (sắp có)', icon: 'bai-tap', href: '/gv/bai-tap' },
]

const short = (name: string) => name.replace(/^Cô\s+(Nguyễn\s+Thị\s+)?/i, 'cô ')

/** Teacher "Tổng quan": kept simple until lessons and assignments exist. */
export function Overview({ me }: { me: TeacherMe | null }) {
  const api = useApi()
  const classes = useQuery(() => api.gvListClasses(), [api])
  const list = classes.data?.classes ?? []
  const pupils = list.reduce((n, c) => n + c.studentCount, 0)
  const state = classes.state === 'ready' && list.length === 0 ? 'empty' : classes.state
  return (
    <>
      <PageHeader
        title={me ? `Chào ${short(me.displayName)}` : 'Tổng quan'}
        subtitle={me?.school}
      />
      <StateGate
        state={state}
        emptyTitle="Cô chưa có lớp nào"
        emptyHint="Vào mục Lớp học để thêm lớp đầu tiên và dán danh sách tên học sinh."
        emptyAction={
          <a className="tactile-btn" data-variant="primary" href="/gv/lop">
            Đến Lớp học
          </a>
        }
        onRetry={classes.reload}
      >
        <div className="t-grid t-grid-2">
          <section className="sh-card" aria-labelledby="ov-num">
            <h2 id="ov-num">Lớp của cô</h2>
            <div className="t-row" style={{ gap: 32 }}>
              <div>
                <div className="t-big-num" data-testid="ov-classes">
                  {list.length}
                </div>
                <div className="t-small t-muted">lớp</div>
              </div>
              <div>
                <div className="t-big-num" data-testid="ov-pupils">
                  {pupils}
                </div>
                <div className="t-small t-muted">học sinh</div>
              </div>
            </div>
          </section>
          <section className="sh-card" aria-labelledby="ov-quick">
            <h2 id="ov-quick">Đi nhanh</h2>
            <div className="t-quick">
              {QUICK.map((q) => (
                <a key={q.href} href={q.href}>
                  <Icon name={q.icon} size={22} />
                  {q.label}
                </a>
              ))}
            </div>
          </section>
        </div>
      </StateGate>
    </>
  )
}
