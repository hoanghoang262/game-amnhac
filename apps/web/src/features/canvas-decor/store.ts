import {
  type DecorStickerKind,
  type DecorTheme,
  isDecorColor,
  isDecorStickerKind,
  MAX_DECOR_STROKE_WIDTH,
  MIN_DECOR_STROKE_WIDTH,
} from '@vonhac/contracts'
import { useSyncExternalStore } from 'react'

export type DecorMode = 'off' | 'draw' | 'erase' | 'sticker'

export interface DecorToolState {
  mode: DecorMode
  color: string
  width: number
  stickerKind: DecorStickerKind
}

export const WATERCOLOR_SWATCHES: readonly { color: string; label: string }[] = [
  { color: '#e53935', label: 'Đỏ' },
  { color: '#fb8c00', label: 'Cam' },
  { color: '#fdd835', label: 'Vàng' },
  { color: '#43a047', label: 'Xanh lá' },
  { color: '#00acc1', label: 'Xanh ngọc' },
  { color: '#1e88e5', label: 'Xanh dương' },
  { color: '#8e24aa', label: 'Tím' },
  { color: '#8d5524', label: 'Nâu ấm' },
]

export const BRUSH_WIDTHS: readonly { width: number; label: string }[] = [
  { width: 6, label: 'Nhỏ' },
  { width: 14, label: 'Vừa' },
  { width: 24, label: 'To' },
]

export const DECOR_THEME_CARDS: readonly { id: DecorTheme; label: string; desc: string }[] = [
  { id: 'meadow', label: 'Đồng cỏ', desc: 'Ấm áp màu nước' },
  { id: 'festival', label: 'Lễ hội', desc: 'Rực rỡ nắng mai' },
  { id: 'minimal', label: 'Giấy sạch', desc: 'Sáng rõ máy chiếu' },
]

const INITIAL_DECOR_TOOL: DecorToolState = {
  mode: 'off',
  color: '#e53935',
  width: 14,
  stickerKind: 'star',
}

let toolState: DecorToolState = { ...INITIAL_DECOR_TOOL }
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function getDecorTool(): DecorToolState {
  return toolState
}

export function subscribeDecorTool(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function setDecorTool(patch: Partial<DecorToolState>): void {
  const next: DecorToolState = { ...toolState }
  if (
    patch.mode === 'off' ||
    patch.mode === 'draw' ||
    patch.mode === 'erase' ||
    patch.mode === 'sticker'
  ) {
    next.mode = patch.mode
  }
  if (patch.color !== undefined && isDecorColor(patch.color)) {
    next.color = patch.color
  }
  if (patch.width !== undefined && Number.isFinite(patch.width)) {
    next.width = Math.max(
      MIN_DECOR_STROKE_WIDTH,
      Math.min(MAX_DECOR_STROKE_WIDTH, Math.round(patch.width)),
    )
  }
  if (patch.stickerKind !== undefined && isDecorStickerKind(patch.stickerKind)) {
    next.stickerKind = patch.stickerKind
  }
  if (
    next.mode === toolState.mode &&
    next.color === toolState.color &&
    next.width === toolState.width &&
    next.stickerKind === toolState.stickerKind
  ) {
    return
  }
  toolState = next
  emit()
}

export function resetDecorTool(): void {
  toolState = { ...INITIAL_DECOR_TOOL }
  emit()
}

export function useDecorTool(): DecorToolState
export function useDecorTool<T>(selector: (s: DecorToolState) => T): T
export function useDecorTool<T = DecorToolState>(selector?: (s: DecorToolState) => T): T {
  const snap = () => (selector ? selector(toolState) : (toolState as unknown as T))
  return useSyncExternalStore(subscribeDecorTool, snap, snap)
}
