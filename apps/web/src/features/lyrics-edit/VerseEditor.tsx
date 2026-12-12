import { verseText } from '@vonhac/core'
import { useEffect, useState } from 'react'
import { useEditor } from '@/entities/score'
import { writeVerse } from './lyrics'

/** One box per verse: type the words of the whole verse; one word goes under each note. */
export function VerseEditor() {
  const score = useEditor((s) => s.score)
  return (
    <div className="verse-editor">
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
        {verse + 1}
      </span>
      <textarea
        aria-label={`Lời ${verse + 1}`}
        rows={2}
        value={draft}
        placeholder="Gõ lời bài hát…"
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
