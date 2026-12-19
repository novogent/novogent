export { drawAvatar } from "./draw.ts";
export type { AvatarDrawing, Expression, Layer, Shape } from "./drawing.ts";
export {
  markShapes,
  rasterize,
  type Bitmap,
  type RasterLayer,
  type RasterShape,
  type Rgb,
} from "./raster.ts";
export {
  AVATAR_BODIES,
  AVATAR_EYES,
  AVATAR_FACEWEAR,
  AVATAR_HEADWEAR,
  AVATAR_NECKWEAR,
  AVATAR_OPTIONS,
  AVATAR_SLOTS,
  defaultAvatar,
  randomLook,
  sameLook,
  withPart,
  type AvatarBody,
  type AvatarEyes,
  type AvatarFacewear,
  type AvatarHeadwear,
  type AvatarLook,
  type AvatarNeckwear,
  type AvatarParts,
  type AvatarSlot,
} from "./parts.ts";
