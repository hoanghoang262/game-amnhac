import type { IconTone, TintKey } from './types'

/** Note colours (Đô Rê Mi Pha Son La Si), used as soft tints under the pencil line. */
export const TINTS: Record<TintKey, string> = {
  do: '#e53935',
  re: '#fb8c00',
  mi: '#fdd835',
  pha: '#43a047',
  son: '#00acc1',
  la: '#1e88e5',
  si: '#8e24aa',
}

export interface ToneStyle {
  stroke: string
  fillOpacity: number
  /** Fixed fill colour; when undefined the tint colour is used. */
  fill?: string
}

export const TONES: Record<IconTone, ToneStyle> = {
  /** Warm dark-brown pencil on light paper, pastel fills. */
  ink: { stroke: '#4a3426', fillOpacity: 0.45 },
  /** Cream pencil for dark or strongly coloured backgrounds; fills become a soft cream wash. */
  'on-dark': { stroke: '#fff3dc', fillOpacity: 0.22, fill: '#fff3dc' },
  /** Fills keep their colour (stronger), ink goes darker for contrast. */
  note: { stroke: '#33200f', fillOpacity: 0.78 },
}

/** Pencil weight at 24px; scales with the icon size. */
export const STROKE_WIDTH = 1.75
/** Colouring-book offset of the fill under the line, in grid units. */
export const FILL_OFFSET = [0.55, 0.65] as const
