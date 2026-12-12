/** Watercolour raster art (Gemini-generated, see art/README.md). Imported so the single-file build inlines it. */
import backdrop from './backdrop-meadow.webp'
import cornerBl from './flower-corner-bl.webp'
import cornerBr from './flower-corner-br.webp'
import cornerTl from './flower-corner-tl.webp'
import cornerTr from './flower-corner-tr.webp'
import badge from './mascot-badge-idle.webp'
import mascot from './mascot-bird.webp'
import paper from './page-paper.webp'
import notes from './sticker-notes.webp'
import wand from './sticker-wand.webp'
import wood from './texture-wood.webp'

export const ART = {
  notes,
  wand,
  backdrop,
  paper,
  wood,
  mascot,
  badge,
  corners: { tl: cornerTl, tr: cornerTr, bl: cornerBl, br: cornerBr },
} as const

/** Expose as CSS variables so stylesheets can use them (Vite would also inline url() directly). */
export function applyArtVars(): void {
  const s = document.documentElement.style
  s.setProperty('--art-backdrop', `url(${backdrop})`)
  s.setProperty('--art-paper', `url(${paper})`)
  s.setProperty('--art-wood', `url(${wood})`)
}
