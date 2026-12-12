import { COLOR_IDS, type ColorId } from '@vonhac/contracts'
import { ANIMALS, type AnimalId } from '@/shared/assets/proto'

/** Ring index 0..6 of a roster colour id (same order as `--avatar-ring-N`). */
export const tintOf = (color: ColorId): number => Math.max(0, COLOR_IDS.indexOf(color))

interface AvatarProps {
  animal: AnimalId
  /** 0..6: ring colour (`--avatar-ring-N`); animal + ring is unique inside a class. */
  tint?: number
  size?: number
  caption?: boolean
}

/** Student avatar: an animal picture in a coloured ring. Decorative; the child's name is always written next to it. */
export function Avatar({ animal, tint = 0, size = 36, caption }: AvatarProps) {
  const a = ANIMALS.find((x) => x.id === animal) ?? ANIMALS[0]
  return (
    <span
      className="sh-avatar"
      data-look={`${animal}-${tint}`}
      style={
        { '--sz': `${size}px`, '--ring': `var(--avatar-ring-${tint % 7})` } as React.CSSProperties
      }
    >
      <img src={a.src} alt="" width={size} height={size} draggable={false} />
      {caption && <span className="sh-avatar-cap">{a.name}</span>}
    </span>
  )
}
