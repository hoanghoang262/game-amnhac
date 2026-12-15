/** Watercolour raster art (Gemini-generated, see art/README.md). Imported so the single-file build inlines it. */

import stickerBee from '../proto/sticker-bee.webp'
import backdropDusk from './backdrop-dusk.webp'
import backdrop from './backdrop-meadow.webp'
import cornerBl from './flower-corner-bl.webp'
import cornerBr from './flower-corner-br.webp'
import cornerTl from './flower-corner-tl.webp'
import cornerTr from './flower-corner-tr.webp'
import { HAND_SIGN_STICKER_URIS } from './handSigns'
import badge from './mascot-badge-idle.webp'
import mascot from './mascot-bird.webp'
import paper from './page-paper.webp'
import stickerBell from './sticker-bell.webp'
import stickerBird from './sticker-bird.webp'
import stickerButterfly from './sticker-butterfly.webp'
import stickerCloud from './sticker-cloud.webp'
import stickerDaisy from './sticker-daisy.webp'
import stickerHeart from './sticker-heart.webp'
import notes from './sticker-notes.webp'
import stickerPoppy from './sticker-poppy.webp'
import stickerRainbow from './sticker-rainbow.webp'
import stickerStar from './sticker-star.webp'
import stickerSun from './sticker-sun.webp'
import wand from './sticker-wand.webp'
import wood from './texture-wood.webp'
import v9Meadow from './v9-enchanted-meadow.webp'
import v9FestivalStage from './v9-festival-stage.webp'
import v9FloralFrame from './v9-floral-paper-frame.webp'
import v10CoverFestival from './v10-cover-festival.webp'
import v10CoverMeadow from './v10-cover-meadow.webp'
import v10CoverOcean from './v10-cover-ocean.webp'
import v10CoverStars from './v10-cover-stars.webp'
import v10HomeHero from './v10-home-hero.webp'
import v10MascotNote from './v10-mascot-note.webp'
import v10MeadowFooter from './v10-meadow-footer.webp'
import v17GardenLeft from './v17-garden-left.webp'
import v17GardenRight from './v17-garden-right.webp'

export const ART = {
  notes,
  wand,
  backdrop,
  backdropDusk,
  v9Meadow,
  v9FestivalStage,
  v9FloralFrame,
  v10HomeHero,
  v10MascotNote,
  v10MeadowFooter,
  v17GardenLeft,
  v17GardenRight,
  v10Covers: {
    meadow: v10CoverMeadow,
    festival: v10CoverFestival,
    ocean: v10CoverOcean,
    stars: v10CoverStars,
  },
  paper,
  wood,
  mascot,
  badge,
  corners: { tl: cornerTl, tr: cornerTr, bl: cornerBl, br: cornerBr },
  stickers: {
    note: notes,
    flower: stickerDaisy,
    sun: stickerSun,
    star: stickerStar,
    bird: stickerBird,
    bee: stickerBee,
    butterfly: stickerButterfly,
    cloud: stickerCloud,
    rainbow: stickerRainbow,
    drum: stickerBell,
    piano: wand,
    heart: stickerHeart,
    leaf: stickerPoppy,
    ...HAND_SIGN_STICKER_URIS,
  },
} as const

export {
  HAND_SIGN_STICKER_URIS,
  type HandSignStickerKind,
  KODALY_HAND_SPECS,
  type KodalyHandSpec,
  kodalyHandForMidi,
  type SolfegeStepIndex,
} from './handSigns'

/** Expose as CSS variables so stylesheets can use them (Vite would also inline url() directly). */
export function applyArtVars(): void {
  const s = document.documentElement.style
  s.setProperty('--art-backdrop', `url(${backdrop})`)
  s.setProperty('--art-backdrop-dusk', `url(${backdropDusk})`)
  s.setProperty('--art-v9-meadow', `url(${v9Meadow})`)
  s.setProperty('--art-v9-festival-stage', `url(${v9FestivalStage})`)
  s.setProperty('--art-v9-floral-frame', `url(${v9FloralFrame})`)
  s.setProperty('--art-v10-home-hero', `url(${v10HomeHero})`)
  s.setProperty('--art-v10-mascot-note', `url(${v10MascotNote})`)
  s.setProperty('--art-paper', `url(${paper})`)
  s.setProperty('--art-wood', `url(${wood})`)
}
