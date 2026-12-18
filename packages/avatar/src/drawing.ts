import type { AvatarPaint } from "@novogent/tokens";

/** One filled or stroked path; paints are named here and coloured by `avatarPaints`. */
export interface Shape {
  d: string;
  fill?: AvatarPaint;
  stroke?: AvatarPaint;
  /** Stroke width in the layer's own units. */
  width?: number;
  opacity?: number;
  /** Outlined where the page would swallow the part: a light part on a light page, dark on dark. */
  edge?: boolean;
}

/** Shapes placed together. */
export interface Layer {
  shapes: Shape[];
  /** An SVG transform list, which web and native renderers both take. */
  transform?: string;
  /** Clipped to the body's silhouette: bands, straps and cords that wrap around it. */
  clip?: boolean;
}

/**
 * How the eyes look: a state can override the eye style. `worried` raises the brows' inner ends;
 * `intent` lowers them a little, for a Bot at its work.
 */
export type Expression = "open" | "happy" | "closed" | "worried" | "intent";

/** An avatar ready to draw in a 0 0 100 100 box, from back to front. */
export interface AvatarDrawing {
  /** The body's silhouette, filled with `body` and also the clip of clipped layers. */
  body: string;
  /** Behind the body: what tucks behind it. */
  back: Layer[];
  /** The left and right eye, each blinking about its own centre. */
  eyes: [Shape[], Shape[]];
  /** Above the eyes while worried or intent; they move with the eyes. */
  brows: Shape[];
  /** Over the body and eyes: neckwear, then facewear, then headwear. */
  front: Layer[];
}

/** What one worn part adds. */
export interface Wear {
  back?: Layer[];
  front?: Layer[];
}
