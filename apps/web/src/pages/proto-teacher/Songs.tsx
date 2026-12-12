import { go, hrefTo } from '@/shared/lib/hash-router'
import { useProtoState } from '@/shared/lib/proto-state'
import type { MockSong } from '@/shared/mock/data'
import { SONGS } from '@/shared/mock/data'
import { SAMPLE_PIECES } from '@/shared/mock/pieces'
import {
  Button,
  type Column,
  DataTable,
  Icon,
  PageHeader,
  StateGate,
  StatusChip,
} from '@/shared/ui'
import { StaffView } from '@/widgets/sketchbook-page'
import { useToast } from './parts'

function List() {
  const state = useProtoState()
  const [toast, say] = useToast()
  const columns: Column<MockSong>[] = [
    {
      key: 't',
      header: 'Bài hát',
      sort: (a, b) => a.title.localeCompare(b.title, 'vi'),
      render: (s) => <b>{s.title}</b>,
    },
    {
      key: 's',
      header: 'Nguồn',
      width: '230px',
      render: (s) => <span className="t-muted">{s.source}</span>,
    },
    { key: 'l', header: 'Cấp độ', width: '90px', render: (s) => s.level },
    {
      key: 'a',
      header: 'Ngày nhập',
      width: '100px',
      render: (s) => <span className="t-muted">{s.added}</span>,
    },
    {
      key: 'st',
      header: 'Trạng thái',
      width: '130px',
      render: (s) =>
        s.status === 'da-duyet' ? (
          <StatusChip tone="success" icon="xong">
            Đã duyệt
          </StatusChip>
        ) : (
          <StatusChip tone="draft" icon="dua-than">
            Nháp AI
          </StatusChip>
        ),
    },
  ]
  return (
    <>
      <PageHeader
        title="Kho bài hát"
        subtitle="Nhập MusicXML, MIDI hoặc ABC. AI đơn giản hoá, cô duyệt rồi mới dùng."
        actions={
          <Button onClick={() => say('Chọn tệp MusicXML, MIDI hoặc ABC (mẫu)')}>
            <Icon name="tai-len" size={18} tone="on-dark" />
            Nhập bài hát
          </Button>
        }
      />
      <StateGate
        state={state}
        skeleton={
          <DataTable columns={columns} rows={[]} rowKey={() => ''} caption="Đang tải" loading />
        }
        emptyTitle="Kho bài hát còn trống"
        emptyHint="Nhập tệp MusicXML, MIDI hoặc ABC để bắt đầu."
        onRetry={() => location.reload()}
      >
        <DataTable
          columns={columns}
          rows={SONGS}
          rowKey={(s) => s.id}
          caption="Kho bài hát"
          onRowClick={(s) => go('gv', 'bai-hat', s.id)}
        />
      </StateGate>
      {toast}
    </>
  )
}

function Review({ id }: { id: string }) {
  const s = SONGS.find((x) => x.id === id) ?? SONGS[2]
  const [toast, say] = useToast()
  if (!s) return null
  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Kho bài hát', href: hrefTo('gv', 'bai-hat') }, { label: s.title }]}
        title={s.title}
        subtitle={`${s.source} · ${s.level}`}
        actions={
          <>
            <Button variant="neutral">Sửa tay</Button>
            <Button
              onClick={() => {
                say('Đã duyệt, dùng được trong tiết và bài tập')
                setTimeout(() => go('gv', 'bai-hat'), 900)
              }}
            >
              <Icon name="xong" size={18} tone="on-dark" />
              Duyệt bản đơn giản
            </Button>
          </>
        }
      />
      <div className="t-banner">
        <Icon name="dua-than" size={20} />
        Bản này do AI đơn giản hoá, chưa ai duyệt. Học sinh chưa thấy bài này.
      </div>
      <div className="t-song">
        <section className="paper" aria-label="Bản gốc">
          <h3>Bản gốc (từ tệp nhập)</h3>
          <StatusChip>12 ô nhịp (xem 4 ô đầu) · có móc kép</StatusChip>
          <div className="ro-staff" style={{ marginTop: 8 }}>
            {SAMPLE_PIECES[1] && (
              <StaffView
                piece={SAMPLE_PIECES[1]}
                level={3}
                colorNotes={false}
                interactive={false}
              />
            )}
          </div>
        </section>
        <section className="paper" aria-label="Bản đơn giản hoá">
          <h3>Bản đơn giản cho {s.level}</h3>
          <StatusChip tone="draft">4 ô nhịp · chỉ nốt tự nhiên</StatusChip>
          <div className="ro-staff" style={{ marginTop: 8 }}>
            {SAMPLE_PIECES[0] && (
              <StaffView piece={SAMPLE_PIECES[0]} level={2} colorNotes interactive={false} />
            )}
          </div>
          <ul className="t-list t-diff">
            <li>
              <Icon name="goi-y" size={16} />
              Bỏ nốt móc kép, thay bằng nốt đen.
            </li>
            <li>
              <Icon name="goi-y" size={16} />
              Rút còn 4 ô nhịp (câu chính).
            </li>
            <li>
              <Icon name="xong" size={16} />
              Giữ nguyên giai điệu và nhịp 2/4.
            </li>
          </ul>
        </section>
      </div>
      {toast}
    </>
  )
}

export function Songs({ id }: { id?: string }) {
  return id ? <Review key={id} id={id} /> : <List />
}
