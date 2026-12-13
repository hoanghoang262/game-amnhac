export { DecorLayer, type DecorLayerProps } from './DecorLayer'
export { DecorPalette, type DecorPaletteProps } from './DecorPalette'
export {
  clampPoint,
  clampUnit,
  hitTestStroke,
  makeDecorId,
  simplifyStrokePoints,
  strokePointsToPath,
} from './geometry'
export {
  STICKER_CATALOG,
  StickerArt,
  type StickerArtProps,
  type StickerCatalogItem,
} from './stickers'
export {
  BRUSH_WIDTHS,
  DECOR_THEME_CARDS,
  type DecorMode,
  type DecorToolState,
  getDecorTool,
  resetDecorTool,
  setDecorTool,
  subscribeDecorTool,
  useDecorTool,
  WATERCOLOR_SWATCHES,
} from './store'
