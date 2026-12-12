import { useMemo } from 'react'
import { encodeQr } from '@/shared/lib/qr'

interface QrCodeProps {
  /** What the code opens (UTF-8, up to 213 bytes). */
  text: string
  /** Pixels, or any CSS length (`2.6cm` for print). */
  size?: number | string
  label?: string
}

/** A real, scannable QR code as one SVG path (error correction M, quiet zone of 4 modules, black on white). */
export function QrCode({ text, size = 120, label = 'Mã QR' }: QrCodeProps) {
  const { path, n } = useMemo(() => {
    const m = encodeQr(text)
    const parts: string[] = []
    m.forEach((row, y) => {
      let x = 0
      while (x < row.length) {
        if (!row[x]) {
          x++
          continue
        }
        const start = x
        while (x < row.length && row[x]) x++
        parts.push(`M${start} ${y}h${x - start}v1h-${x - start}z`)
      }
    })
    return { path: parts.join(''), n: m.length }
  }, [text])
  const q = 4
  return (
    <svg
      className="qr-code"
      width={size}
      height={size}
      viewBox={`${-q} ${-q} ${n + 2 * q} ${n + 2 * q}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
    >
      <rect x={-q} y={-q} width={n + 2 * q} height={n + 2 * q} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  )
}
