import { ICONS, type IconName } from '@vonhac/ui-icons'
import { useEffect, useRef, useState } from 'react'
import { ANIMALS } from '@/shared/assets/proto'
import {
  AppShell,
  Avatar,
  Button,
  type ButtonVariant,
  type ChipTone,
  type Column,
  DataTable,
  Dialog,
  Drawer,
  EmptyState,
  Icon,
  IconButton,
  PageHeader,
  Pill,
  QrPlaceholder,
  Segmented,
  StarRating,
  StateGate,
  StatusChip,
  Switch,
  Tabs,
  Tooltip,
  type ViewState,
} from '@/shared/ui'
import './design-system.css'

const SWATCHES: { group: string; vars: string[] }[] = [
  {
    group: 'Nền và giấy',
    vars: [
      '--bg-linen',
      '--bg-ground',
      '--surface-sheet',
      '--sh-surface-raised',
      '--bg-sand',
      '--bg-stage-dark',
    ],
  },
  { group: 'Chữ', vars: ['--ink-primary', '--ink-secondary', '--ink-muted', '--ink-on-dark'] },
  { group: 'Viền', vars: ['--border-subtle', '--border-card', '--border-strong'] },
  {
    group: 'Thương hiệu và trạng thái',
    vars: ['--sh-primary', '--topic-primary', '--color-star', '--color-success', '--color-danger'],
  },
  {
    group: 'Màu nốt (Đô Rê Mi Pha Son La Si)',
    vars: [
      '--note-do',
      '--note-re',
      '--note-mi',
      '--note-fa',
      '--note-son',
      '--note-la',
      '--note-si',
    ],
  },
  {
    group: 'Vòng ảnh đại diện',
    vars: [0, 1, 2, 3, 4, 5, 6].map((i) => `--avatar-ring-${i}`),
  },
  {
    group: 'Đội thi đua',
    vars: ['--team-trong-hoi', '--team-mua-lan', '--team-thanh-am', '--team-sac-mau'],
  },
]

const DENSITY_TOKENS = [
  '--sh-hit',
  '--sh-fs',
  '--sh-fs-h1',
  '--sh-pad',
  '--sh-gap',
  '--sh-radius',
  '--sh-row',
] as const

function Swatch({ name }: { name: string }) {
  return (
    <li className="ds-swatch">
      <span className="ds-chip" style={{ background: `var(${name})` }} />
      <code>{name}</code>
    </li>
  )
}

function Density({ id, label }: { id: 'student' | 'teacher' | 'tv'; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [vals, setVals] = useState<Record<string, string>>({})
  useEffect(() => {
    const el = box.current
    if (!el) return
    const cs = getComputedStyle(el)
    setVals(Object.fromEntries(DENSITY_TOKENS.map((t) => [t, cs.getPropertyValue(t).trim()])))
  }, [])
  return (
    <div className="ds-density" data-density={id} ref={box} data-testid={`density-${id}`}>
      <h3>{label}</h3>
      <table>
        <tbody>
          {DENSITY_TOKENS.map((t) => (
            <tr key={t}>
              <th scope="row">
                <code>{t}</code>
              </th>
              <td>{vals[t]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="ds-density-sample">
        <button type="button" className="tactile-btn" data-variant="primary">
          Nút chính
        </button>
        <input className="sh-input" defaultValue="Ô nhập" aria-label={`Ô nhập mẫu ${label}`} />
      </div>
    </div>
  )
}

const VARIANTS: ButtonVariant[] = ['primary', 'secondary', 'neutral', 'danger']
const TONES: ChipTone[] = ['neutral', 'info', 'success', 'warning', 'danger', 'draft']
const STATES: ViewState[] = ['ready', 'loading', 'empty', 'error', 'offline']

interface Row {
  id: string
  name: string
  n: number
}
const ROWS: Row[] = [
  { id: 'a', name: 'Nguyễn Minh Anh', n: 3 },
  { id: 'b', name: 'Trần Gia Bảo', n: 1 },
  { id: 'c', name: 'Lê Khánh Chi', n: 2 },
]
const COLS: Column<Row>[] = [
  {
    key: 'name',
    header: 'Học sinh',
    render: (r) => r.name,
    sort: (a, b) => a.name.localeCompare(b.name),
  },
  { key: 'n', header: 'Bài', render: (r) => r.n, align: 'right', sort: (a, b) => a.n - b.n },
]

function Section({
  id,
  title,
  children,
}: {
  id: string
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="ds-section" id={id} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{title}</h2>
      {children}
    </section>
  )
}

/** `/thiet-ke`: every token, the three densities, every icon and the core components with their states. */
export function DesignSystem() {
  const [on, setOn] = useState(true)
  const [seg, setSeg] = useState('2')
  const [tab, setTab] = useState('a')
  const [stars, setStars] = useState(2)
  const [dialog, setDialog] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [view, setView] = useState<ViewState>('ready')
  const [filter, setFilter] = useState('')
  const names = Object.keys(ICONS) as IconName[]
  const shown = names.filter((n) => {
    const m = ICONS[n]
    const q = filter.trim().toLowerCase()
    return (
      !q ||
      n.includes(q) ||
      m.label.toLowerCase().includes(q) ||
      m.keywords.some((k) => k.toLowerCase().includes(q))
    )
  })
  const groups = ['teacher', 'student', 'status', 'tv'] as const
  useEffect(() => {
    document.title = 'Hệ thiết kế · Vở nhạc sáng tạo'
  }, [])
  return (
    <AppShell density="teacher">
      <PageHeader
        title="Hệ thiết kế"
        subtitle="Trang cho người làm sản phẩm: mọi token, biểu tượng và thành phần dùng chung của ba vỏ giao diện."
        actions={
          <nav aria-label="Mục lục" className="ds-toc">
            <a href="#token">Token</a>
            <a href="#mat-do">Mật độ</a>
            <a href="#icon">Biểu tượng</a>
            <a href="#thanh-phan">Thành phần</a>
          </nav>
        }
      />

      <Section id="token" title="Token">
        {SWATCHES.map((g) => (
          <div key={g.group}>
            <h3>{g.group}</h3>
            <ul className="ds-swatches">
              {g.vars.map((v) => (
                <Swatch key={v} name={v} />
              ))}
            </ul>
          </div>
        ))}
        <h3>Chữ</h3>
        <p style={{ fontFamily: 'var(--font-display)', fontSize: 28, fontWeight: 700, margin: 0 }}>
          Quicksand: Đô Rê Mi Pha Son La Si
        </p>
        <p style={{ fontFamily: 'var(--font-body)', margin: '4px 0 0' }}>
          Be Vietnam Pro: Em tập đàn mỗi ngày, nốt nhạc nhảy múa trên khuông.
        </p>
      </Section>

      <Section id="mat-do" title="Ba mật độ">
        <div className="ds-densities">
          <Density id="student" label="Học sinh (máy tính bảng)" />
          <Density id="teacher" label="Giáo viên (laptop)" />
          <Density id="tv" label="Màn hình lớp (TV)" />
        </div>
      </Section>

      <Section id="icon" title={`Biểu tượng (${names.length})`}>
        <label className="sh-field ds-filter">
          Tìm biểu tượng
          <input
            className="t-input"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="tên, nhãn hoặc từ khoá"
          />
        </label>
        {groups.map((g) => {
          const list = shown.filter((n) => ICONS[n].group === g)
          if (list.length === 0) return null
          return (
            <div key={g}>
              <h3>{g}</h3>
              <ul className="ds-icons">
                {list.map((n) => (
                  <li key={n} data-icon={n}>
                    <Icon name={n} size={24} title={ICONS[n].label} />
                    <Icon name={n} size={48} />
                    <code>{n}</code>
                    <span>{ICONS[n].label}</span>
                  </li>
                ))}
              </ul>
            </div>
          )
        })}
      </Section>

      <Section id="thanh-phan" title="Thành phần và trạng thái">
        <h3>Nút</h3>
        <div className="ds-row">
          {VARIANTS.map((v) => (
            <Button key={v} variant={v}>
              {v}
            </Button>
          ))}
          <Button disabled>disabled</Button>
          <Button variant="neutral" size="sm">
            nhỏ
          </Button>
          <IconButton label="Mở đàn" icon={<Icon name="dan" size={22} />} />
          <Pill pressed>Pill bật</Pill>
          <Pill>Pill tắt</Pill>
        </div>

        <h3>Lựa chọn</h3>
        <div className="ds-row">
          <Switch checked={on} onChange={setOn} label={on ? 'Bật' : 'Tắt'} />
          <Segmented
            label="Khối"
            value={seg}
            onChange={setSeg}
            options={[
              { value: '1', label: 'Khối 1' },
              { value: '2', label: 'Khối 2' },
              { value: '3', label: 'Khối 3' },
            ]}
          />
        </div>
        <Tabs
          label="Ví dụ"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'a', label: 'Chờ chấm', count: 4 },
            { id: 'b', label: 'Đã chấm' },
            { id: 'c', label: 'Chưa nộp', count: 2 },
          ]}
        />

        <h3>Nhãn trạng thái (biểu tượng và chữ)</h3>
        <div className="ds-row">
          {TONES.map((t) => (
            <StatusChip key={t} tone={t} icon="xong">
              {t}
            </StatusChip>
          ))}
        </div>

        <h3>Sao</h3>
        <div className="ds-row">
          <StarRating value={stars} onChange={setStars} />
          <StarRating value={3} />
          <StarRating value={2} suggestion />
          <StarRating value={1} size="lg" />
        </div>

        <h3>Ảnh đại diện (6 con vật, 7 màu vòng)</h3>
        <div className="ds-row">
          {ANIMALS.map((a, i) => (
            <Avatar key={a.id} animal={a.id} tint={i} size={48} caption />
          ))}
        </div>

        <h3>Chú thích, mã QR, hộp thoại, ngăn kéo</h3>
        <div className="ds-row">
          <Tooltip text="Chú thích hiện khi rê chuột, focus hoặc nhấn giữ">
            <Button variant="neutral">Rê vào đây</Button>
          </Tooltip>
          <QrPlaceholder seed="vonhac" size={72} />
          <Button variant="neutral" onClick={() => setDialog(true)}>
            Mở hộp thoại
          </Button>
          <Button variant="neutral" onClick={() => setDrawer(true)}>
            Mở ngăn kéo
          </Button>
        </div>

        <h3>Danh sách: tải, trống, lỗi, mất mạng</h3>
        <Segmented
          label="Trạng thái"
          value={view}
          onChange={(v) => setView(v as ViewState)}
          options={STATES.map((s) => ({ value: s, label: s }))}
        />
        <div className="ds-state" data-testid="ds-state">
          <StateGate
            state={view}
            emptyTitle="Chưa có gì ở đây"
            emptyHint="Một câu giải thích và một việc nên làm tiếp."
            emptyAction={<Button>Thêm</Button>}
            onRetry={() => setView('ready')}
          >
            <DataTable columns={COLS} rows={ROWS} rowKey={(r) => r.id} caption="Bảng mẫu" />
          </StateGate>
        </div>
        <EmptyState icon="hoc-sinh" title="Trạng thái rỗng" hint="Một hình, một câu, một nút." />
      </Section>

      <Dialog open={dialog} title="Hộp thoại" onClose={() => setDialog(false)}>
        Nội dung hộp thoại. Esc hoặc bấm ra ngoài để đóng.
      </Dialog>
      <Drawer open={drawer} title="Ngăn kéo" onClose={() => setDrawer(false)}>
        <p>Dành cho nội dung dài hoặc hiếm khi dùng.</p>
      </Drawer>
    </AppShell>
  )
}
