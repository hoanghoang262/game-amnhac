import type { KeySig, ScorePreset, ScoreTimeSig } from '@vonhac/contracts'
import { MAX_SCORE_BARS, SCORE_TIME_SIGS } from '@vonhac/contracts'
import {
  addBar,
  barCount,
  hasPickup,
  PRESETS,
  removeBar,
  rowHasSyllables,
  setKey,
  setPickup,
  setPreset,
  setTempoWord,
  setTimeSig,
  setTitle,
  setVerses,
} from '@vonhac/core'
import { useEffect, useState } from 'react'
import { apply, commit, getEditor, useEditor } from '@/entities/score'
import { VerseEditor } from '@/features/lyrics-edit'
import { addRow, PercPicker, removeRow, toggleSyllables } from '@/features/rhythm-edit'
import { askConfirm } from '@/shared/lib/confirm'
import { ICONS, Icon, NoteGlyph } from '@/shared/ui'

const KEYS: { id: KeySig; name: string; acc: string }[] = [
  { id: 'C', name: 'Đô', acc: '' },
  { id: 'G', name: 'Son', acc: '♯' },
  { id: 'F', name: 'Pha', acc: '♭' },
  { id: 'D', name: 'Rê', acc: '♯♯' },
]
const TEMPO_WORDS = ['Vừa phải', 'Vui tươi', 'Hơi nhanh', 'Chậm rãi', 'Tha thiết']

function Seg<T extends string | number>({
  label,
  value,
  options,
  onPick,
}: {
  label: string
  value: T
  options: { v: T; label: React.ReactNode; aria?: string; disabled?: boolean }[]
  onPick: (v: T) => void
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.v)}
          type="button"
          role="radio"
          aria-checked={o.v === value}
          aria-label={o.aria}
          disabled={o.disabled}
          className="seg-btn"
          onClick={() => onPick(o.v)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Bài: title, class level, time signature, key, tempo word, pickup, bars, lyrics, rhythm rows. */
export function SongPanel() {
  const score = useEditor((s) => s.score)
  const [title, setTitleDraft] = useState(score.title)
  const [adding, setAdding] = useState(false)
  useEffect(() => setTitleDraft(score.title), [score.title])
  const preset = PRESETS[score.preset]
  const bars = barCount(score) - (hasPickup(score) ? 1 : 0)
  const pickups = [0, 2, 4, ...(score.timeSig === '2/4' ? [] : [8])]

  return (
    <div className="song-panel">
      <label className="field">
        <span className="field-label">Tên bài</span>
        <input
          className="text-input"
          value={title}
          maxLength={80}
          onChange={(e) => setTitleDraft(e.target.value)}
          onBlur={() =>
            title !== score.title &&
            commit(setTitle(getEditor().score, title.trim() || 'Bài hát mới'))
          }
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
          }}
        />
      </label>

      <div className="field-grid">
        <span className="field-label">Lớp</span>
        <Seg<ScorePreset>
          label="Lớp"
          value={score.preset}
          options={(['lop1', 'lop2', 'lop3'] as const).map((p) => ({
            v: p,
            label: p.slice(3),
            aria: PRESETS[p].name,
          }))}
          onPick={(p) => commit(setPreset(getEditor().score, p))}
        />
        <span className="field-label">Nhịp</span>
        <Seg<ScoreTimeSig>
          label="Nhịp"
          value={score.timeSig}
          options={SCORE_TIME_SIGS.map((t) => ({
            v: t,
            label: t,
            disabled: !preset.timeSigs.includes(t),
          }))}
          onPick={(t) => apply(setTimeSig(getEditor().score, t))}
        />
        <span className="field-label">Giọng</span>
        <Seg<KeySig>
          label="Giọng"
          value={score.key}
          options={KEYS.map((k) => ({
            v: k.id,
            label: (
              <>
                {k.name}
                {k.acc && <small className="acc">{k.acc}</small>}
              </>
            ),
            aria: `${k.name} trưởng`,
          }))}
          onPick={(k) => commit(setKey(getEditor().score, k))}
        />
        <span className="field-label">Lấy đà</span>
        <Seg<number>
          label="Lấy đà"
          value={score.pickupTicks}
          options={pickups.map((t) => ({
            v: t,
            label: t === 0 ? 'Không' : <NoteGlyph d={t} size={22} />,
            aria: t === 0 ? 'Không lấy đà' : `Lấy đà ${t / 4} phách`,
          }))}
          onPick={(t) => apply(setPickup(getEditor().score, t))}
        />
        <span className="field-label">Ô nhịp</span>
        <div className="stepper">
          <button
            type="button"
            className="tbtn"
            aria-label="Bớt ô nhịp"
            disabled={bars <= 1}
            onClick={async () => {
              const s = getEditor().score
              const last = barCount(s) - 1
              const used =
                (s.melody.bars[last] ?? []).length > 0 ||
                s.rhythm.some((r) => (r.bars[last] ?? []).length > 0)
              if (
                used &&
                !(await askConfirm({
                  icon: '',
                  title: 'Xoá ô nhịp cuối cùng có nốt?',
                  confirmLabel: 'Xoá',
                  danger: true,
                }))
              )
                return
              apply(removeBar(getEditor().score, barCount(getEditor().score) - 1))
            }}
          >
            −
          </button>
          <output className="stepper-value">{bars}</output>
          <button
            type="button"
            className="tbtn"
            aria-label="Thêm ô nhịp"
            disabled={bars >= MAX_SCORE_BARS}
            onClick={() => apply(addBar(getEditor().score))}
          >
            +
          </button>
        </div>
      </div>

      <div className="field">
        <span className="field-label">Tính chất</span>
        <div className="word-chips">
          {TEMPO_WORDS.map((w) => (
            <button
              key={w}
              type="button"
              className="word-chip"
              aria-pressed={score.tempoWord === w}
              onClick={() =>
                commit(setTempoWord(getEditor().score, score.tempoWord === w ? undefined : w))
              }
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      <section className="psec" aria-label="Lời">
        <div className="psec-head">
          <h3 className="psec-title">Lời</h3>
          <Seg<number>
            label="Số lời"
            value={score.verses}
            options={[1, 2, 3].map((v) => ({ v, label: v, aria: `${v} lời` }))}
            onPick={(v) => commit(setVerses(getEditor().score, v as 1 | 2 | 3))}
          />
        </div>
        <VerseEditor />
      </section>

      <section className="psec" aria-label="Hàng gõ">
        <h3 className="psec-title">Hàng gõ</h3>
        {score.rhythm.map((r) => (
          <div key={r.id} className="row-line">
            <Icon name={r.instrument} size={40} />
            <span className="row-name">{ICONS[r.instrument].label}</span>
            <button
              type="button"
              className="word-chip"
              aria-pressed={rowHasSyllables(score, r.id)}
              onClick={() => toggleSyllables(r.id)}
            >
              ta ti
            </button>
            <button
              type="button"
              className="tbtn"
              aria-label={`Bỏ hàng ${ICONS[r.instrument].label}`}
              onClick={() => removeRow(r.id)}
            >
              <Icon name="xoa" size={26} />
            </button>
          </div>
        ))}
        {score.rhythm.length < 3 &&
          (adding ? (
            <PercPicker
              onPick={(id) => {
                addRow(id)
                setAdding(false)
              }}
            />
          ) : (
            <button type="button" className="pbtn" onClick={() => setAdding(true)}>
              <Icon name="them" size={28} />
              <span>Thêm hàng</span>
            </button>
          ))}
      </section>
    </div>
  )
}
