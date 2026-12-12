import { useState } from 'react'
import { TEACHER } from '@/shared/mock/data'
import { Button, Icon, PageHeader, StatusChip, Switch } from '@/shared/ui'
import { useToast } from './parts'

export function Library() {
  const [toast, say] = useToast()
  return (
    <>
      <PageHeader
        title="Học liệu"
        subtitle="Gói chạy không cần mạng để nộp Sở, và thông tin kèm theo."
      />
      <div className="t-stack" style={{ maxWidth: 860 }}>
        <section className="sh-card t-export" aria-labelledby="hl-pkg">
          <span className="pkg">
            <Icon name="tai-xuong" size={34} />
          </span>
          <div style={{ flex: 1 }}>
            <h2 id="hl-pkg" style={{ margin: '0 0 4px' }}>
              Gói học liệu offline
            </h2>
            <p className="t-small t-muted" style={{ margin: 0 }}>
              Một tệp duy nhất gồm vở sáng tạo và đàn cầu vồng, mở được không cần mạng. Không có
              phần quản lý lớp.
            </p>
            <div className="t-row" style={{ marginTop: 8 }}>
              <StatusChip tone="success" icon="xong">
                Bản 0.4 · 1,4 MB
              </StatusChip>
              <StatusChip>Hạn nộp Sở: 15/04/2027</StatusChip>
            </div>
          </div>
          <Button onClick={() => say('Đang tạo gói (mẫu)')}>
            <Icon name="tai-xuong" size={18} tone="on-dark" />
            Xuất gói
          </Button>
        </section>
        <section className="sh-card" aria-labelledby="hl-meta">
          <h2 id="hl-meta">Thông tin học liệu</h2>
          <div className="t-form-grid">
            <label className="sh-field wide">
              Tên học liệu
              <input defaultValue="Vở Nhạc Sáng Tạo (Âm nhạc lớp 1–3)" />
            </label>
            <label className="sh-field wide">
              Yêu cầu cần đạt (YCCĐ)
              <textarea defaultValue="Nhận biết và đọc được các nốt Đô Rê Mi Pha Son La Si; sáng tác được câu nhạc 4 ô nhịp 2/4." />
            </label>
            <label className="sh-field">
              Tác giả
              <input defaultValue="Nhóm Cô Thúy" />
            </label>
            <label className="sh-field">
              Bản quyền
              <select defaultValue="cc">
                <option value="cc">CC BY-NC (dùng giáo dục)</option>
                <option value="all">Giữ toàn quyền</option>
              </select>
            </label>
            <label className="sh-field wide">
              Ghi nhận sử dụng AI
              <textarea
                defaultValue="Hình minh hoạ do AI tạo, giáo viên chọn và duyệt. Bài hát đơn giản hoá bằng AI, giáo viên duyệt từng bài."
                style={{ minHeight: 64 }}
              />
            </label>
          </div>
          <div className="t-row" style={{ marginTop: 14 }}>
            <span className="t-spacer" />
            <Button onClick={() => say('Đã lưu thông tin học liệu')}>Lưu thông tin</Button>
          </div>
        </section>
      </div>
      {toast}
    </>
  )
}

export function Settings() {
  const [sound, setSound] = useState(true)
  const [hc, setHc] = useState(false)
  const [toast, say] = useToast()
  return (
    <>
      <PageHeader title="Cài đặt" subtitle="Hồ sơ và mặc định cho lớp." />
      <div className="t-stack" style={{ maxWidth: 640 }}>
        <section className="sh-card t-stack" aria-labelledby="cd-ho-so">
          <h2 id="cd-ho-so" style={{ margin: 0 }}>
            Hồ sơ
          </h2>
          <label className="sh-field">
            Tên hiển thị
            <input defaultValue={TEACHER.name} />
          </label>
          <label className="sh-field">
            Trường
            <input defaultValue={TEACHER.school} />
          </label>
          <div className="sh-field">
            Tài khoản Google
            <div className="t-row">
              <b style={{ fontWeight: 600 }}>{TEACHER.email}</b>
              <StatusChip icon="khoa">Qua Cloudflare Access</StatusChip>
            </div>
          </div>
        </section>
        <section className="sh-card t-stack" aria-labelledby="cd-mac-dinh">
          <h2 id="cd-mac-dinh" style={{ margin: 0 }}>
            Mặc định cho lớp mới
          </h2>
          <Switch checked={sound} onChange={setSound} label="Bật âm thanh khi học sinh làm bài" />
          <Switch checked={hc} onChange={setHc} label="Chế độ tương phản cao trên TV" />
          <div>
            <Button onClick={() => say('Đã lưu cài đặt')}>Lưu</Button>
          </div>
        </section>
      </div>
      {toast}
    </>
  )
}
