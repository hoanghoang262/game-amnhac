import { parseStoredScore, type ScorePreset, toStoredScore } from '@vonhac/contracts'
import {
  addAndOpen,
  getEditor,
  getLibrary,
  newFromPreset,
  openStored,
  peekScore,
  rawStored,
  removeStored,
  renameStoredScore,
  saveNow,
} from '@/entities/score'
import { askConfirm } from '@/shared/lib/confirm'
import { showToast } from '@/shared/lib/toast'
import { copyOfExample } from './examples'

/** Library operations: new from a class preset, open, save, duplicate, delete, export / import a file. */

export function createScore(preset: ScorePreset): void {
  newFromPreset(preset)
}

export function openScore(id: string): void {
  const err = openStored(id)
  if (err) showToast(err)
}

/** Open a COPY of an example in the library; the example itself is never edited. */
export function openExample(id: string): void {
  const copy = copyOfExample(id)
  if (!copy) return
  addAndOpen({
    ...copy,
    title: freeTitle(
      copy.title,
      getLibrary().items.map((i) => i.title),
    ),
  })
}

/** `title`, or `title (2)`, `title (3)`... the first one no piece of the library has yet. */
export function freeTitle(title: string, taken: readonly string[]): string {
  const used = new Set(taken)
  if (!used.has(title)) return title
  for (let n = 2; ; n++) {
    const t = `${title} (${n})`
    if (!used.has(t)) return t
  }
}

export function saveScore(): void {
  showToast(saveNow() ? 'Đã lưu' : 'Chưa lưu được: bộ nhớ đầy', 1600)
}

export function renameScore(id: string, nextTitle: string): boolean {
  const clean = nextTitle.trim()
  if (!clean) return false
  const ok = renameStoredScore(id, clean)
  if (ok) showToast(`Đã đổi tên thành "${clean}"!`, 1600)
  else showToast('Chưa đổi tên được: bộ nhớ đầy', 1800)
  return ok
}

export function duplicateScore(id: string): void {
  const s = peekScore(id)
  if (!s) {
    showToast('Bài này không đọc được')
    return
  }
  addAndOpen({ ...s, title: `${s.title} (bản sao)`.slice(0, 80) })
}

export async function deleteScore(id: string): Promise<void> {
  const item = getLibrary().items.find((i) => i.id === id)
  const ok = await askConfirm({
    icon: '',
    title: `Xoá bài “${item?.title || 'Bài hát'}”?`,
    confirmLabel: 'Xoá',
    danger: true,
  })
  if (ok) removeStored(id)
}

/** A file name from a title: no diacritics, dashes, `.json`. */
export function fileNameOf(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
  return `${base || 'bai-hat'}.json`
}

function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.dataset.native = 'true'
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Download the open score as a .json file (the stored format, readable by import). */
export function exportScore(): void {
  const { score } = getEditor()
  download(fileNameOf(score.title), `${JSON.stringify(toStoredScore(score), null, 1)}\n`)
}

/** Download a library entry as stored (also an unreadable one, so nothing is ever lost). */
export function exportStored(id: string, title: string): void {
  const raw = rawStored(id)
  if (raw) download(fileNameOf(title), raw)
}

/** Read a file chosen by the teacher; a valid score (v1-v3) is added to the library and opened. */
export async function importFile(file: File): Promise<boolean> {
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    showToast('Tệp không đọc được.')
    return false
  }
  const r = parseStoredScore(data)
  if (!r.ok) {
    showToast(r.error)
    return false
  }
  addAndOpen(r.score)
  showToast('Đã mở bài từ tệp', 1600)
  return true
}
