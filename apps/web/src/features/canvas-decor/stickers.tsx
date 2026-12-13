import type { DecorStickerKind } from '@vonhac/contracts'
import type { ReactNode } from 'react'

export interface StickerCatalogItem {
  kind: DecorStickerKind
  label: string
}

/** 12 storybook inline SVG stickers matching `DECOR_STICKER_KINDS` 1-to-1. Zero external URLs. */
export const STICKER_CATALOG: readonly StickerCatalogItem[] = [
  { kind: 'note', label: 'Nốt nhạc' },
  { kind: 'flower', label: 'Hoa cúc' },
  { kind: 'sun', label: 'Mặt trời' },
  { kind: 'star', label: 'Ngôi sao' },
  { kind: 'bird', label: 'Chim nhỏ' },
  { kind: 'butterfly', label: 'Bươm bướm' },
  { kind: 'cloud', label: 'Đám mây' },
  { kind: 'rainbow', label: 'Cầu vồng' },
  { kind: 'drum', label: 'Trống nhỏ' },
  { kind: 'piano', label: 'Phím đàn' },
  { kind: 'heart', label: 'Trái tim' },
  { kind: 'leaf', label: 'Chiếc lá' },
]

const INK = '#3c2614'

function stickerArtwork(kind: DecorStickerKind): ReactNode {
  switch (kind) {
    case 'note':
      return (
        <>
          <path
            d="M26 44V17l22-5v25"
            fill="none"
            stroke={INK}
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M26 22l22-5" stroke="#ff7043" strokeWidth="4.5" strokeLinecap="round" />
          <ellipse
            cx="20"
            cy="46"
            rx="8"
            ry="6"
            transform="rotate(-18 20 46)"
            fill="#e53935"
            stroke={INK}
            strokeWidth="2.4"
          />
          <ellipse
            cx="42"
            cy="40"
            rx="8"
            ry="6"
            transform="rotate(-18 42 40)"
            fill="#fb8c00"
            stroke={INK}
            strokeWidth="2.4"
          />
          <circle cx="17" cy="44" r="1.8" fill="#ffffff" opacity="0.85" />
          <circle cx="39" cy="38" r="1.8" fill="#ffffff" opacity="0.85" />
          <path d="M12 18l2-5 2 5 5 2-5 2-2 5-2-5-5-2z" fill="#fdd835" />
        </>
      )
    case 'flower':
      return (
        <>
          <circle cx="32" cy="14" r="9" fill="#ff8fab" stroke={INK} strokeWidth="2.2" />
          <circle cx="48" cy="24" r="9" fill="#ffb3c6" stroke={INK} strokeWidth="2.2" />
          <circle cx="46" cy="42" r="9" fill="#ff8fab" stroke={INK} strokeWidth="2.2" />
          <circle cx="32" cy="50" r="9" fill="#ffb3c6" stroke={INK} strokeWidth="2.2" />
          <circle cx="18" cy="42" r="9" fill="#ff8fab" stroke={INK} strokeWidth="2.2" />
          <circle cx="16" cy="24" r="9" fill="#ffb3c6" stroke={INK} strokeWidth="2.2" />
          <circle cx="32" cy="32" r="11" fill="#fdd835" stroke={INK} strokeWidth="2.4" />
          <circle cx="28.5" cy="30" r="1.6" fill={INK} />
          <circle cx="35.5" cy="30" r="1.6" fill={INK} />
          <path
            d="M28.5 34.5c1.8 2 5.2 2 7 0"
            fill="none"
            stroke={INK}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )
    case 'sun':
      return (
        <>
          <g stroke="#fb8c00" strokeWidth="3.6" strokeLinecap="round">
            <line x1="32" y1="6" x2="32" y2="12" />
            <line x1="32" y1="52" x2="32" y2="58" />
            <line x1="6" y1="32" x2="12" y2="32" />
            <line x1="52" y1="32" x2="58" y2="32" />
            <line x1="13.5" y1="13.5" x2="18" y2="18" />
            <line x1="46" y1="46" x2="50.5" y2="50.5" />
            <line x1="50.5" y1="13.5" x2="46" y2="18" />
            <line x1="18" y1="46" x2="13.5" y2="50.5" />
          </g>
          <circle cx="32" cy="32" r="15" fill="#ffd54f" stroke={INK} strokeWidth="2.4" />
          <circle cx="26.5" cy="29.5" r="1.8" fill={INK} />
          <circle cx="37.5" cy="29.5" r="1.8" fill={INK} />
          <circle cx="23.5" cy="33.5" r="2.2" fill="#ff8a65" opacity="0.65" />
          <circle cx="40.5" cy="33.5" r="2.2" fill="#ff8a65" opacity="0.65" />
          <path
            d="M27.5 35.5c2.2 2.4 6.8 2.4 9 0"
            fill="none"
            stroke={INK}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </>
      )
    case 'star':
      return (
        <>
          <path
            d="M32 8l6.8 14.2 15.6 2-11.4 10.8 2.9 15.5L32 43l-13.9 7.5L21 35 9.6 24.2l15.6-2z"
            fill="#fdd835"
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="27" cy="30" r="1.7" fill={INK} />
          <circle cx="37" cy="30" r="1.7" fill={INK} />
          <circle cx="24" cy="33.5" r="2" fill="#ff7043" opacity="0.6" />
          <circle cx="40" cy="33.5" r="2" fill="#ff7043" opacity="0.6" />
          <path
            d="M29 35c1.5 1.7 4.5 1.7 6 0"
            fill="none"
            stroke={INK}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )
    case 'bird':
      return (
        <>
          <path
            d="M16 38c0-11 8-19 19-19 8 0 14 5 14 13 0 10-8 17-20 17-7 0-13-4-17-9l4-2z"
            fill="#4fc3f7"
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path
            d="M24 36c4-6 12-7 16-2-2 6-9 9-16 2z"
            fill="#0288d1"
            stroke={INK}
            strokeWidth="2"
          />
          <polygon
            points="48,28 57,31 48,35"
            fill="#fb8c00"
            stroke={INK}
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="40" cy="27" r="2.2" fill={INK} />
          <circle cx="40.8" cy="26.2" r="0.8" fill="#ffffff" />
          <path d="M28 49v6M35 49v6" stroke="#fb8c00" strokeWidth="2.6" strokeLinecap="round" />
        </>
      )
    case 'butterfly':
      return (
        <>
          <ellipse
            cx="20"
            cy="25"
            rx="12"
            ry="10"
            transform="rotate(-22 20 25)"
            fill="#ba68c8"
            stroke={INK}
            strokeWidth="2.3"
          />
          <ellipse
            cx="44"
            cy="25"
            rx="12"
            ry="10"
            transform="rotate(22 44 25)"
            fill="#ba68c8"
            stroke={INK}
            strokeWidth="2.3"
          />
          <ellipse
            cx="22"
            cy="41"
            rx="9"
            ry="8"
            transform="rotate(18 22 41)"
            fill="#ff8a65"
            stroke={INK}
            strokeWidth="2.3"
          />
          <ellipse
            cx="42"
            cy="41"
            rx="9"
            ry="8"
            transform="rotate(-18 42 41)"
            fill="#ff8a65"
            stroke={INK}
            strokeWidth="2.3"
          />
          <circle cx="19" cy="24" r="3.4" fill="#fff59d" />
          <circle cx="45" cy="24" r="3.4" fill="#fff59d" />
          <rect
            x="29.5"
            y="18"
            width="5"
            height="28"
            rx="2.5"
            fill="#5d4037"
            stroke={INK}
            strokeWidth="2"
          />
          <path
            d="M30 18c-2-5-5-7-8-7M34 18c2-5 5-7 8-7"
            fill="none"
            stroke={INK}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )
    case 'cloud':
      return (
        <>
          <path
            d="M18 46h30a10 10 0 0 0 1-19.9A13 13 0 0 0 24 22a11 11 0 0 0-6 24z"
            fill="#e1f5fe"
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="28" cy="35" r="1.7" fill={INK} />
          <circle cx="38" cy="35" r="1.7" fill={INK} />
          <path
            d="M30 39c1.5 1.6 4.5 1.6 6 0"
            fill="none"
            stroke={INK}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )
    case 'rainbow':
      return (
        <>
          <path
            d="M10 44a22 22 0 0 1 44 0"
            fill="none"
            stroke="#e53935"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M15 44a17 17 0 0 1 34 0"
            fill="none"
            stroke="#fb8c00"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M20 44a12 12 0 0 1 24 0"
            fill="none"
            stroke="#fdd835"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <path
            d="M25 44a7 7 0 0 1 14 0"
            fill="none"
            stroke="#43a047"
            strokeWidth="5.5"
            strokeLinecap="round"
          />
          <ellipse cx="14" cy="46" rx="8" ry="5.5" fill="#ffffff" stroke={INK} strokeWidth="2" />
          <ellipse cx="50" cy="46" rx="8" ry="5.5" fill="#ffffff" stroke={INK} strokeWidth="2" />
        </>
      )
    case 'drum':
      return (
        <>
          <rect
            x="14"
            y="24"
            width="36"
            height="24"
            rx="5"
            fill="#e53935"
            stroke={INK}
            strokeWidth="2.4"
          />
          <path
            d="M15 28l9 18 8-18 8 18 9-18"
            fill="none"
            stroke="#fdd835"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <ellipse cx="32" cy="24" rx="18" ry="6" fill="#fff8e1" stroke={INK} strokeWidth="2.4" />
          <line
            x1="16"
            y1="12"
            x2="30"
            y2="23"
            stroke="#8d5524"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <line
            x1="48"
            y1="12"
            x2="34"
            y2="23"
            stroke="#8d5524"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="15" cy="11" r="3" fill="#fdd835" stroke={INK} strokeWidth="1.6" />
          <circle cx="49" cy="11" r="3" fill="#fdd835" stroke={INK} strokeWidth="1.6" />
        </>
      )
    case 'piano':
      return (
        <>
          <rect
            x="8"
            y="18"
            width="48"
            height="30"
            rx="6"
            fill="#8d5524"
            stroke={INK}
            strokeWidth="2.4"
          />
          <rect
            x="12"
            y="23"
            width="8"
            height="21"
            rx="2"
            fill="#ef9a9a"
            stroke={INK}
            strokeWidth="1.6"
          />
          <rect
            x="20"
            y="23"
            width="8"
            height="21"
            rx="2"
            fill="#ffcc80"
            stroke={INK}
            strokeWidth="1.6"
          />
          <rect
            x="28"
            y="23"
            width="8"
            height="21"
            rx="2"
            fill="#fff59d"
            stroke={INK}
            strokeWidth="1.6"
          />
          <rect
            x="36"
            y="23"
            width="8"
            height="21"
            rx="2"
            fill="#a5d6a7"
            stroke={INK}
            strokeWidth="1.6"
          />
          <rect
            x="44"
            y="23"
            width="8"
            height="21"
            rx="2"
            fill="#81d4fa"
            stroke={INK}
            strokeWidth="1.6"
          />
          <rect x="17.5" y="23" width="5" height="12" rx="1.5" fill="#2b221c" />
          <rect x="25.5" y="23" width="5" height="12" rx="1.5" fill="#2b221c" />
          <rect x="41.5" y="23" width="5" height="12" rx="1.5" fill="#2b221c" />
        </>
      )
    case 'heart':
      return (
        <>
          <path
            d="M32 52C21 43 11 35 11 24a11 11 0 0 1 21-4.5A11 11 0 0 1 53 24c0 11-10 19-21 28z"
            fill="#ef5350"
            stroke={INK}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <ellipse
            cx="22"
            cy="23"
            rx="3.2"
            ry="5"
            transform="rotate(-32 22 23)"
            fill="#ffcdd2"
            opacity="0.85"
          />
        </>
      )
    case 'leaf':
      return (
        <>
          <path
            d="M14 48C14 26 28 13 51 12c-1 23-13 37-37 36z"
            fill="#66bb6a"
            stroke={INK}
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <path d="M12 50L44 19" stroke={INK} strokeWidth="2.4" strokeLinecap="round" />
          <path
            d="M24 38l-3-9M32 30l-2-8M27 35l9 2M35 27l7 1"
            fill="none"
            stroke="#2e7d32"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </>
      )
  }
}

export interface StickerArtProps {
  kind: DecorStickerKind
  size?: number
  className?: string
  title?: string
}

/** Crisp 100% inline storybook SVG artwork for any `DecorStickerKind`. */
export function StickerArt({ kind, size = 48, className, title }: StickerArtProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role={title ? 'img' : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {stickerArtwork(kind)}
    </svg>
  )
}
