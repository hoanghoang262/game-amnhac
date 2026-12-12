import { useConfirm } from '@/shared/lib/confirm'
import { ConfirmDialog } from './Dialog'

/** Renders the picture confirm requested through `askConfirm` (one place for the whole app). */
export function ConfirmHost() {
  const c = useConfirm()
  return (
    <ConfirmDialog
      open={c !== null}
      icon={c?.icon}
      title={c?.title ?? ''}
      confirmLabel={c?.confirmLabel}
      danger={c?.danger}
      onCancel={() => c?.resolve(false)}
      onConfirm={() => c?.resolve(true)}
    />
  )
}
