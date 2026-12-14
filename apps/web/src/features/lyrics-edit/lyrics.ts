import type { NoteRef } from '@vonhac/core'
import { distributeVietnameseLyrics, setLyric, setLyricLine, stepLyricSlot } from '@vonhac/core'
import { apply, commit, getEditor } from '@/entities/score'
import { showToast } from '@/shared/lib/toast'

/** Lyrics: one syllable per note, typed in place or distributed from a Vietnamese sentence. */

export interface LyricSlot {
  verse: number
  bar: number
  index: number
}

/** Write one syllable (blank clears it). */
export function writeSyllable(slot: LyricSlot, text: string): void {
  const s = getEditor().score
  const cur = s.melody.bars[slot.bar]?.[slot.index]?.lyric?.[slot.verse] ?? ''
  if (cur === text.trim()) return
  apply(setLyric(s, slot.bar, slot.index, slot.verse, text.trim() === '' ? null : text))
}

/** Several words typed or pasted at once: they fill this slot and the following ones. */
export function writeWords(slot: LyricSlot, text: string): LyricSlot | null {
  const r = setLyricLine(getEditor().score, slot.verse, { bar: slot.bar, index: slot.index }, text)
  if (!r.ok) return null
  commit(r.score)
  if (r.leftover > 0) showToast(`Còn ${r.leftover} chữ chưa có nốt`)
  let at: NoteRef | null = { bar: slot.bar, index: slot.index }
  for (let k = 0; k < r.assigned && at; k++) at = stepLyricSlot(r.score, at, 1)
  return at ? { verse: slot.verse, ...at } : null
}

/** The slot after (1) / before (-1) this one in the same verse. */
export function stepSlot(slot: LyricSlot, dir: 1 | -1): LyricSlot | null {
  const r = stepLyricSlot(getEditor().score, { bar: slot.bar, index: slot.index }, dir)
  return r ? { verse: slot.verse, ...r } : null
}

/** Replace a whole verse from a Vietnamese sentence using `distributeVietnameseLyrics`. */
export function writeVerse(
  verse: number,
  text: string,
): { assigned: number; leftover: number } | null {
  const r = distributeVietnameseLyrics(getEditor().score, verse, text)
  if (!r.ok) return null
  commit(r.score)
  if (r.leftover > 0) {
    showToast(`Đã chia ${r.assigned} tiếng (còn ${r.leftover} chữ chưa có nốt)`, 2200)
  } else if (r.assigned > 0) {
    showToast(`Đã chia ${r.assigned} tiếng vào khuông nhạc!`, 1800)
  }
  return { assigned: r.assigned, leftover: r.leftover }
}
