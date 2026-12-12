import type { ScorePreset } from '@vonhac/contracts'
import { PRESETS } from '@vonhac/core'
import { useMemo, useState } from 'react'
import { byNewest, peekScore, useEditor, useLibrary } from '@/entities/score'
import { Icon, NoteGlyph } from '@/shared/ui'
import { EXAMPLES } from './examples'
import {
  createScore,
  deleteScore,
  duplicateScore,
  exportStored,
  openExample,
  openScore,
  saveScore,
} from './library'

const PRESET_SHORT: Record<ScorePreset, string> = { lop1: '1', lop2: '2', lop3: '3' }

function when(ms: number): string {
  if (!ms) return ''
  const d = new Date(ms)
  const today = new Date()
  const days = Math.round(
    (new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 864e5,
  )
  if (days === 0) return 'Hôm nay'
  if (days === 1) return 'Hôm qua'
  return `${d.getDate()}/${d.getMonth() + 1}`
}

/** "Bài mới": the three class presets, asked once. */
export function PresetChooser({ onPick }: { onPick: (p: ScorePreset) => void }) {
  return (
    <div className="preset-choice" role="group" aria-label="Bài mới cho lớp">
      {(['lop1', 'lop2', 'lop3'] as const).map((p) => (
        <button
          key={p}
          type="button"
          className="preset-card"
          data-preset={p}
          onClick={() => onPick(p)}
        >
          <span className="preset-num">{PRESET_SHORT[p]}</span>
          <span className="preset-name">{PRESETS[p].name}</span>
          <span className="preset-values" aria-hidden="true">
            {PRESETS[p].noteValues
              .filter((d) => [2, 4, 8, 12].includes(d))
              .map((d) => (
                <NoteGlyph key={d} d={d} size={18} />
              ))}
          </span>
        </button>
      ))}
    </div>
  )
}

/** Thư viện: new, save, open, duplicate, delete. */
export function LibraryPanel() {
  const lib = useLibrary()
  const openId = useEditor((s) => s.id)
  const [choosing, setChoosing] = useState(false)
  const items = byNewest(lib.items)
  // entries whose stored score no longer reads (kept, and can still be downloaded as they are)
  const broken = useMemo(
    () => new Set(lib.items.filter((it) => peekScore(it.id) === null).map((it) => it.id)),
    [lib],
  )
  return (
    <div className="library-panel">
      <div className="panel-actions">
        <button
          type="button"
          className="pbtn pbtn-primary"
          aria-expanded={choosing}
          onClick={() => setChoosing((c) => !c)}
        >
          <Icon name="them" size={30} />
          <span>Bài mới</span>
        </button>
        <button type="button" className="pbtn" onClick={saveScore}>
          <Icon name="xong" size={30} />
          <span>Lưu</span>
        </button>
      </div>
      {choosing && (
        <PresetChooser
          onPick={(p) => {
            setChoosing(false)
            createScore(p)
          }}
        />
      )}
      <section className="ex-section" aria-label="Bài mẫu">
        <h3 className="psec-title">Bài mẫu</h3>
        <ul className="ex-list">
          {EXAMPLES.map((ex) => (
            <li key={ex.id}>
              <button
                type="button"
                className="ex-card"
                data-example={ex.id}
                onClick={() => openExample(ex.id)}
              >
                <span className="ex-title">{ex.title}</span>
                <span className="ex-tag" data-preset={ex.score.preset}>
                  {PRESETS[ex.score.preset].name}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <h3 className="psec-title">Bài đã lưu</h3>
      <ul className="lib-list" aria-label="Bài đã lưu">
        {items.map((it) => (
          <li
            key={it.id}
            className="lib-item"
            data-open={it.id === openId ? 'true' : 'false'}
            data-broken={broken.has(it.id) ? 'true' : undefined}
          >
            <button
              type="button"
              className="lib-open"
              onClick={() => openScore(it.id)}
              aria-current={it.id === openId ? 'true' : undefined}
            >
              <span className="lib-badge" data-preset={it.preset}>
                {PRESET_SHORT[it.preset]}
              </span>
              <span className="lib-text">
                <span className="lib-title">{it.title || 'Bài hát'}</span>
                <span className="lib-when">{when(it.updatedAt)}</span>
              </span>
            </button>
            {broken.has(it.id) ? (
              <button
                type="button"
                className="lib-act"
                aria-label="Tải tệp gốc"
                onClick={() => exportStored(it.id, it.title)}
              >
                <Icon name="tai-xuong" size={28} />
              </button>
            ) : (
              <button
                type="button"
                className="lib-act"
                aria-label="Sao chép"
                onClick={() => duplicateScore(it.id)}
              >
                <Icon name="sao-chep" size={28} />
              </button>
            )}
            <button
              type="button"
              className="lib-act"
              aria-label="Xoá"
              onClick={() => void deleteScore(it.id)}
            >
              <Icon name="xoa" size={28} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
