import {
  type KeySig,
  MAX_SCORE_BARS,
  MAX_TRANSPOSE,
  MIN_TRANSPOSE,
  type ScoreTimeSig,
} from '@vonhac/contracts'
import {
  addBar,
  barCount,
  hasPickup,
  removeBar,
  setKey,
  setPickup,
  setTempoWord,
  setTimeSig,
  setTranspose,
} from '@vonhac/core'
import { useRef } from 'react'
import { apply, commit, getEditor, useEditor } from '@/entities/score'
import { exportScore, importFile } from '@/features/library'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { Icon } from '@/shared/ui'

const TIME_SIGS: ScoreTimeSig[] = ['2/4', '3/4', '4/4']
const KEYS: { id: KeySig; short: string; label: string; acc: string }[] = [
  { id: 'C', short: 'Đô', label: 'Đô trưởng', acc: '' },
  { id: 'G', short: 'Son', label: 'Son trưởng', acc: '♯' },
  { id: 'F', short: 'Pha', label: 'Pha trưởng', acc: '♭' },
  { id: 'D', short: 'Rê', label: 'Rê trưởng', acc: '♯♯' },
]
const TEMPO_WORDS = ['Vui tươi', 'Vừa phải', 'Chậm rãi', 'Nhanh vừa', 'Tha thiết']

export interface SettingsTabProps {
  onExportPng?: () => void
}

/**
 * Tab 5 ("Bài nhạc"): meter, key, bar count, pickup, tempo words, transpose,
 * metronome & count-in toggles, plus direct 1-tap Export PNG / Print / Save / Open actions.
 */
export function SettingsTab({ onExportPng }: SettingsTabProps) {
  const score = useEditor((s) => s.score)
  const prefs = usePrefs()
  const fileRef = useRef<HTMLInputElement>(null)

  const pickup = hasPickup(score)
  const normalBars = barCount(score) - (pickup ? 1 : 0)

  const handleAddBars = (count: number) => {
    let cur = getEditor().score
    let changed = false
    for (let i = 0; i < count; i++) {
      const r = addBar(cur)
      if (!r.ok) {
        if (!changed) apply(r)
        break
      }
      cur = r.score
      changed = true
    }
    if (changed) commit(cur)
  }

  const handleRemoveBar = () => {
    const s = getEditor().score
    apply(removeBar(s, barCount(s) - 1))
  }

  return (
    <div className="tbx-stack">
      <section className="tbx-sec" aria-label="Nhịp và giọng">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Nhịp</span>
        </div>
        <div className="tbx-seg" role="radiogroup" aria-label="Nhịp">
          {TIME_SIGS.map((sig) => (
            <button
              key={sig}
              type="button"
              role="radio"
              aria-checked={score.timeSig === sig}
              className="tbx-seg-btn"
              onClick={() => apply(setTimeSig(getEditor().score, sig))}
            >
              {sig}
            </button>
          ))}
        </div>

        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Giọng</span>
        </div>
        <div className="tbx-seg tbx-seg-4" role="radiogroup" aria-label="Giọng">
          {KEYS.map((k) => (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={score.key === k.id}
              aria-label={k.label}
              className="tbx-seg-btn"
              onClick={() => commit(setKey(getEditor().score, k.id))}
            >
              <span>{k.short}</span>
              {k.acc && <span className="tbx-acc">{k.acc}</span>}
            </button>
          ))}
        </div>
      </section>

      <section className="tbx-sec" aria-label="Số ô nhịp">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Số ô nhịp</span>
        </div>
        <div className="tbx-stepper-row">
          <button
            type="button"
            className="tbx-step-btn"
            aria-label="Bớt 1 ô nhịp"
            disabled={normalBars <= 4}
            onClick={handleRemoveBar}
          >
            −
          </button>
          <span className="tbx-step-val" aria-live="polite">
            {normalBars} ô
          </span>
          <button
            type="button"
            className="tbx-step-btn"
            aria-label="Thêm 1 ô nhịp"
            disabled={normalBars >= MAX_SCORE_BARS}
            onClick={() => handleAddBars(1)}
          >
            +
          </button>
          <button
            type="button"
            className="tbx-step-btn tbx-step-plus4"
            aria-label="Thêm 4 ô nhịp"
            disabled={normalBars >= MAX_SCORE_BARS}
            onClick={() => handleAddBars(4)}
          >
            +4
          </button>
        </div>

        <button
          type="button"
          className="tbx-switch-row"
          role="switch"
          aria-checked={pickup}
          onClick={() => apply(setPickup(getEditor().score, pickup ? 0 : 4))}
        >
          <span>Ô lấy đà</span>
          <span className="tbx-switch-pill" data-on={pickup ? 'true' : 'false'} />
        </button>
      </section>

      <section className="tbx-sec" aria-label="Tính chất">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Tính chất</span>
        </div>
        <div className="tbx-word-chips">
          {TEMPO_WORDS.map((w) => {
            const on = score.tempoWord === w
            return (
              <button
                key={w}
                type="button"
                className="tbx-word-chip"
                aria-pressed={on}
                onClick={() => commit(setTempoWord(getEditor().score, on ? undefined : w))}
              >
                {w}
              </button>
            )
          })}
        </div>
      </section>

      <section className="tbx-sec" aria-label="Dịch giọng và nhịp máy">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Dịch giọng (bán âm)</span>
        </div>
        <div className="tbx-stepper-row">
          <button
            type="button"
            className="tbx-step-btn"
            aria-label="Hạ giọng"
            disabled={score.transpose <= MIN_TRANSPOSE}
            onClick={() => commit(setTranspose(getEditor().score, score.transpose - 1))}
          >
            −
          </button>
          <span className="tbx-step-val">
            {score.transpose > 0 ? `+${score.transpose}` : score.transpose}
          </span>
          <button
            type="button"
            className="tbx-step-btn"
            aria-label="Nâng giọng"
            disabled={score.transpose >= MAX_TRANSPOSE}
            onClick={() => commit(setTranspose(getEditor().score, score.transpose + 1))}
          >
            +
          </button>
        </div>

        <button
          type="button"
          className="tbx-switch-row"
          role="switch"
          aria-checked={prefs.metronome}
          onClick={() => setPrefs({ metronome: !prefs.metronome })}
        >
          <span>Gõ nhịp máy</span>
          <span className="tbx-switch-pill" data-on={prefs.metronome ? 'true' : 'false'} />
        </button>

        <button
          type="button"
          className="tbx-switch-row"
          role="switch"
          aria-checked={prefs.countIn}
          onClick={() => setPrefs({ countIn: !prefs.countIn })}
        >
          <span>Đếm 1·2 trước khi phát</span>
          <span className="tbx-switch-pill" data-on={prefs.countIn ? 'true' : 'false'} />
        </button>
      </section>

      <div className="tbx-divider" aria-hidden="true" />

      <section className="tbx-sec" aria-label="Lưu và xuất bản nhạc">
        <div className="tbx-sec-head">
          <span className="tbx-sec-title">Xuất & tệp bài</span>
        </div>
        <div className="tbx-action-grid">
          {onExportPng && (
            <button type="button" className="tbx-action-tile" onClick={onExportPng}>
              <Icon name="tai-xuong" size={18} />
              <span>Xuất ảnh PNG</span>
            </button>
          )}
          <button type="button" className="tbx-action-tile" onClick={() => window.print()}>
            <Icon name="in" size={18} />
            <span>In bài</span>
          </button>
          <button type="button" className="tbx-action-tile" onClick={() => exportScore()}>
            <Icon name="tai-xuong" size={18} />
            <span>Lưu tệp</span>
          </button>
          <button
            type="button"
            className="tbx-action-tile"
            onClick={() => fileRef.current?.click()}
          >
            <Icon name="tai-len" size={18} />
            <span>Mở tệp</span>
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void importFile(f)
            e.target.value = ''
          }}
        />
      </section>
    </div>
  )
}
