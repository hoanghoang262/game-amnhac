import logo128 from '@/shared/assets/brand/logo-128.webp'
import logo256 from '@/shared/assets/brand/logo-256.webp'
import logo640 from '@/shared/assets/brand/logo-640.webp'

const SRC = { 128: logo128, 256: logo256, 640: logo640 } as const

interface LogoProps {
  /** Rendered size in px. */
  size: number
  /** Which bitmap to use (pick the smallest that is still sharp). */
  source?: 128 | 256 | 640
  wobble?: boolean
  className?: string
}

/** Class logo: Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy — Lớp học Âm nhạc. */
export function Logo({ size, source = 128, wobble = false, className = '' }: LogoProps) {
  return (
    <span
      className={`logo-badge ${wobble ? 'logo-wobble' : ''} ${className}`}
      style={{ width: size, height: size }}
    >
      <img
        src={SRC[source]}
        width={size}
        height={size}
        alt="Logo Trường Tiểu học Lê Chân · Giáo viên: Nguyễn Thị Thúy — Lớp học Âm nhạc"
        draggable={false}
      />
      {wobble && <span className="logo-shine" aria-hidden="true" />}
    </span>
  )
}
