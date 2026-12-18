import { bodyOf } from "./bodies.ts";
import type { AvatarDrawing, Expression, Layer, Wear } from "./drawing.ts";
import { browShape, eyeShapes } from "./eyes.ts";
import type { AvatarParts } from "./parts.ts";
import { facewear, headwear, neckwear } from "./wear.ts";

const drawn = new Map<string, AvatarDrawing>();
const KEPT = 256;

/**
 * An avatar's parts placed on its body, ready for any renderer: the body's anchors decide where
 * each part sits and how large it is, so every part fits every body.
 */
export function drawAvatar(parts: AvatarParts, expression: Expression = "open"): AvatarDrawing {
  const key = `${parts.body}/${parts.eyes}/${parts.head}/${parts.face}/${parts.neck}/${expression}`;
  const known = drawn.get(key);
  if (known) return known;

  const { d, anchors } = bodyOf(parts.body);
  const worn: Wear[] = [
    parts.neck ? neckwear(parts.neck, anchors) : {},
    parts.face ? facewear(parts.face, anchors) : {},
    parts.head ? headwear(parts.head, anchors) : {},
  ];
  const { y, gap, k } = anchors.eyes;
  const drawing: AvatarDrawing = {
    body: d,
    back: worn.flatMap((wear): Layer[] => wear.back ?? []),
    eyes: [
      eyeShapes(parts.eyes, expression, 50 - gap, y, k, 1),
      eyeShapes(parts.eyes, expression, 50 + gap, y, k, -1),
    ],
    brows:
      expression === "worried" || expression === "intent"
        ? [browShape(expression, 50 - gap, y, k, 1), browShape(expression, 50 + gap, y, k, -1)]
        : [],
    front: worn.flatMap((wear): Layer[] => wear.front ?? []),
  };
  if (drawn.size >= KEPT) {
    const oldest = drawn.keys().next().value;
    if (oldest !== undefined) drawn.delete(oldest);
  }
  drawn.set(key, drawing);
  return drawing;
}
