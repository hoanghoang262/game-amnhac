import type { DecorStickerKind } from '@vonhac/contracts'
import { ART } from '@/shared/assets/art'

export interface StickerCatalogItem {
  kind: DecorStickerKind
  label: string
}

/** 12 hand-painted watercolour `.webp` stickers matching `DECOR_STICKER_KINDS` 1-to-1. Zero external URLs. */
export const STICKER_CATALOG: readonly StickerCatalogItem[] = [
  { kind: 'note', label: 'Nốt nhạc' },
  { kind: 'flower', label: 'Hoa cúc' },
  { kind: 'sun', label: 'Mặt trời' },
  { kind: 'star', label: 'Ngôi sao' },
  { kind: 'bird', label: 'Chim nhỏ' },
  { kind: 'butterfly', label: 'Bươm bướm' },
  { kind: 'cloud', label: 'Đám mây' },
  { kind: 'rainbow', label: 'Cầu vồng' },
  { kind: 'drum', label: 'Chuông nhạc' },
  { kind: 'piano', label: 'Đũa phép' },
  { kind: 'heart', label: 'Trái tim' },
  { kind: 'leaf', label: 'Hoa đỏ' },
  { kind: 'hand-do', label: 'Tay Đô' },
  { kind: 'hand-re', label: 'Tay Rê' },
  { kind: 'hand-mi', label: 'Tay Mi' },
  { kind: 'hand-pha', label: 'Tay Pha' },
  { kind: 'hand-son', label: 'Tay Son' },
  { kind: 'hand-la', label: 'Tay La' },
  { kind: 'hand-si', label: 'Tay Si' },
]

export interface StickerArtProps {
  kind: DecorStickerKind
  size?: number
  className?: string
}

export function StickerArt({ kind, size = 48, className }: StickerArtProps) {
  const src = ART.stickers[kind]
  return (
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      draggable={false}
      className={className ? `cd-sticker-art ${className}` : 'cd-sticker-art'}
      style={{ width: size, height: size, objectFit: 'contain', display: 'block' }}
      aria-hidden="true"
    />
  )
}
