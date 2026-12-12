import type { ReactNode } from 'react'
import { EmptyState } from './EmptyState'
import { Icon } from './icon'

export type ViewState = 'ready' | 'loading' | 'empty' | 'error' | 'offline'

interface StateGateProps {
  state: ViewState
  /** Shown while loading (skeleton shaped like the content). */
  skeleton?: ReactNode
  emptyTitle: string
  emptyHint?: string
  emptyAction?: ReactNode
  onRetry?: () => void
  children: ReactNode
}

/** One place for loading / empty / error / offline of a list screen. Offline keeps the content and adds a banner. */
export function StateGate({
  state,
  skeleton,
  emptyTitle,
  emptyHint,
  emptyAction,
  onRetry,
  children,
}: StateGateProps) {
  if (state === 'loading')
    return (
      <div role="status" aria-busy="true" aria-label="Đang tải">
        {skeleton ?? <div className="sh-skel" style={{ height: 160 }} />}
      </div>
    )
  if (state === 'error')
    return (
      <EmptyState
        icon="canh-bao"
        title="Chưa tải được"
        hint="Kiểm tra mạng rồi thử lại. Dữ liệu của cô vẫn an toàn."
        action={
          onRetry && (
            <button type="button" className="tactile-btn" data-variant="primary" onClick={onRetry}>
              <Icon name="lam-lai" size={18} tone="on-dark" />
              Thử lại
            </button>
          )
        }
      />
    )
  if (state === 'empty')
    return <EmptyState icon="canh-bao" title={emptyTitle} hint={emptyHint} action={emptyAction} />
  return (
    <>
      {state === 'offline' && (
        <div className="sh-offline" role="status">
          <Icon name="canh-bao" size={18} />
          Đang mất mạng. Cô vẫn xem được bài đã tải; thay đổi sẽ gửi khi có mạng lại.
        </div>
      )}
      {children}
    </>
  )
}
