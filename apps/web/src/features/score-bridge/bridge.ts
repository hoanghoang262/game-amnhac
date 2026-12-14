import { DEFAULT_VOLUME, type DraftSurface, defaultScoreDecor, type Score } from '@vonhac/contracts'
import {
  appendDraftAsPhrase,
  type BridgeResult,
  mergeDraftAsParallelPart,
  normalize,
  prepareScoreForInstrumentDraft,
} from '@vonhac/core'
import {
  commitDraft,
  draftHasContent,
  getInstrumentDraft,
  setDraftSurface,
} from '@/entities/instrument-draft'
import { addAndOpen, commit, getEditor } from '@/entities/score'
import { askConfirm } from '@/shared/lib/confirm'
import { showToast } from '@/shared/lib/toast'

const SURFACE_TITLE_LABEL: Record<DraftSurface, string> = {
  piano: 'Bản nháp Piano',
  xylophone: 'Bản nháp Mộc cầm',
  sao: 'Bản nháp Sáo trúc',
  'dan-bau': 'Bản nháp Đàn bầu',
  percussion: 'Bản nháp Bộ gõ',
}

function showBridgeRefusal(
  res: Extract<BridgeResult, { ok: false }>,
  mode: 'append' | 'part',
): void {
  if (res.reason === 'range') {
    showToast(`${res.outOfRangeCount} nốt ngoài tầm vở — không thể chuyển`, 2800)
    return
  }
  if (res.reason === 'not-allowed') {
    showToast('Khác số chỉ nhịp hoặc bản nháp đang trống — hãy tạo bài mới', 2600)
    return
  }
  if (res.reason === 'limit') {
    showToast(
      mode === 'append' ? 'Bài hát đã đủ 32 ô nhịp' : 'Bài hát đã đủ giới hạn bè hoặc 32 ô nhịp',
      2600,
    )
    return
  }
  showToast('Không thể chuyển bản nháp vào bài đang mở', 2200)
}

/**
 * Clone `draft` into a clean standalone song for the Vở Sáng Tác library:
 * - Preserves draft `bpm`, `timeSig`, `key`, melody & extra melodies
 * - Strips untouched empty default rhythm rows (M5)
 * - Gives a clear fresh title based on `activeSurface`
 */
export function buildStandaloneSongFromDraft(draft: Score, surface: DraftSurface): Score {
  const nonEmptyRhythm = draft.rhythm
    .filter((r) => r.bars.some((b) => b.length > 0))
    .map((r) => ({
      id: r.id,
      instrument: r.instrument,
      bars: r.bars.map((bar) => bar.map((h) => ({ ...h }))),
    }))
  const rowVols: Record<string, number> = {}
  for (const m of draft.extraMelodies) {
    rowVols[m.id] = draft.volumes.rows[m.id] ?? DEFAULT_VOLUME
  }
  for (const r of nonEmptyRhythm) {
    rowVols[r.id] = draft.volumes.rows[r.id] ?? DEFAULT_VOLUME
  }
  return normalize({
    ...draft,
    title: SURFACE_TITLE_LABEL[surface] ?? 'Bản nháp đàn',
    pickupTicks: 0,
    melody: {
      instrument: draft.melody.instrument,
      bars: draft.melody.bars.map((bar) =>
        bar.map((n) => ({
          ...n,
          ...(n.lyric ? { lyric: [...n.lyric] } : {}),
        })),
      ),
    },
    extraMelodies: draft.extraMelodies.map((m) => ({
      id: m.id,
      instrument: m.instrument,
      bars: m.bars.map((bar) =>
        bar.map((n) => ({
          ...n,
          ...(n.lyric ? { lyric: [...n.lyric] } : {}),
        })),
      ),
    })),
    rhythm: nonEmptyRhythm,
    volumes: { melody: draft.volumes.melody, rows: rowVols },
    decor: defaultScoreDecor(draft.decor.theme),
    bookPages: [],
  })
}

export type CreateSongFromDraftResult = { ok: true; id: string } | { ok: false; reason: 'empty' }

/**
 * (a) Tạo thành bài mới trong Vở: never clobbers the open song (`addAndOpen` saves any dirty
 * open song first before creating and opening the cloned score).
 */
export function createNewSongFromDraft(onOpenCompose?: () => void): CreateSongFromDraftResult {
  const { score: draft, activeSurface } = getInstrumentDraft()
  if (!draftHasContent(draft)) {
    showToast('Bản nháp đang trống — hãy chơi vài nốt trước', 2200)
    return { ok: false, reason: 'empty' }
  }
  const cloned = buildStandaloneSongFromDraft(draft, activeSurface)
  const id = addAndOpen(cloned)
  showToast('Đã tạo bài mới trong Vở Sáng Tác!', 2200)
  onOpenCompose?.()
  return { ok: true, id }
}

/**
 * (b) Nối thêm làm Câu mới vào bài đang mở:
 * Uses Ring-0 `appendDraftAsPhrase` (M4 strict out-of-range refusal + M5 fresh IDs & non-empty rows)
 * and commits in 1 Undo step!
 */
export function appendDraftToOpenSong(onOpenCompose?: () => void): BridgeResult {
  const target = getEditor().score
  const draft = getInstrumentDraft().score
  const res = appendDraftAsPhrase(target, draft)
  if (!res.ok) {
    showBridgeRefusal(res, 'append')
    return res
  }
  commit(res.score)
  showToast('Đã nối thêm làm Câu mới vào bài đang mở!', 2200)
  onOpenCompose?.()
  return res
}

/**
 * (c) Thêm làm Bè nhạc cụ song song vào bài đang mở:
 * Uses Ring-0 `mergeDraftAsParallelPart` (M4 strict out-of-range refusal + M5 fresh IDs & volumes)
 * and commits in 1 Undo step!
 */
export function mergeDraftIntoOpenSongPart(onOpenCompose?: () => void): BridgeResult {
  const target = getEditor().score
  const { score: draft, activeSurface } = getInstrumentDraft()
  const res = mergeDraftAsParallelPart(target, draft, activeSurface)
  if (!res.ok) {
    showBridgeRefusal(res, 'part')
    return res
  }
  commit(res.score)
  showToast('Đã thêm làm Bè nhạc cụ song song!', 2200)
  onOpenCompose?.()
  return res
}

/**
 * (d) Tải bản sao bài đang mở qua Đàn để tập:
 * Strips `bookPages` and `decor`, enforces `pickupTicks: 0` (M5), asks confirmation if the draft
 * currently has content, and applies via undoable `commitDraft` so `Ctrl+Z` restores the old draft.
 */
export async function copyOpenSongToDraft(): Promise<boolean> {
  const source = getEditor().score
  if (draftHasContent()) {
    const confirmed = await askConfirm({
      title: 'Tải bản sao bài đang mở thay cho bản nháp hiện tại? (Bấm Hoàn tác để lấy lại)',
      confirmLabel: 'Tải qua Đàn',
    })
    if (!confirmed) return false
  }
  const prepared = prepareScoreForInstrumentDraft(source)
  commitDraft(prepared, { select: null })
  if (prepared.melody.bars.every((b) => b.length === 0) && prepared.rhythm.length > 0) {
    setDraftSurface('percussion')
  } else {
    setDraftSurface(prepared.melody.instrument)
  }
  showToast('Đã tải bản sao bài đang mở qua Đàn để tập!', 2200)
  return true
}
