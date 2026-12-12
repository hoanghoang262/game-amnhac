import { EmptyState, type IconName, PageHeader, StatusChip } from '@/shared/ui'

/** A sidebar area that arrives in a later node: a calm empty state, not a dead link. */
export function Soon({ title, icon, hint }: { title: string; icon: IconName; hint: string }) {
  return (
    <>
      <PageHeader title={title} actions={<StatusChip tone="draft">Sắp có</StatusChip>} />
      <EmptyState icon={icon} title="Phần này sắp có" hint={hint} />
    </>
  )
}
