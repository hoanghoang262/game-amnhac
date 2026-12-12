import { useEffect, useRef, useState } from 'react'
import { redo, undo, useEditor } from '@/entities/score'
import { EXAMPLES, exportScore, importFile } from '@/features/library'
import { ART } from '@/shared/assets/art'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { Dialog, Icon, type IconName, NoteGlyph } from '@/shared/ui'
import './top-bar.css'

export type PanelId = 'sound' | 'song' | 'library'

const PANELS: { id: PanelId; icon: IconName; label: string }[] = [
  { id: 'sound', icon: 'am-luong', label: 'Âm thanh' },
  { id: 'song', icon: 'bai-hat', label: 'Bài' },
  { id: 'library', icon: 'kho-bai-hat', label: 'Thư viện' },
]

/** Thin top bar: mascot + title, undo/redo, the three panels, the ☰ menu. */
export function TopBar({
  panel,
  onPanel,
}: {
  panel: PanelId | null
  onPanel: (p: PanelId | null) => void
}) {
  const title = useEditor((s) => s.score.title)
  const canUndo = useEditor((s) => s.canUndo)
  const canRedo = useEditor((s) => s.canRedo)
  const [menu, setMenu] = useState(false)
  const [dialog, setDialog] = useState<'help' | 'about' | null>(null)
  const prefs = usePrefs()
  const fileRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!menu) return
    const close = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false)
    }
    window.addEventListener('pointerdown', close, true)
    window.addEventListener('keydown', esc)
    return () => {
      window.removeEventListener('pointerdown', close, true)
      window.removeEventListener('keydown', esc)
    }
  }, [menu])

  return (
    <header className="topbar">
      <button
        type="button"
        className="tb-title"
        onClick={() => onPanel(panel === 'song' ? null : 'song')}
        aria-label={`Bài: ${title}`}
      >
        <img className="tb-mascot" src={ART.mascot} alt="" width={44} height={44} />
        <span className="tb-title-text">{title || 'Bài hát'}</span>
      </button>

      <div className="tb-right">
        <div className="tb-history">
          <button
            type="button"
            className="tb-btn"
            aria-label="Hoàn tác"
            disabled={!canUndo}
            onClick={undo}
          >
            <Icon name="hoan-tac" size={32} />
          </button>
          <button
            type="button"
            className="tb-btn"
            aria-label="Làm lại"
            disabled={!canRedo}
            onClick={redo}
          >
            <Icon name="lam-lai" size={32} />
          </button>
        </div>
        <nav className="tb-panels" aria-label="Bảng">
          {PANELS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="tb-panel"
              aria-pressed={panel === p.id}
              data-panel={p.id}
              onClick={() => onPanel(panel === p.id ? null : p.id)}
            >
              <Icon name={p.icon} size={30} />
              <span>{p.label}</span>
            </button>
          ))}
        </nav>
        <div className="tb-menu-wrap" ref={menuRef}>
          <button
            type="button"
            className="tb-btn"
            aria-label="Menu"
            aria-expanded={menu}
            onClick={() => setMenu((m) => !m)}
          >
            <Icon name="menu" size={32} />
          </button>
          {menu && (
            <div className="tb-menu" role="menu">
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={prefs.highContrast}
                className="menu-item"
                onClick={() => setPrefs({ highContrast: !prefs.highContrast })}
              >
                <Icon name="phong-toi" size={28} />
                <span>Tương phản cao</span>
                <span className="menu-check" aria-hidden="true">
                  {prefs.highContrast ? '✓' : ''}
                </span>
              </button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={prefs.staffZoom > 1}
                className="menu-item"
                onClick={() => setPrefs({ staffZoom: prefs.staffZoom > 1 ? 1 : 1.4 })}
              >
                <Icon name="toan-man-hinh" size={28} />
                <span>Nốt to</span>
                <span className="menu-check" aria-hidden="true">
                  {prefs.staffZoom > 1 ? '✓' : ''}
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenu(false)
                  exportScore()
                }}
              >
                <Icon name="tai-xuong" size={28} />
                <span>Xuất tệp</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenu(false)
                  fileRef.current?.click()
                }}
              >
                <Icon name="tai-len" size={28} />
                <span>Mở tệp</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenu(false)
                  setDialog('help')
                }}
              >
                <Icon name="goi-y" size={28} />
                <span>Hướng dẫn</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenu(false)
                  setDialog('about')
                }}
              >
                <Icon name="da-xem" size={28} />
                <span>Thông tin</span>
              </button>
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            hidden
            data-testid="import-file"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void importFile(f)
            }}
          />
        </div>
      </div>

      <Dialog open={dialog === 'help'} title="Hướng dẫn" onClose={() => setDialog(null)} wide>
        <Help />
      </Dialog>
      <Dialog open={dialog === 'about'} title="Vở nhạc sáng tạo" onClose={() => setDialog(null)}>
        <p>Công cụ âm nhạc cho tiết học lớp 1, 2, 3: đặt nốt, gõ tiết tấu, hát theo lời.</p>
        <p>
          Chạy hoàn toàn trên máy, không cần mạng. Bài được lưu trong trình duyệt; hãy “Xuất tệp” để
          mang sang máy khác.
        </p>
        <p className="about-credits">
          Hình vẽ và âm thanh do dự án tự làm. Ký hiệu nhạc: phông Bravura (SIL OFL 1.1). Phông chữ
          Be Vietnam Pro và Quicksand (SIL OFL 1.1).
        </p>
        <h3 className="about-head">Bài mẫu</h3>
        <ul className="about-credits about-examples">
          {EXAMPLES.map((ex) => (
            <li key={ex.id}>
              <b>{ex.title}</b>
              <span> · {ex.credit}</span>
            </li>
          ))}
        </ul>
      </Dialog>
    </header>
  )
}

const KEYS: [string, string][] = [
  ['Space', 'Phát / dừng'],
  ['Ctrl Z · Ctrl Y', 'Hoàn tác · làm lại'],
  ['← →', 'Chọn nốt trước / sau'],
  ['↑ ↓', 'Nốt cao hơn / thấp hơn'],
  ['1 … 7', 'Đô Rê Mi Pha Son La Si'],
  ['Shift 1 … 5', 'Chọn trường độ'],
  ['0', 'Dấu lặng'],
  ['.', 'Chấm dôi'],
  ['Delete', 'Xoá nốt'],
  ['Page Up · Page Down', 'Trang trước · trang sau'],
  ['Esc', 'Bỏ chọn · đóng bảng'],
]

function Help() {
  return (
    <div className="help">
      <div className="help-steps">
        <div className="help-step">
          <NoteGlyph d={4} size={34} />
          <span>Chọn nốt, chạm lên khuông</span>
        </div>
        <div className="help-step">
          <Icon name="trong" size={40} />
          <span>Chạm vào hàng gõ</span>
        </div>
        <div className="help-step">
          <Icon name="phat" size={40} />
          <span>Phát cho cả lớp nghe</span>
        </div>
      </div>
      <table className="help-keys">
        <tbody>
          {KEYS.map(([k, v]) => (
            <tr key={k}>
              <th>
                <kbd>{k}</kbd>
              </th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
