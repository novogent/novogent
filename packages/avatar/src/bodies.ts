import { centreSpan, halfWidth, outline } from "./outline.ts";
import type { AvatarBody } from "./parts.ts";
import { softPolygon } from "./path.ts";

/** Where the other parts sit on a body, measured from its outline. */
export interface Anchors {
  /** The body's top and bottom on the line x = 50. */
  top: number;
  bottom: number;
  /** Headwear's band rests at `y`, where the body is `w` wide on each side. */
  hat: { y: number; w: number };
  /** Eye centres at 50 ± `gap`, drawn at scale `k`; the body is `side` wide on each side there. */
  eyes: { y: number; gap: number; k: number; side: number };
  /** Where a headset's cups and the temples of glasses meet the body's sides. */
  ear: { y: number; x: number };
  /** The collar line neckwear hangs from, and the body's half-width there. */
  neck: { y: number; w: number };
}

interface BodyDrawing {
  d: string;
  hat: number;
  eyes: { y: number; gap: number; k?: number };
  ear: number;
  neck: number;
}

// Every body fills about x 19-81 and y 26-89, leaving room above for hats and at the sides for
// headsets inside the state ring (radius 48 around the centre).
const DRAWINGS: Record<AvatarBody, BodyDrawing> = {
  round: {
    d: "M50 32C65.46 32 78 44.54 78 60C78 75.46 65.46 88 50 88C34.54 88 22 75.46 22 60C22 44.54 34.54 32 50 32Z",
    hat: 40,
    eyes: { y: 58, gap: 10 },
    ear: 57,
    neck: 69,
  },
  squircle: {
    d: "M22 52C22 36 34 30 50 30C66 30 78 36 78 52L78 66C78 81 66 87 50 87C34 87 22 81 22 66Z",
    hat: 37,
    eyes: { y: 55, gap: 10 },
    ear: 55,
    neck: 66,
  },
  bean: {
    d: "M19 53C19 38 31 32 50 32C69 32 81 38 81 53L81 64C81 79 69 86 50 86C31 86 19 79 19 64Z",
    hat: 38,
    eyes: { y: 54, gap: 11 },
    ear: 56,
    neck: 65,
  },
  egg: {
    d: "M50 28C64 28 75 46 75 62C75 77 64 88 50 88C36 88 25 77 25 62C25 46 36 28 50 28Z",
    hat: 38,
    eyes: { y: 58, gap: 9.5 },
    ear: 58,
    neck: 69,
  },
  drop: {
    d: "M50 20C60 33 78 46 78 64C78 79 66 88 50 88C34 88 22 79 22 64C22 46 40 33 50 20Z",
    hat: 39,
    eyes: { y: 61, gap: 10 },
    ear: 60,
    neck: 72,
  },
  bell: {
    d: "M50 30C62 30 68 40 70 52C72 64 80 70 80 77C80 85 66 88 50 88C34 88 20 85 20 77C20 70 28 64 30 52C32 40 38 30 50 30Z",
    hat: 38,
    eyes: { y: 54, gap: 8.5, k: 0.92 },
    ear: 54,
    neck: 65,
  },
  ghost: {
    d: "M22 56C22 38 34 28 50 28C66 28 78 38 78 56L78 82C78 89.5 59.33 89.5 59.33 82C59.33 89.5 40.67 89.5 40.67 82C40.67 89.5 22 89.5 22 82Z",
    hat: 35,
    eyes: { y: 53, gap: 10 },
    ear: 54,
    neck: 64,
  },
  cloud: {
    d: "M33 85C24.5 85 19.4 79 19.4 71C19.4 63 24.5 58 30.5 57C29.6 44 38.1 33 50 33C61.9 33 70.4 44 69.5 57C75.5 58 80.6 63 80.6 71C80.6 79 75.5 85 67 85Z",
    hat: 40,
    eyes: { y: 59, gap: 9.5 },
    ear: 62,
    neck: 70,
  },
  mound: {
    d: "M50 30C58 30 63 36 68 46C73 56 80 68 80 76C80 84 74 87 66 87L34 87C26 87 20 84 20 76C20 68 27 56 32 46C37 36 42 30 50 30Z",
    hat: 39,
    eyes: { y: 60, gap: 9 },
    ear: 59,
    neck: 71,
  },
  capsule: {
    d: "M28 48C28 36 38 26 50 26C62 26 72 36 72 48L72 66C72 78 62 88 50 88C38 88 28 78 28 66Z",
    hat: 33,
    eyes: { y: 52, gap: 9 },
    ear: 52,
    neck: 63,
  },
  dome: {
    d: "M20 66C20 44 33 30 50 30C67 30 80 44 80 66L80 78C80 84 77 87 71 87L29 87C23 87 20 84 20 78Z",
    hat: 38,
    eyes: { y: 57, gap: 10 },
    ear: 58,
    neck: 68,
  },
  hex: {
    d: softPolygon(
      [
        [50, 27],
        [78, 42],
        [78, 72],
        [50, 87],
        [22, 72],
        [22, 42],
      ],
      0.3,
    ),
    hat: 37,
    eyes: { y: 56, gap: 10 },
    ear: 57,
    neck: 67,
  },
};

/** Eyes are drawn a little larger than their unit size so they read at 24 px. */
const EYE_SCALE = 1.12;

const measured = new Map<AvatarBody, { d: string; anchors: Anchors }>();

/** A body's silhouette and the anchors measured on it. */
export function bodyOf(body: AvatarBody): { d: string; anchors: Anchors } {
  const known = measured.get(body);
  if (known) return known;
  const drawing = DRAWINGS[body];
  const points = outline(drawing.d);
  const { top, bottom } = centreSpan(points);
  const k = (drawing.eyes.k ?? 1) * EYE_SCALE;
  const result = {
    d: drawing.d,
    anchors: {
      top,
      bottom,
      hat: { y: drawing.hat, w: halfWidth(points, drawing.hat) },
      eyes: {
        y: drawing.eyes.y,
        gap: drawing.eyes.gap + 0.6,
        k,
        side: halfWidth(points, drawing.eyes.y),
      },
      ear: { y: drawing.ear, x: halfWidth(points, drawing.ear) },
      neck: { y: drawing.neck, w: halfWidth(points, drawing.neck) },
    },
  };
  measured.set(body, result);
  return result;
}
