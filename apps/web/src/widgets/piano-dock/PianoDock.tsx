import { ChevronDown, ChevronUp, Settings2, Sparkles, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { LabelMode } from '@/entities/page'
import { actions, useApp } from '@/entities/page'
import { usePlayback } from '@/features/nb-playback'
import { INSTRUMENTS } from '@/shared/audio'
import { type Octaves, setPrefs, usePrefs } from '@/shared/settings/prefs'
import { IconButton, Popover, useDialogOpen } from '@/shared/ui'
import { Piano } from './Piano'

const LABELS: { value: LabelMode; icon: string; label: string }[] = [
  { value: 'solfege', icon: 'Đô', label: 'Đô Rê Mi' },
  { value: 'letter', icon: 'C', label: 'C D E' },
  { value: 'none', icon: '∅', label: 'Ẩn tên' },
]
const ZOOMS: { value: 0 | Octaves; text: string; label: string }[] = [
  { value: 0, text: 'Tự', label: 'Tự động' },
  { value: 1, text: '1', label: '1 quãng tám' },
  { value: 1.5, text: '1½', label: '1½ quãng tám' },
  { value: 2, text: '2', label: '2 quãng tám' },
  { value: 3, text: '3', label: '3 quãng tám' },
]

/** Piano across the bottom: collapsible, gear popover for the options, sustain pedal. */
export function PianoDock({ onNotePlayed }: { onNotePlayed?: (midi: number) => void }) {
  const labelMode = useApp((s) => s.labelMode)
  const coloredKeys = useApp((s) => s.coloredKeys)
  const recording = useApp((s) => s.recording)
  const prefs = usePrefs()
  const { playing } = usePlayback()
  const dialogOpen = useDialogOpen()
  const [gear, setGear] = useState(false)
  const dock = useRef<HTMLDivElement>(null)

  // The piano opens by itself when it has a job: playing along or recording.
  const busy = playing || recording
  useEffect(() => {
    if (busy) setPrefs({ dockOpen: true })
  }, [busy])

  // Publish the dock height so toasts and the page can sit above it.
  useEffect(() => {
    const el = dock.current
    if (!el) return
    const set = () => document.documentElement.style.setProperty('--dock-h', `${el.offsetHeight}px`)
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <div ref={dock} className="piano-dock" data-open={prefs.dockOpen}>
      <div className="dock-bar">
        <IconButton
          label={prefs.dockOpen ? 'Thu đàn' : 'Mở đàn'}
          icon={prefs.dockOpen ? <ChevronDown size={22} /> : <ChevronUp size={22} />}
          data-testid="dock-toggle"
          onClick={() => setPrefs({ dockOpen: !prefs.dockOpen })}
        />
        <span className="dock-title" aria-hidden="true">
          🎹
        </span>
        <span className="flex-1" />
        <IconButton
          label="Bàn đạp ngân"
          icon={<Zap size={22} />}
          pressed={prefs.sustain}
          data-testid="sustain"
          onClick={() => setPrefs({ sustain: !prefs.sustain })}
        />
        <Popover
          open={gear}
          onClose={() => setGear(false)}
          label="Cài đặt đàn"
          side="top"
          trigger={
            <IconButton
              label="Cài đặt đàn"
              icon={<Settings2 size={22} />}
              pressed={gear}
              tip={!gear}
              onClick={() => setGear((v) => !v)}
            />
          }
        >
          <div className="pop-grid">
            <div className="pop-row" role="radiogroup" aria-label="Âm thanh">
              {INSTRUMENTS.map((i) => (
                <button
                  key={i.value}
                  type="button"
                  className="chip-pick"
                  role="radio"
                  aria-checked={prefs.instrument === i.value}
                  aria-label={i.label}
                  title={i.label}
                  onClick={() => setPrefs({ instrument: i.value })}
                >
                  {i.icon}
                </button>
              ))}
            </div>
            <div className="pop-row" role="radiogroup" aria-label="Số quãng tám">
              {ZOOMS.map((z) => (
                <button
                  key={z.text}
                  type="button"
                  className="chip-pick"
                  role="radio"
                  aria-checked={prefs.octaves === z.value}
                  aria-label={z.label}
                  title={z.label}
                  onClick={() => setPrefs({ octaves: z.value })}
                >
                  {z.text}
                </button>
              ))}
            </div>
            <div className="pop-row" role="radiogroup" aria-label="Tên phím">
              {LABELS.map((l) => (
                <button
                  key={l.value}
                  type="button"
                  className="chip-pick"
                  role="radio"
                  aria-checked={labelMode === l.value}
                  aria-label={l.label}
                  title={l.label}
                  onClick={() => actions.setLabelMode(l.value)}
                >
                  {l.icon}
                </button>
              ))}
            </div>
            <div className="pop-row">
              <button
                type="button"
                className="chip-pick"
                aria-pressed={coloredKeys}
                aria-label="Phím cầu vồng"
                title="Phím cầu vồng"
                onClick={() => actions.setColoredKeys(!coloredKeys)}
              >
                🌈
              </button>
              <button
                type="button"
                className="chip-pick"
                aria-pressed={prefs.showName}
                aria-label="Hiện tên nốt khi bấm"
                title="Hiện tên nốt khi bấm"
                onClick={() => setPrefs({ showName: !prefs.showName })}
              >
                <Sparkles size={20} />
              </button>
            </div>
          </div>
        </Popover>
      </div>
      <div className="dock-body" aria-hidden={!prefs.dockOpen}>
        <Piano
          labelMode={labelMode}
          coloredKeys={coloredKeys}
          keyboardEnabled={!dialogOpen}
          onNotePlayed={onNotePlayed}
        />
      </div>
    </div>
  )
}
