/** Art used only by the prototype shells (not imported by the notebook app, so the offline build stays the same size). */
import backdropDusk from './backdrop-dusk.webp'
import backdropMeadow from './backdrop-meadow.webp'
import mascot from './mascot-bird.webp'
import bee from './sticker-bee.webp'
import bell from './sticker-bell.webp'
import bird from './sticker-bird.webp'
import butterfly from './sticker-butterfly.webp'
import cat from './sticker-cat.webp'
import daisy from './sticker-daisy.webp'
import fish from './sticker-fish.webp'
import heart from './sticker-heart.webp'
import rainbow from './sticker-rainbow.webp'
import snail from './sticker-snail.webp'
import star from './sticker-star.webp'
import sun from './sticker-sun.webp'

export const PROTO_ART = {
  backdropDusk,
  backdropMeadow,
  bell,
  daisy,
  heart,
  mascot,
  rainbow,
  star,
  sun,
} as const

/** Animal avatars for students (picture + Vietnamese name). Six clearly different animals; look-alikes (other butterflies) are left out. */
export const ANIMALS = [
  { id: 'meo', name: 'Mèo', src: cat },
  { id: 'ca', name: 'Cá', src: fish },
  { id: 'ong', name: 'Ong', src: bee },
  { id: 'oc', name: 'Ốc sên', src: snail },
  { id: 'chim', name: 'Chim', src: bird },
  { id: 'buom', name: 'Bướm', src: butterfly },
] as const

export type AnimalId = (typeof ANIMALS)[number]['id']
