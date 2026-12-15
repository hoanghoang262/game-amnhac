import { verseText } from '@vonhac/core'
import { useEffect, useState } from 'react'
import { useEditor } from '@/entities/score'
import { writeVerse } from './lyrics'

/** One-paste Vietnamese sentence distributor + per-verse boxes: one word maps onto each note. */
export function VerseEditor() {
  const score = useEditor((s) => s.score)
  const [pasteText, setPasteText] = useState('')
  const [targetVerse, setTargetVerse] = useState(0)

  const clampedVerse = Math.min(targetVerse, score.verses - 1)

  const handleDistribute = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) return
    const res = writeVerse(clampedVerse, trimmed)
    if (res) setPasteText('')
  }

  return (
    <div className="verse-editor">
      <div className="verse-paste-bar">
        <input
          type="text"
          className="verse-paste-input"
          data-testid="lyric-paste-input"
          aria-label="Dán cả câu lời Việt"
          placeholder="Dán lời bài hát vào đây..."
          spellCheck={false}
          value={pasteText}
          onChange={(e) => setPasteText(e.target.value)}
          onPaste={(e) => {
            const pasted = e.clipboardData.getData('text')
            if (pasted.trim()) {
              e.preventDefault()
              handleDistribute(pasted)
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') return
            e.stopPropagation()
            if (e.key === 'Enter') {
              e.preventDefault()
              handleDistribute(pasteText)
            }
          }}
        />
        <div className="verse-paste-actions">
          {score.verses > 1 && (
            <select
              className="verse-paste-select"
              aria-label="Chọn lời để chia"
              value={clampedVerse}
              onChange={(e) => setTargetVerse(Number(e.target.value))}
            >
              {[0, 1, 2]
                .filter((v) => v < score.verses)
                .map((v) => (
                  <option key={v} value={v}>
                    Lời {v + 1}
                  </option>
                ))}
            </select>
          )}
          <button
            type="button"
            className="verse-paste-btn"
            data-testid="lyric-paste-btn"
            disabled={!pasteText.trim()}
            onClick={() => handleDistribute(pasteText)}
          >
            Chia lời
          </button>
        </div>
      </div>

      {[0, 1, 2]
        .filter((v) => v < score.verses)
        .map((v) => (
          <VerseBox key={`verse-${v}`} verse={v} text={verseText(score, v)} />
        ))}
    </div>
  )
}

function VerseBox({ verse, text }: { verse: number; text: string }) {
  const [draft, setDraft] = useState(text)
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    if (!editing) setDraft(text)
  }, [text, editing])
  const save = () => {
    setEditing(false)
    if (draft.trim() !== text) writeVerse(verse, draft)
  }
  return (
    <label className="verse-box">
      <span className="verse-num" aria-hidden="true">
        Lời {verse + 1}
      </span>
      <textarea
        aria-label={`Lời ${verse + 1}`}
        rows={3}
        value={draft}
        placeholder="Gõ từng tiếng cách nhau bởi dấu cách..."
        spellCheck={false}
        onFocus={() => setEditing(true)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            // save, then let Escape reach the panel, which closes
            save()
            return
          }
          e.stopPropagation()
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            save()
            ;(e.target as HTMLTextAreaElement).blur()
          }
        }}
      />
    </label>
  )
}
