import { applyBeatPreset, BEAT_PRESETS, type BeatPreset } from '@vonhac/core'
import { useSyncExternalStore } from 'react'
import { commit, getEditor, subscribeEditor } from '@/entities/score'
import { previewPerc } from '@/shared/audio'
import { showToast } from '@/shared/lib/toast'
import { Icon } from '@/shared/ui'
import { beatPresetInstruments, isBeatPresetActive } from './contour'
import './creative-blocks.css'

export interface BeatPresetListProps {
  className?: string
  onApplied?: (preset: BeatPreset) => void
}

/**
 * Tactile 1-tap rhythm accompaniment preset cards (6 curated grooves).
 * Clicking applies the preset across the open score, plays a percussion preview, and shows a toast.
 */
export function BeatPresetList({ className, onApplied }: BeatPresetListProps) {
  const score = useSyncExternalStore(
    subscribeEditor,
    () => getEditor().score,
    () => getEditor().score,
  )

  const handleApply = (preset: BeatPreset) => {
    const current = getEditor().score
    const next = applyBeatPreset(current, preset.id)
    commit(next)
    previewPerc(preset.icon, true)
    showToast(`Đã chọn nhịp ${preset.name}!`, 2000)
    onApplied?.(preset)
  }

  return (
    <div
      className={className ? `cb-beat-list ${className}` : 'cb-beat-list'}
      role="group"
      aria-label="Mẫu nhịp một chạm"
    >
      {BEAT_PRESETS.map((preset) => {
        const active = isBeatPresetActive(score, preset)
        const icons = beatPresetInstruments(preset)
        return (
          <button
            key={preset.id}
            type="button"
            className="cb-beat-card"
            data-preset={preset.id}
            aria-pressed={active}
            title={preset.subtitle}
            onClick={() => handleApply(preset)}
          >
            <span className="cb-beat-icons" aria-hidden="true">
              {icons.map((inst) => (
                <Icon key={inst} name={inst} size={22} />
              ))}
            </span>
            <span className="cb-beat-info">
              <span className="cb-beat-name">{preset.name}</span>
              <span className="cb-beat-sub">{preset.subtitle}</span>
            </span>
            <span className="cb-beat-meter">{preset.timeSig}</span>
          </button>
        )
      })}
    </div>
  )
}
