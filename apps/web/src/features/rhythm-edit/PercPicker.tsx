import { PERC_IDS, type PercId } from '@vonhac/contracts'
import { ICONS, Icon } from '@/shared/ui'

/** The seven percussion pictures with one word each; `current` is marked. */
export function PercPicker({
  current,
  onPick,
  label = 'Nhạc cụ gõ',
}: {
  current?: PercId
  onPick: (id: PercId) => void
  label?: string
}) {
  return (
    <div className="perc-picker" role="radiogroup" aria-label={label}>
      {PERC_IDS.map((id) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={current === id}
          className="perc-pick"
          onClick={() => onPick(id)}
        >
          <Icon name={id} size={44} />
          <span>{ICONS[id].label}</span>
        </button>
      ))}
    </div>
  )
}
