/** Soft tint keys: the seven note colours of the app (Đô Rê Mi Pha Son La Si). */
export type TintKey = 'do' | 're' | 'mi' | 'pha' | 'son' | 'la' | 'si'

/** One ink part: a stroked path, optionally a solid (ink-filled) shape or a dashed line. */
export type InkPart = string | { d: string; solid?: boolean; dash?: string }

/**
 * Hand-drawn art of one icon on a 24x24 grid.
 * `fills` are drawn first, nudged off the outline like a colouring book; `ink` is the pencil line.
 */
export interface IconArt {
  fills?: ReadonlyArray<readonly [d: string, tint: TintKey]>
  ink: readonly InkPart[]
  /** SVG transform applied to fills and ink together (e.g. a tilted pencil). */
  transform?: string
  /** Simplified drawing used at 28px and below (fewer details); the full art is used above. */
  compact?: Omit<IconArt, 'compact'>
  /** Mirror horizontally (arrows, redo vs undo). */
  flip?: boolean
}

export type IconGroup = 'teacher' | 'student' | 'status' | 'tv' | 'instruments'
export type IconTone = 'ink' | 'on-dark' | 'note'

export interface IconMeta {
  label: string
  keywords: string[]
  group: IconGroup
}
