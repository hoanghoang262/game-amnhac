import { MAX_TRANSPOSE, type MelodyInstrument, MIN_TRANSPOSE, PERC_IDS } from '@vonhac/contracts'
import { setMelodyInstrument, setRowInstrument, setTranspose, setVolume } from '@vonhac/core'
import { useState } from 'react'
import { apply, commit, getEditor, setMuted, useEditor } from '@/entities/score'
import { band, previewPerc } from '@/shared/audio'
import { setPrefs, usePrefs } from '@/shared/settings/prefs'
import { ICONS, Icon, type IconName } from '@/shared/ui'

/** Âm thanh: instrument and volume per row, mute, transpose, metronome, count-in. */

const MELODY: { id: MelodyInstrument; icon: IconName; label: string }[] = [
  { id: 'piano', icon: 'dan', label: 'Piano' },
  { id: 'sao', icon: 'sao-truc', label: 'Sáo' },
  { id: 'xylophone', icon: 'moc-cam', label: 'Mộc cầm' },
  { id: 'dan-bau', icon: 'dan-bau', label: 'Đàn bầu' },
]

function Volume({ track, value, label }: { track: string; value: number; label: string }) {
  const muted = useEditor((s) => !!s.muted[track])
  return (
    <div className="vol-row">
      <button
        type="button"
        className="tbtn"
        aria-pressed={muted}
        aria-label={muted ? `Bật ${label}` : `Tắt ${label}`}
        onClick={() => {
          setMuted(track, !muted)
          band.setTrack(track, { muted: !muted })
        }}
      >
        <Icon name="am-luong" size={28} />
        {muted && <span className="mute-slash" aria-hidden="true" />}
      </button>
      <input
        type="range"
        className="slider"
        min={0}
        max={1}
        step={0.05}
        value={value}
        aria-label={`Âm lượng ${label}`}
        onChange={(e) => {
          const v = Number(e.target.value)
          commit(setVolume(getEditor().score, track, v), { history: false })
          band.setTrack(track, { volume: v })
        }}
      />
    </div>
  )
}

export function SoundPanel() {
  const score = useEditor((s) => s.score)
  const prefs = usePrefs()
  const [picking, setPicking] = useState<string | null>(null)
  return (
    <div className="sound-panel">
      <section className="psec" aria-label="Giai điệu">
        <h3 className="psec-title">Giai điệu</h3>
        <div className="timbre-row" role="radiogroup" aria-label="Nhạc cụ giai điệu">
          {MELODY.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={score.melody.instrument === m.id}
              className="timbre"
              onClick={() => {
                commit(setMelodyInstrument(getEditor().score, m.id), { history: false })
                band.setTrack('melody', { instrument: m.id })
              }}
            >
              <Icon name={m.icon} size={40} />
              <span>{m.label}</span>
            </button>
          ))}
        </div>
        <Volume track="melody" value={score.volumes.melody} label="giai điệu" />
      </section>

      {score.rhythm.length > 0 && (
        <section className="psec" aria-label="Tiết tấu">
          <h3 className="psec-title">Tiết tấu</h3>
          {score.rhythm.map((r) => (
            <div key={r.id} className="row-sound">
              <button
                type="button"
                className="row-instr"
                aria-label={`Đổi nhạc cụ: ${ICONS[r.instrument].label}`}
                aria-expanded={picking === r.id}
                onClick={() => setPicking((p) => (p === r.id ? null : r.id))}
              >
                <Icon name={r.instrument} size={40} />
                <span>{ICONS[r.instrument].label}</span>
              </button>
              <Volume
                track={r.id}
                value={score.volumes.rows[r.id] ?? 0.8}
                label={ICONS[r.instrument].label}
              />
              {picking === r.id && (
                <div className="perc-picker" role="radiogroup" aria-label="Nhạc cụ gõ">
                  {PERC_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      role="radio"
                      aria-checked={r.instrument === id}
                      className="perc-pick"
                      onClick={() => {
                        previewPerc(id)
                        apply(setRowInstrument(getEditor().score, r.id, id))
                        setPicking(null)
                      }}
                    >
                      <Icon name={id} size={40} />
                      <span>{ICONS[id].label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </section>
      )}

      <section className="psec" aria-label="Cao độ">
        <h3 className="psec-title">Cao độ</h3>
        <div className="stepper">
          <button
            type="button"
            className="tbtn"
            aria-label="Thấp hơn"
            disabled={score.transpose <= MIN_TRANSPOSE}
            onClick={() =>
              commit(setTranspose(getEditor().score, score.transpose - 1), { history: false })
            }
          >
            −
          </button>
          <output className="stepper-value" aria-label="Cao độ">
            {score.transpose > 0 ? `+${score.transpose}` : score.transpose}
          </output>
          <button
            type="button"
            className="tbtn"
            aria-label="Cao hơn"
            disabled={score.transpose >= MAX_TRANSPOSE}
            onClick={() =>
              commit(setTranspose(getEditor().score, score.transpose + 1), { history: false })
            }
          >
            +
          </button>
        </div>
      </section>

      <section className="psec psec-toggles" aria-label="Nhịp">
        <button
          type="button"
          className="toggle"
          aria-pressed={prefs.metronome}
          onClick={() => setPrefs({ metronome: !prefs.metronome })}
        >
          <Icon name="nhip-may" size={32} />
          <span>Nhịp máy</span>
        </button>
        <button
          type="button"
          className="toggle"
          aria-pressed={prefs.countIn}
          onClick={() => setPrefs({ countIn: !prefs.countIn })}
        >
          <span className="count-dots" aria-hidden="true">
            1 2
          </span>
          <span>Đếm vào</span>
        </button>
      </section>
    </div>
  )
}
