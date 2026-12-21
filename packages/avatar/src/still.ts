import type { AvatarLook } from "./look.ts";

import { pathOf } from "./geometry.ts";
import { antennaRest, HEAD_INSET, shapeFace, shapeOutline } from "./shapes.ts";

/** The side of the square box every face is drawn in. */
export const AVATAR_BOX = 240;

/** How the eyes of a face that does not move are drawn. */
export type StillEyes = "open" | "happy" | "worried" | "closed";

/** A face at rest as path data, for the many small faces and for the moment before a live one loads. */
export interface StillFace {
  /** The head's outline and the transform that places it. */
  head: string;
  headTransform: string;
  /** Left and right eye, each with the transform that places it. */
  eyes: { d: string; transform: string }[];
  /** Moves and sizes both eyes together, for the shape. */
  eyesTransform: string;
  antenna: { x: number; y: number; r: number } | null;
}

/** Each eye around its own centre; `side` is 1 for the left one, whose outer side is at -x. */
const EYES: Record<StillEyes, (side: 1 | -1) => string> = {
  open: () => "M-27 0A27 29 0 0 1 27 0A27 29 0 0 1 -27 0Z",
  // The engine's happy pose: a circle of 29 with its lower half cut off, corners rounded by 4.
  happy: () => "M-25 0H25Q29 0 28.725 -3.988A29 29 0 0 0 -28.725 -3.988Q-29 0 -25 0Z",
  closed: () => "M-27 6H27A4.5 4.5 0 0 1 27 15H-27A4.5 4.5 0 0 1 -27 6Z",
  // The lid slopes down toward the outside of the face.
  worried: (side) =>
    side === 1 ? "M-27 4L24 -13A27 29 0 0 1 -27 4Z" : "M27 4L-24 -13A27 29 0 0 0 27 4Z",
};

export function stillFace(look: AvatarLook, eyes: StillEyes = "open"): StillFace {
  const { shape, tune, antenna } = look;
  const shown = antenna.shown;
  const outline = shapeOutline(shape, tune, { antenna: shown });
  const { eyeHeight, eyeSize } = shapeFace(shape, tune);
  // The alien's eyes slant while nothing else shapes them.
  const slant = (side: 1 | -1) =>
    shape === "alien" && eyes === "open" ? ` rotate(${-24 * side}) scale(1.06 1.22)` : "";
  return {
    head: pathOf(outline),
    headTransform: `translate(${HEAD_INSET.offset} ${HEAD_INSET.offset}) scale(${HEAD_INSET.scale})`,
    eyes: ([1, -1] as const).map((side) => ({
      d: EYES[eyes](side),
      transform: `translate(${120 - side * 34} 126)${slant(side)}`,
    })),
    eyesTransform: `translate(120 ${126 + eyeHeight}) scale(${eyeSize}) translate(-120 -126)`,
    antenna: shown ? { x: 120, y: antennaRest(outline), r: antenna.size } : null,
  };
}
