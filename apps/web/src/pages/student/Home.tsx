import {
  assignmentPhase,
  type StudentAssignmentCard,
  type StudentSession,
  TEMPLATES,
} from '@vonhac/contracts'
import { httpStatus, useApi, useQuery } from '@/shared/api'
import { PROTO_ART } from '@/shared/assets/proto'
import { Icon, type IconName, StarRating } from '@/shared/ui'
import { Mascot } from './parts'

const TILES: { id: string; label: string; icon: IconName; color: string; href: string }[] = [
  { id: 'vo', label: 'Vở sáng tạo', icon: 'not-nhac', color: 'var(--note-fa)', href: '/vo' },
  { id: 'dan', label: 'Đàn cầu vồng', icon: 'dan', color: 'var(--note-la)', href: '/dan' },
  {
    id: 'hat',
    label: 'Bài hát của lớp',
    icon: 'bai-hat',
    color: 'var(--note-re)',
    href: '/bai-hat',
  },
  {
    id: 'suu',
    label: 'Bộ sưu tập',
    icon: 'bo-suu-tap',
    color: 'var(--note-si)',
    href: '/bo-suu-tap',
  },
]

const firstName = (full: string) => full.trim().split(/\s+/).slice(-1)[0] ?? full

export function Home({ me }: { me: StudentSession }) {
  const api = useApi()
  const q = useQuery(() => api.hsListAssignments(), [api])
  const todo =
    q.data?.assignments.filter((a) => a.status === 'chua-lam' && !isExpired(a)).length ?? 0
  return (
    <div className="s-center">
      <div className="s-head">
        <Mascot size={110} />
        <div>
          <h1 className="s-title">Trang chính của em</h1>
          <p className="s-sub">Chào {firstName(me.displayName)}!</p>
        </div>
      </div>
      <a className="s-tile s-hero" href="/bai-co-giao">
        <span className="s-tile-ico" style={{ background: 'var(--sh-primary)' }}>
          <Icon name="bai-tap" size={64} tone="on-dark" />
          {todo > 0 && (
            <span className="s-badge" role="img" aria-label={`${todo} bài chưa làm`}>
              {todo}
            </span>
          )}
        </span>
        <strong>Bài cô giao</strong>
      </a>
      <div className="s-tiles">
        {TILES.map((t) => (
          <a key={t.id} className="s-tile s-big" href={t.href} data-tile={t.id}>
            <span className="s-tile-ico" style={{ background: t.color }}>
              <Icon name={t.icon} size={48} tone="on-dark" />
            </span>
            <strong>{t.label}</strong>
          </a>
        ))}
      </div>
    </div>
  )
}

const STATE = {
  'chua-lam': { icon: 'chua-lam', label: 'Chưa làm', tone: 'todo' },
  'da-nop': { icon: 'da-nop', label: 'Đã nộp', tone: 'sent' },
  'da-xem': { icon: 'da-xem', label: 'Cô đã xem', tone: 'seen' },
} as const

const dueLabel = (iso: string | null): string => {
  if (!iso) return ''
  const d = new Date(iso)
  return `Hạn: ${d.getDate()}/${d.getMonth() + 1}`
}

/** Not handed in and past the deadline. */
const isExpired = (a: StudentAssignmentCard): boolean =>
  a.status === 'chua-lam' &&
  assignmentPhase({ published: true, dueAt: a.dueAt }, new Date().toISOString()) === 'het-han'

function AssignCard({ a }: { a: StudentAssignmentCard }) {
  const st = STATE[a.status]
  const todo = a.status === 'chua-lam'
  // Past the deadline and not handed in: nothing to do any more, say so (no "Làm bài").
  const expired = isExpired(a)
  return (
    <li
      className="s-assign"
      data-tone={expired ? 'late' : st.tone}
      data-expired={expired || undefined}
      data-testid="assign-card"
    >
      <span className="s-tile-ico" style={{ background: 'var(--note-fa)' }}>
        <Icon name="bai-tap" size={48} tone="on-dark" />
      </span>
      <div className="s-assign-body">
        <strong>{a.title}</strong>
        <span className="s-state">
          <Icon name={expired ? 'canh-bao' : st.icon} size={32} />
          {expired ? 'Hết hạn' : st.label}
          {a.status === 'da-xem' && a.stars ? <StarRating value={a.stars} size="lg" /> : null}
        </span>
        <small>{dueLabel(a.dueAt) || TEMPLATES[a.template].label}</small>
      </div>
      {!expired && (
        <a className="s-go" href="/vo" aria-label={`${todo ? 'Làm bài' : 'Xem'} ${a.title}`}>
          <Icon name={todo ? 'phat' : 'da-xem'} size={36} tone="on-dark" />
          {todo ? 'Làm bài' : 'Xem'}
        </a>
      )}
    </li>
  )
}

/** Only HTTP 501 means "the server does not have this route yet": show "coming soon". Anything else is a real error. */
const notBuilt = (e: unknown) => httpStatus(e) === 501

export function Assignments({ offline }: { offline: boolean }) {
  const api = useApi()
  const q = useQuery(() => api.hsListAssignments(), [api])
  const list = q.data?.assignments ?? []
  return (
    <div className="s-center">
      <div className="s-head">
        <Mascot say={['bai-tap']} size={100} />
        <h1 className="s-title">Bài cô giao</h1>
      </div>
      {(offline || q.state === 'offline') && (
        <p className="s-banner" role="status">
          <Icon name="canh-bao" size={32} />
          Chưa có mạng. Bài làm của em được giữ lại.
        </p>
      )}
      {q.state === 'loading' ? (
        <ul className="s-assigns" aria-busy="true" aria-label="Đang tải">
          {[0, 1, 2].map((i) => (
            <li key={i} className="s-assign">
              <span className="sh-skel" style={{ width: 96, height: 96, borderRadius: 28 }} />
              <span className="sh-skel" style={{ flex: 1, height: 28 }} />
            </li>
          ))}
        </ul>
      ) : q.state === 'error' && notBuilt(q.error) ? (
        <div className="s-assign s-state-box" data-testid="assign-soon">
          <Icon name="bai-tap" size={64} />
          <strong>Bài cô giao sắp có rồi. Em đi chơi đàn nhé!</strong>
        </div>
      ) : q.state === 'error' ? (
        <div className="s-assign s-state-box" role="alert">
          <Icon name="canh-bao" size={64} />
          <button type="button" className="s-go" onClick={q.reload}>
            <Icon name="lam-lai" size={36} tone="on-dark" />
            Thử lại
          </button>
        </div>
      ) : list.length === 0 ? (
        <div className="s-assign s-state-box" data-testid="assign-empty">
          <Icon name="bai-tap" size={64} />
          <strong>Chưa có bài mới. Em đi chơi đàn nhé!</strong>
        </div>
      ) : (
        <ul className="s-assigns">
          {list.map((a) => (
            <AssignCard key={a.assignmentId} a={a} />
          ))}
        </ul>
      )}
    </div>
  )
}

/** Placeholder for the screens that arrive in later nodes: a picture and one friendly sentence. */
export function Soon({ icon, title }: { icon: IconName; title: string }) {
  return (
    <div className="s-center">
      <div className="s-head">
        <Mascot say={[icon]} size={100} />
        <h1 className="s-title">{title}</h1>
      </div>
      <div className="s-assign s-state-box" data-testid="soon">
        <img src={PROTO_ART.rainbow} alt="" width={120} height={120} />
        <strong>Sắp có rồi, em đợi nhé!</strong>
      </div>
    </div>
  )
}

/** Unknown address: a picture, one sentence, a way home. */
export function NotFound() {
  return (
    <div className="s-center">
      <Mascot say={['canh-bao']} size={140} sad />
      <h1 className="s-title">Không có trang này</h1>
      <a className="s-go" href="/">
        <Icon name="trang-chu" size={36} tone="on-dark" />
        Về trang chính
      </a>
    </div>
  )
}
