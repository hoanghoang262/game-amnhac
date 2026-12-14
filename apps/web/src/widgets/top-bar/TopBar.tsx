import { setTitle } from '@vonhac/core'
import { useEffect, useRef, useState } from 'react'
import {
  assembleAll,
  commit,
  getEditor,
  newBlankScore,
  redo,
  saveNow,
  undo,
  useEditor,
} from '@/entities/score'
import { EXAMPLES, exportScore, importFile } from '@/features/library'
import logo256 from '@/shared/assets/brand/logo-256.webp'
import { audio } from '@/shared/audio'
import { showToast } from '@/shared/lib/toast'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { Dialog, Icon, type IconName, NoteGlyph } from '@/shared/ui'
import './top-bar.css'

/** Clean custom SVG Save glyph (zero OS emoji). */
function SaveSvg() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={19}
      height={19}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 4h11l3 3v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z" />
      <path d="M8 4v5h7V4" />
      <path d="M8 20v-6h8v6" />
    </svg>
  )
}

/** Clean custom SVG Home glyph (zero OS emoji). */
function HomeSvg() {
  return (
    <svg
      viewBox="0 0 24 24"
      width={20}
      height={20}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 10.5 L12 3 L21 10.5" />
      <path d="M5.5 9.5 V19.5 A1 1 0 0 0 6.5 20.5 H17.5 A1 1 0 0 0 18.5 19.5 V9.5" />
      <path d="M9.5 20.5 V14.5 H14.5 V20.5" />
    </svg>
  )
}

export type StudioMode = 'home' | 'compose' | 'piano' | 'library'

export interface TopBarProps {
  mode: StudioMode
  onMode: (mode: StudioMode) => void
  onStage: () => void
  onExportPng: () => void
  onToggleMobileToolbox?: () => void
  mobileToolboxOpen?: boolean
}

const MODES: { id: StudioMode; icon?: IconName; label: string }[] = [
  { id: 'home', label: 'Trang chủ' },
  { id: 'compose', icon: 'not-nhac', label: 'Sáng tác' },
  { id: 'piano', icon: 'dan', label: 'Nhạc cụ' },
  { id: 'library', icon: 'kho-bai-hat', label: 'Thư viện' },
]

/** Bright 66px warm ivory top navigation ribbon with enlarged Team cô Thúy mascot. */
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
  const [justSaved, setJustSaved] = useState(false)
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    }
  }, [])

  const handleSaveNow = () => {
    saveNow()
    setJustSaved(true)
    const curTitle = (getEditor().score.title || '').trim()
    if (!curTitle || curTitle === 'Bài hát mới') {
      setEditingTitle(true)
    }
    showToast('Đã lưu bài nhạc!', 1800)
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
    saveTimerRef.current = setTimeout(() => setJustSaved(false), 1800)
  }

  useEffect(() => {
    if (mode !== 'compose' && editingTitle) setEditingTitle(false)
  }, [mode, editingTitle])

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
    void audio.unlock()
    const t = audio.now() + 0.01
    if (mode !== 'home') {
      audio.noteWith('xylophone', 72, t, 0.14)
      audio.noteWith('xylophone', 76, t + 0.08, 0.14)
      audio.noteWith('xylophone', 79, t + 0.16, 0.2)
      onMode('home')
      return
    }
    audio.noteWith('sao', 72, t, 0.14)
    audio.noteWith('sao', 76, t + 0.12, 0.14)
    audio.noteWith('sao', 79, t + 0.24, 0.22)
    audio.noteWith('xylophone', 84, t + 0.34, 0.24)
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
            <Icon name="ghep" size={22} />
          </button>
        )}
        <button
          type="button"
          className="tb-mascot-btn"
          onClick={handleMascotClick}
          aria-label="Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy"
          title="Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy"
        >
          <img className="tb-mascot" src={logo256} alt="" width={50} height={50} />
        </button>

        <div className="tb-brand-stack">
          {mode === 'home' ? (
            <span className="tb-brand-name">Vở Nhạc Sáng Tạo</span>
          ) : mode === 'piano' ? (
            <span className="tb-context-badge tb-context-piano" data-context-badge="piano">
              Phòng Nhạc Cụ · Thực hành &amp; Ghi nháp
            </span>
          ) : mode === 'library' ? (
            <span className="tb-context-badge tb-context-library" data-context-badge="library">
              Thư Viện Bài Hát &amp; Bài Mẫu
            </span>
          ) : editingTitle ? (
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
          <span
            className="tb-identity"
            title="Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy"
          >
            <span className="tb-identity-school">Trường Tiểu học Lê Chân · </span>
            <span className="tb-identity-teacher">Giáo viên: Nguyễn Thị Thúy</span>
          </span>
        </div>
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
            aria-label={m.label}
            onClick={() => onMode(m.id)}
          >
            {m.icon ? <Icon name={m.icon} size={20} /> : <HomeSvg />}
            <span className="tb-mode-label">{m.label}</span>
          </button>
        ))}
      </div>

      <div className="tb-right">
        {mode === 'compose' && (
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
        )}

        {mode === 'compose' && (
          <button
            type="button"
            className="tb-action-btn tb-save-btn"
            data-saved={justSaved ? 'true' : undefined}
            aria-label={justSaved ? 'Đã lưu bài nhạc' : 'Lưu bài nhạc'}
            title="Lưu bài nhạc vào máy"
            onClick={handleSaveNow}
          >
            {justSaved ? <Icon name="xong" size={19} /> : <SaveSvg />}
            <span className="tb-save-label">{justSaved ? 'Đã lưu' : 'Lưu'}</span>
          </button>
        )}

        {mode === 'compose' && (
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
        )}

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
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setMenu(false)
                  newBlankScore()
                  assembleAll()
                  onMode('compose')
                  showToast('Đã tạo vở nhạc mới!', 1600)
                }}
              >
                <Icon name="them" size={22} />
                <span>Tạo vở nhạc mới</span>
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
                <span>Lưu ảnh bài nhạc</span>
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
                role="menuitemcheckbox"
                aria-checked={prefs.highContrast}
                className="menu-item"
                onClick={() => setPrefs({ highContrast: !prefs.highContrast })}
              >
                <Icon name="phong-toi" size={22} />
                <span>Tương phản cao</span>
                <span className="menu-check" aria-hidden="true">
                  {prefs.highContrast ? <Icon name="xong" size={18} /> : null}
                </span>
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
              <div className="menu-divider" role="separator" />
              <button
                type="button"
                role="menuitem"
                className="menu-item menu-item-quiet"
                onClick={() => {
                  setMenu(false)
                  exportScore()
                }}
              >
                <Icon name="tai-xuong" size={20} />
                <span>Lưu bản sao</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item menu-item-quiet"
                onClick={() => {
                  setMenu(false)
                  fileRef.current?.click()
                }}
              >
                <Icon name="tai-len" size={20} />
                <span>Mở bản sao</span>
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
      <Dialog open={dialog === 'about'} title="Thông tin" onClose={() => setDialog(null)}>
        <div className="about-hero">
          <img
            src={logo256}
            alt="Logo Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy"
            width={68}
            height={68}
            className="about-logo"
          />
          <div className="about-brand">
            <div className="about-app-name">Vở Nhạc Sáng Tạo</div>
            <div className="about-school">Trường Tiểu học Lê Chân</div>
            <div className="about-teacher">Giáo viên: Nguyễn Thị Thúy · Lớp học Âm nhạc</div>
          </div>
        </div>
        <p>
          Phòng sáng tác âm nhạc cho học sinh tiểu học: viết giai điệu, ghép ban nhạc nhiều nhạc cụ,
          gõ tiết tấu, vẽ màu nước và trình chiếu cả lớp cùng hát.
        </p>
        <p>
          Chạy hoàn toàn trên máy, không cần mạng. Bài được lưu tự động trong trình duyệt; hãy “Lưu
          về máy” để mang sang máy khác hoặc “Lưu ảnh bài nhạc” để chia sẻ.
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
          <span>Ghép nhạc cụ, mẫu nhịp &amp; câu nhạc</span>
        </div>
        <div className="help-step">
          <Icon name="phat" size={34} />
          <span>Phát cả ban nhạc cùng chơi</span>
        </div>
      </div>
      <dl className="help-keys">
        {KEYS.map(([k, v]) => (
          <div className="help-key-row" key={k}>
            <dt>
              <kbd>{k}</kbd>
            </dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
