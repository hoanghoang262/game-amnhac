import { useEffect, useState } from 'react'
import { ProtoStudent } from '@/pages/proto-student'
import { ProtoTeacher } from '@/pages/proto-teacher'
import { ProtoTv } from '@/pages/proto-tv'
import { go, hrefTo, useHashRoute } from '@/shared/lib/hash-router'
import { setProtoState, useProtoState } from '@/shared/lib/proto-state'
import type { ViewState } from '@/shared/ui'

const ROLES = [
  { id: 'gv', label: 'Cô giáo' },
  { id: 'hs', label: 'Học sinh' },
  { id: 'tv', label: 'TV' },
] as const

/** Clickable prototype of the three shells. Routes: #/gv/..., #/hs/..., #/tv. */
export function ProtoApp() {
  const route = useHashRoute()
  const role = route[0]
  const rest = route.slice(1)
  const view = useProtoState()
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (role !== 'gv' && role !== 'hs' && role !== 'tv') go('gv')
  }, [role])

  return (
    <>
      {role === 'hs' ? (
        <ProtoStudent route={rest} />
      ) : role === 'tv' ? (
        <ProtoTv />
      ) : (
        <ProtoTeacher route={rest} />
      )}
      <div
        className="proto-switcher"
        data-role={role}
        data-dim={role === 'tv' ? 'true' : undefined}
        role="navigation"
        aria-label="Chuyển vai trò (bản mẫu)"
      >
        <button
          type="button"
          className="proto-toggle"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          Bản mẫu
        </button>
        {open && role !== 'tv' && (
          <select
            aria-label="Giả lập trạng thái màn hình"
            value={view}
            onChange={(e) => setProtoState(e.target.value as ViewState)}
          >
            <option value="ready">Bình thường</option>
            <option value="loading">Đang tải</option>
            <option value="empty">Trống</option>
            <option value="error">Lỗi</option>
            <option value="offline">Mất mạng</option>
          </select>
        )}
        {open &&
          ROLES.map((r) => (
            <a key={r.id} href={hrefTo(r.id)} aria-current={role === r.id}>
              {r.label}
            </a>
          ))}
      </div>
    </>
  )
}
