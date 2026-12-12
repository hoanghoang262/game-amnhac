import { ApiCallError, type TeacherMe } from '@vonhac/contracts'
import { useEffect, useState } from 'react'
import {
  errorCode,
  type Query,
  SESSION_EXPIRED_EVENT,
  teacherMessage,
  useApi,
  useQuery,
} from '@/shared/api'
import { ANIMALS, PROTO_ART } from '@/shared/assets/proto'
import { matchPath, usePath } from '@/shared/lib/router'
import { AppShell, EmptyState, Icon, type NavItem, Sidebar } from '@/shared/ui'
import { Classes } from './Classes'
import { Overview } from './Overview'
import { Soon } from './Soon'
import './teacher.css'

const NAV: NavItem[] = [
  { id: 'tong-quan', label: 'Tổng quan', icon: 'tong-quan', href: '/gv', accent: 'var(--note-do)' },
  { id: 'lop', label: 'Lớp học', icon: 'lop-hoc', href: '/gv/lop', accent: 'var(--note-re)' },
  {
    id: 'tiet-hoc',
    label: 'Tiết học',
    icon: 'tiet-hoc',
    href: '/gv/tiet-hoc',
    accent: 'var(--note-mi)',
  },
  {
    id: 'bai-tap',
    label: 'Bài tập',
    icon: 'bai-tap',
    href: '/gv/bai-tap',
    accent: 'var(--note-fa)',
  },
  {
    id: 'bai-hat',
    label: 'Kho bài hát',
    icon: 'kho-bai-hat',
    href: '/gv/bai-hat',
    accent: 'var(--note-son)',
  },
  {
    id: 'hoc-lieu',
    label: 'Học liệu',
    icon: 'hoc-lieu',
    href: '/gv/hoc-lieu',
    accent: 'var(--note-la)',
  },
  {
    id: 'cai-dat',
    label: 'Cài đặt',
    icon: 'cai-dat',
    href: '/gv/cai-dat',
    accent: 'var(--note-si)',
  },
]

function Brand() {
  return (
    <a className="t-brand" href="/gv">
      <img src={PROTO_ART.mascot} alt="" width={38} height={38} />
      <span>
        <strong>Vở Nhạc</strong>
        <small>Sáng Tạo · Giáo viên</small>
      </span>
    </a>
  )
}

function Account({ me }: { me: TeacherMe | null }) {
  const bird = ANIMALS.find((a) => a.id === 'chim')
  return (
    <div className="t-account">
      <div className="t-account-row">
        <img src={bird?.src} alt="" width={36} height={36} />
        <div>
          <strong>{me?.displayName ?? '…'}</strong>
          <small title="Đăng nhập bằng Google qua Cloudflare Access">{me?.email ?? ''}</small>
        </div>
      </div>
      <div className="t-access">
        <Icon name="khoa" size={14} />
        <span>Google · Cloudflare Access</span>
      </div>
      <a className="t-logout" href="/" data-native>
        <Icon name="dang-xuat" size={18} />
        Về trang học sinh
      </a>
    </div>
  )
}

const SOON = {
  'tiet-hoc': {
    title: 'Tiết học',
    icon: 'tiet-hoc',
    hint: 'Soạn kịch bản tiết học và chiếu lên TV. Sẽ có ở bước sau.',
  },
  'bai-tap': {
    title: 'Bài tập',
    icon: 'bai-tap',
    hint: 'Giao bài, nhận bài nộp và chấm sao. Sẽ có ở bước sau.',
  },
  'bai-hat': {
    title: 'Kho bài hát',
    icon: 'kho-bai-hat',
    hint: 'Nhập bài hát và duyệt bản đơn giản hoá. Sẽ có ở bước sau.',
  },
  'hoc-lieu': {
    title: 'Học liệu',
    icon: 'hoc-lieu',
    hint: 'Xuất gói học liệu offline và thông tin học liệu. Sẽ có ở bước sau.',
  },
  'cai-dat': {
    title: 'Cài đặt',
    icon: 'cai-dat',
    hint: 'Hồ sơ giáo viên và mặc định cho lớp. Sẽ có ở bước sau.',
  },
} as const

/** Whole-shell failure: the Access session expired (any call) or the server is unreachable. */
function Gate({ me, expired }: { me: Query<TeacherMe>; expired: boolean }) {
  const failed = me.state === 'error'
  if (!expired && !failed) return null
  const auth = expired || ['unauthenticated', 'forbidden'].includes(errorCode(me.error))
  return (
    <div className="t-warn" role="alert" data-testid="gate">
      {auth ? teacherMessage(new ApiCallError('unauthenticated', '')) : teacherMessage(me.error)}{' '}
      <button
        type="button"
        className="t-linkbtn"
        onClick={() => (auth ? location.reload() : me.reload())}
      >
        {auth ? 'Tải lại trang' : 'Thử lại'}
      </button>
    </div>
  )
}

function Missing() {
  return (
    <EmptyState
      icon="canh-bao"
      title="Không có trang này"
      hint="Đường dẫn có thể đã cũ hoặc gõ nhầm."
      action={
        <a className="tactile-btn" data-variant="primary" href="/gv">
          Về Tổng quan
        </a>
      }
    />
  )
}

/** Teacher shell: calm sidebar + content. Routes under /gv. */
export function TeacherShell() {
  const api = useApi()
  const me = useQuery(() => api.gvMe(), [api])
  const path = usePath()
  const [expired, setExpired] = useState(false)
  useEffect(() => {
    const on = () => setExpired(true)
    window.addEventListener(SESSION_EXPIRED_EVENT, on)
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, on)
  }, [])
  const m = matchPath('/gv/:area/:id', path) ?? matchPath('/gv/:area', path)
  const root = matchPath('/gv', path) !== null
  const area = m?.area ?? ''
  const active = root ? 'tong-quan' : area
  useEffect(() => {
    document.title = 'Vở nhạc sáng tạo · Giáo viên'
  }, [])
  let screen: React.ReactNode
  if (root) screen = <Overview me={me.data} />
  else if (!m) screen = <Missing />
  else if (area === 'lop') screen = <Classes id={m?.id} />
  else if (area in SOON) {
    const s = SOON[area as keyof typeof SOON]
    screen = <Soon title={s.title} icon={s.icon} hint={s.hint} />
  } else screen = <Missing />
  return (
    <AppShell
      density="teacher"
      nav={
        <Sidebar
          brand={<Brand />}
          items={NAV}
          activeId={active}
          footer={<Account me={me.data} />}
        />
      }
    >
      <Gate me={me} expired={expired} />
      {screen}
    </AppShell>
  )
}
