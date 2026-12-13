import { setTitle } from '@vonhac/core'
import { useEffect, useRef, useState } from 'react'
import { commit, getEditor, redo, undo, useEditor } from '@/entities/score'
import { EXAMPLES, exportScore, importFile } from '@/features/library'
import { ART } from '@/shared/assets/art'
import logo128 from '@/shared/assets/brand/logo-128.webp'
import { audio } from '@/shared/audio'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { Dialog, Icon, type IconName, NoteGlyph } from '@/shared/ui'
import './top-bar.css'

export type StudioMode = 'compose' | 'piano' | 'library'

export interface TopBarProps {
  mode: StudioMode
  onMode: (mode: StudioMode) => void
  onStage: () => void
  onExportPng: () => void
  onToggleMobileToolbox?: () => void
  mobileToolboxOpen?: boolean
}

const MODES: { id: StudioMode; icon: IconName; label: string }[] = [
  { id: 'compose', icon: 'not-nhac', label: 'Sáng tác' },
  { id: 'piano', icon: 'dan', label: 'Đàn lớn' },
  { id: 'library', icon: 'kho-bai-hat', label: 'Thư viện' },
]

/** Slim 56px warm cream top navigation ribbon for V5 Storybook Watercolour Studio. */
export function TopBar({
  mode,
  onMode,
  onStage,
  onExportPng,
  onToggleMobileToolbox,
  mobileToolboxOpen,
}: TopBarProps) {
  const title = useEditor((s) => s.score.title)
  const canUndo = useEditor((s) => s.canUndo)
  const canRedo = useEditor((s) => s.canRedo)
  const prefs = usePrefs()

  const [editingTitle, setEditingTitle] = useState(false)
  const [titleDraft, setTitleDraft] = useState(title)
  const [menu, setMenu] = useState(false)
  const [dialog, setDialog] = useState<'help' | 'about' | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!editingTitle) setTitleDraft(title)
  }, [title, editingTitle])

  useEffect(() => {
    if (editingTitle) {
      titleInputRef.current?.focus()
      titleInputRef.current?.select()
    }
  }, [editingTitle])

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

  const commitTitle = () => {
    setEditingTitle(false)
    const trimmed = titleDraft.trim() || 'Bài hát mới'
    if (trimmed !== title) {
      commit(setTitle(getEditor().score, trimmed))
    } else {
      setTitleDraft(title)
    }
  }

  const handleMascotClick = () => {
    if (mode !== 'compose') {
      onMode('compose')
      return
    }
    void audio.unlock()
    const t = audio.now() + 0.01
    audio.noteWith('sao', 72, t, 0.14)
    audio.noteWith('sao', 76, t + 0.12, 0.14)
    audio.noteWith('sao', 79, t + 0.24, 0.22)
  }

  return (
    <header className="topbar">
      <div className="tb-left">
        {mode === 'compose' && onToggleMobileToolbox && (
          <button
            type="button"
            className="tb-btn tb-drawer-btn"
            aria-label="Mở hộp công cụ"
            aria-expanded={mobileToolboxOpen}
            onClick={onToggleMobileToolbox}
          >
            <Icon name="not-nhac" size={22} />
          </button>
        )}
        <button
          type="button"
          className="tb-mascot-btn"
          onClick={handleMascotClick}
          aria-label="Vở nhạc sáng tạo"
          title="Về trang sáng tác"
        >
          <img className="tb-mascot" src={ART.badge} alt="" width={40} height={40} />
        </button>

        {editingTitle ? (
          <input
            ref={titleInputRef}
            type="text"
            className="tb-title-input"
            aria-label="Tên bài"
            maxLength={80}
            value={titleDraft}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitle}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                commitTitle()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                setTitleDraft(title)
                setEditingTitle(false)
              }
            }}
          />
        ) : (
          <button
            type="button"
            className="tb-title"
            onClick={() => setEditingTitle(true)}
            aria-label={`Đổi tên bài: ${title || 'Bài hát mới'}`}
            title="Bấm để đổi tên bài"
          >
            <span className="tb-title-text">{title || 'Bài hát mới'}</span>
            <span className="tb-title-edit" aria-hidden="true">
              <Icon name="sua" size={16} />
            </span>
          </button>
        )}
      </div>

      <div className="tb-modes" role="tablist" aria-label="Chế độ phòng nhạc">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            data-mode-tab={m.id}
            className="tb-mode-btn"
            onClick={() => onMode(m.id)}
          >
            <Icon name={m.icon} size={20} />
            <span>{m.label}</span>
          </button>
        ))}
      </div>

      <div className="tb-right">
        <div className="tb-history">
          <button
            type="button"
            className="tb-btn"
            aria-label="Hoàn tác"
            title="Hoàn tác (Ctrl+Z)"
            disabled={!canUndo}
            onClick={undo}
          >
            <Icon name="hoan-tac" size={24} />
          </button>
          <button
            type="button"
            className="tb-btn"
            aria-label="Làm lại"
            title="Làm lại (Ctrl+Y)"
            disabled={!canRedo}
            onClick={redo}
          >
            <Icon name="lam-lai" size={24} />
          </button>
        </div>

        <button
          type="button"
          className="tb-action-btn"
          aria-label="Trình chiếu"
          title="Chế độ trình chiếu TV (F)"
          onClick={onStage}
        >
          <Icon name="chieu-tv" size={20} />
          <span className="tb-action-label">Trình chiếu</span>
        </button>

        <div className="tb-menu-wrap" ref={menuRef}>
          <button
            type="button"
            className="tb-btn"
            aria-label="Menu"
            aria-expanded={menu}
            onClick={() => setMenu((m) => !m)}
          >
            <Icon name="menu" size={24} />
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
                <Icon name="phong-toi" size={22} />
                <span>Tương phản cao</span>
                <span className="menu-check" aria-hidden="true">
                  {prefs.highContrast ? '✓' : ''}
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenu(false)
                  onExportPng()
                }}
              >
                <Icon name="tai-xuong" size={22} />
                <span>Xuất ảnh (.png)</span>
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
                <Icon name="tai-xuong" size={22} />
                <span>Xuất tệp .vonhac.json</span>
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
                <Icon name="tai-len" size={22} />
                <span>Mở tệp .vonhac.json</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenu(false)
                  window.print()
                }}
              >
                <Icon name="in" size={22} />
                <span>In giấy A4</span>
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
                <Icon name="goi-y" size={22} />
                <span>Hướng dẫn nhanh</span>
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
                <Icon name="da-xem" size={22} />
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

      <Dialog open={dialog === 'help'} title="Hướng dẫn nhanh" onClose={() => setDialog(null)} wide>
        <Help />
      </Dialog>
      <Dialog open={dialog === 'about'} title="Vở nhạc sáng tạo" onClose={() => setDialog(null)}>
        <div className="about-hero">
          <img src={logo128} alt="" width={64} height={64} className="about-logo" />
          <div>
            <p>
              Phòng sáng tác âm nhạc cho học sinh tiểu học: viết giai điệu, ghép ban nhạc nhiều nhạc
              cụ, gõ tiết tấu, vẽ màu nước và trình chiếu cả lớp cùng hát.
            </p>
          </div>
        </div>
        <p>
          Chạy hoàn toàn trên máy, không cần mạng. Bài được lưu tự động trong trình duyệt; hãy “Xuất
          tệp” để mang sang máy khác hoặc “Xuất ảnh” để chia sẻ.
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
  ['P', 'Mở / thu đàn cầu vồng'],
  ['F', 'Chế độ trình chiếu TV'],
  ['Esc', 'Bỏ chọn · đóng bảng'],
]

function Help() {
  return (
    <div className="help">
      <div className="help-steps">
        <div className="help-step">
          <NoteGlyph d={4} size={32} />
          <span>Chạm lên khuông để đặt nốt</span>
        </div>
        <div className="help-step">
          <Icon name="ghep" size={34} />
          <span>Ghép nhạc cụ, mẫu nhịp &amp; mảnh nhạc</span>
        </div>
        <div className="help-step">
          <Icon name="phat" size={34} />
          <span>Phát cả ban nhạc cùng chơi</span>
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
