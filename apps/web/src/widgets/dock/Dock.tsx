import { MAX_RHYTHM_ROWS, type PercId } from '@vonhac/contracts'
import { PRESETS, setBpm } from '@vonhac/core'
import { useEffect, useRef, useState } from 'react'
import { commit, getEditor, setTool, useEditor } from '@/entities/score'
import { beginDockPress } from '@/features/place-note'
import { setLiveBpm, setLoop, togglePlay, usePlayback } from '@/features/playback'
import { addRow, PercPicker } from '@/features/rhythm-edit'
import { previewPerc } from '@/shared/audio'
import { ICONS, Icon, NoteGlyph, valueName } from '@/shared/ui'
import './dock.css'

const BASES = [1, 2, 4, 8, 16]

/** Base values a preset offers (as notes or rests), short to long. */
function basesOf(preset: keyof typeof PRESETS): number[] {
  const p = PRESETS[preset]
  const all = new Set(
    [...p.noteValues, ...p.restValues].map((d) =>
      d === 3 || d === 6 || d === 12 ? (d * 2) / 3 : d,
    ),
  )
  return BASES.filter((b) => all.has(b))
}

function ghostOf(html: string): () => HTMLElement {
  return () => {
    const el = document.createElement('div')
    el.innerHTML = html
    return el
  }
}

/** The dock: note values and rests, percussion rows, Play, tempo, loop. */
export function Dock() {
  const preset = useEditor((s) => s.score.preset)
  const rows = useEditor((s) => s.score.rhythm)
  const bpm = useEditor((s) => s.score.bpm)
  const tool = useEditor((s) => s.tool)
  const playing = usePlayback((p) => p.playing)
  const loop = usePlayback((p) => p.loop)
  const [adding, setAdding] = useState(false)
  const p = PRESETS[preset]
  const bases = basesOf(preset)
  const allowed = (base: number, dot: boolean, rest: boolean) => {
    const d = dot ? (base * 3) / 2 : base
    return (rest ? p.restValues : p.noteValues).includes(d)
  }
  const canDot = allowed(tool.base, true, tool.rest)

  // keep the tool valid for the preset
  useEffect(() => {
    const t = getEditor().tool
    if (allowed(t.base, t.dot, t.rest)) return
    if (allowed(t.base, false, t.rest)) setTool({ dot: false })
    else if (allowed(4, false, t.rest)) setTool({ base: 4, dot: false })
    else setTool({ base: 4, dot: false, rest: false })
  })

  const glyphRef = useRef<Record<number, HTMLButtonElement | null>>({})

  return (
    <div className="dock" data-playing={playing ? 'true' : 'false'}>
      <div className="dock-group dock-values" role="radiogroup" aria-label="Trường độ">
        {bases.map((b) => {
          const ok = allowed(b, tool.dot, tool.rest)
          const d = tool.dot && ok ? (b * 3) / 2 : b
          const on = tool.base === b
          return (
            <button
              key={b}
              ref={(el) => {
                glyphRef.current[b] = el
              }}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={valueName(d, tool.rest)}
              data-value={b}
              className="chip value-chip"
              data-dim={ok ? 'false' : 'true'}
              onPointerDown={(e) => {
                const pick = () =>
                  setTool({ base: b, ...(allowed(b, tool.dot, tool.rest) ? {} : { dot: false }) })
                beginDockPress(
                  e.nativeEvent,
                  { kind: 'value' },
                  ghostOf(glyphRef.current[b]?.innerHTML ?? ''),
                  pick,
                  pick,
                )
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setTool({ base: b })
                }
              }}
            >
              <NoteGlyph d={d} rest={tool.rest} size={34} />
            </button>
          )
        })}
        {/* the dotted twin of the picked value, only when this class may dot it */}
        {canDot && (
          <button
            type="button"
            className="chip mod-chip dot-chip"
            aria-pressed={tool.dot}
            aria-label={`Chấm dôi: ${valueName((tool.base * 3) / 2, tool.rest)}`}
            onClick={() => setTool({ dot: !tool.dot })}
          >
            <NoteGlyph d={(tool.base * 3) / 2} rest={tool.rest} size={34} />
          </button>
        )}
        <button
          type="button"
          className="chip mod-chip"
          aria-pressed={tool.rest}
          aria-label="Dấu lặng"
          onClick={() => {
            const rest = !tool.rest
            if (allowed(tool.base, tool.dot, rest)) setTool({ rest })
            else if (allowed(tool.base, false, rest)) setTool({ rest, dot: false })
            else setTool({ rest, base: 4, dot: false })
          }}
        >
          <NoteGlyph d={4} rest size={30} />
        </button>
      </div>

      <div className="dock-group dock-perc" role="group" aria-label="Tiết tấu">
        {rows.map((r) => (
          <button
            key={r.id}
            type="button"
            className="chip perc-chip"
            aria-label={ICONS[r.instrument].label}
            data-row={r.id}
            onPointerDown={(e) => {
              const id = r.instrument as PercId
              beginDockPress(
                e.nativeEvent,
                { kind: 'perc', id },
                ghostOf((e.currentTarget as HTMLElement).innerHTML),
                () => previewPerc(id),
              )
            }}
          >
            <Icon name={r.instrument} size={40} />
          </button>
        ))}
        {rows.length < MAX_RHYTHM_ROWS && (
          <div className="add-wrap">
            <button
              type="button"
              className="chip add-chip"
              aria-label="Thêm hàng gõ"
              aria-expanded={adding}
              onClick={() => setAdding((a) => !a)}
            >
              <Icon name="them" size={30} />
            </button>
            {adding && (
              <div className="dock-pop" role="dialog" aria-label="Thêm hàng gõ">
                <PercPicker
                  onPick={(id) => {
                    addRow(id)
                    setAdding(false)
                  }}
                />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="dock-play">
        <button
          type="button"
          className="play-btn"
          data-playing={playing ? 'true' : 'false'}
          aria-label={playing ? 'Dừng' : 'Phát'}
          onClick={() => togglePlay()}
        >
          <Icon name={playing ? 'dung' : 'phat'} size={44} tone="on-dark" />
        </button>
      </div>

      <div className="dock-group dock-tempo">
        <Icon name="toc-do" size={36} />
        <input
          type="range"
          className="slider tempo-slider"
          min={40}
          max={180}
          step={2}
          value={bpm}
          aria-label="Tốc độ"
          onChange={(e) => {
            const v = Number(e.target.value)
            commit(setBpm(getEditor().score, v), { history: false })
            setLiveBpm(v)
          }}
        />
        <output className="bpm" aria-label="Nhịp mỗi phút">
          {bpm}
        </output>
      </div>

      <button
        type="button"
        className="chip loop-chip"
        aria-pressed={loop}
        aria-label="Lặp lại"
        onClick={() => setLoop(!loop)}
      >
        <Icon name="lap-lai" size={36} />
      </button>
    </div>
  )
}
