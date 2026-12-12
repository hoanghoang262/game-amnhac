import { ANIMALS, PROTO_ART } from '@/shared/assets/proto'
import { go, hrefTo } from '@/shared/lib/hash-router'
import { TEACHER, TO_GRADE_TOTAL } from '@/shared/mock/data'
import { AppShell, Icon, type NavItem, Sidebar } from '@/shared/ui'
import { Assignments } from './Assignments'
import { Classes } from './Classes'
import { Lessons } from './Lessons'
import { Library, Settings } from './LibrarySettings'
import { Overview } from './Overview'
import { Songs } from './Songs'
import './teacher.css'

const NAV: NavItem[] = [
  {
    id: 'tong-quan',
    label: 'Tổng quan',
    icon: 'tong-quan',
    href: hrefTo('gv'),
    accent: 'var(--note-do)',
    badge: TO_GRADE_TOTAL,
  },
  {
    id: 'lop',
    label: 'Lớp học',
    icon: 'lop-hoc',
    href: hrefTo('gv', 'lop'),
    accent: 'var(--note-re)',
  },
  {
    id: 'tiet-hoc',
    label: 'Tiết học',
    icon: 'tiet-hoc',
    href: hrefTo('gv', 'tiet-hoc'),
    accent: 'var(--note-mi)',
  },
  {
    id: 'bai-tap',
    label: 'Bài tập',
    icon: 'bai-tap',
    href: hrefTo('gv', 'bai-tap'),
    accent: 'var(--note-fa)',
  },
  {
    id: 'bai-hat',
    label: 'Kho bài hát',
    icon: 'kho-bai-hat',
    href: hrefTo('gv', 'bai-hat'),
    accent: 'var(--note-son)',
  },
  {
    id: 'hoc-lieu',
    label: 'Học liệu',
    icon: 'hoc-lieu',
    href: hrefTo('gv', 'hoc-lieu'),
    accent: 'var(--note-la)',
  },
  {
    id: 'cai-dat',
    label: 'Cài đặt',
    icon: 'cai-dat',
    href: hrefTo('gv', 'cai-dat'),
    accent: 'var(--note-si)',
  },
]

function Brand() {
  return (
    <a className="t-brand" href={hrefTo('gv')}>
      <img src={PROTO_ART.mascot} alt="" width={38} height={38} />
      <span>
        <strong>Vở Nhạc</strong>
        <small>Sáng Tạo · Giáo viên</small>
      </span>
    </a>
  )
}

function Account() {
  const bird = ANIMALS.find((a) => a.id === 'chim')
  return (
    <div className="t-account">
      <div className="t-account-row">
        <img src={bird?.src} alt="" width={36} height={36} />
        <div>
          <strong>{TEACHER.name}</strong>
          <small title="Đăng nhập bằng Google qua Cloudflare Access">{TEACHER.email}</small>
        </div>
      </div>
      <div className="t-access">
        <Icon name="khoa" size={14} />
        <span>Google · Cloudflare Access</span>
      </div>
      <button type="button" className="t-logout" onClick={() => go('hs')}>
        <Icon name="dang-xuat" size={18} />
        Đăng xuất
      </button>
    </div>
  )
}

/** Teacher shell: sidebar + content. Routes under #/gv. */
export function ProtoTeacher({ route }: { route: string[] }) {
  const [area = '', a, b] = route
  const active = area === '' ? 'tong-quan' : area
  let screen: React.ReactNode
  switch (area) {
    case 'lop':
      screen = <Classes id={a} />
      break
    case 'bai-tap':
      screen = <Assignments sub={a} />
      break
    case 'tiet-hoc':
      screen = <Lessons id={a} mode={b} />
      break
    case 'bai-hat':
      screen = <Songs id={a} />
      break
    case 'hoc-lieu':
      screen = <Library />
      break
    case 'cai-dat':
      screen = <Settings />
      break
    default:
      screen = <Overview />
  }
  return (
    <AppShell
      density="teacher"
      nav={<Sidebar brand={<Brand />} items={NAV} activeId={active} footer={<Account />} />}
    >
      {screen}
    </AppShell>
  )
}
