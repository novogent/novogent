// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
import {
  box,
  bull,
  catHead,
  cloud,
  dome,
  fit,
  fitMass,
  flame,
  flattened,
  flower,
  gem,
  ghost,
  helmet,
  mixed,
  octopus,
  pear,
  PLAIN_HEAD,
  regular,
  roundedPolygon,
  scaled,
  shield,
  superellipse,
  topOf,
  upsideDown,
  type Point,
} from "./geometry.ts";

/** Head shapes, in the order the editor offers them. */
export const AVATAR_SHAPES = [
  "original",
  "flower",
  "polygon",
  "pillow",
  "cloud",
  "ghost",
  "bot",
  "fire",
  "cat",
  "water",
  "alien",
  "helmet",
  "retro-bot",
  "shield",
  "gem",
  "bull",
  "octopus",
] as const;
export type AvatarShape = (typeof AVATAR_SHAPES)[number];

/** Everything a shape can be adjusted by; each shape takes the ones `SHAPE_SETTINGS` lists for it. */
export const SHAPE_SETTING_IDS = [
  "petals",
  "sides",
  "roundness",
  "petalSize",
  "puff",
  "height",
  "length",
  "stretch",
  "topSize",
  "sideSize",
  "bottomSize",
  "topWidth",
  "bottomWidth",
  "bottomHeight",
  "waist",
  "gap",
  "spread",
  "hem",
  "arms",
  "armLength",
  "earSize",
  "earGap",
  "earHeight",
  "hornLength",
  "hornWidth",
  "flameHeight",
  "middleTip",
  "sideTips",
  "tipWidth",
  "notch",
  "lean",
  "wall",
  "belly",
  "rounding",
  "corner",
  "softness",
  "rotation",
  "size",
  "eyeHeight",
  "eyeSize",
  "depth",
] as const;
export type ShapeSettingId = (typeof SHAPE_SETTING_IDS)[number];

export interface ShapeSetting {
  id: ShapeSettingId;
  min: number;
  max: number;
  step: number;
}

/** The settings a person changed; every other one keeps the shape's own value. */
export type ShapeTune = Partial<Record<ShapeSettingId, number>>;

const setting = (id: ShapeSettingId, min: number, max: number, step: number): ShapeSetting => ({
  id,
  min,
  max,
  step,
});
const SIZE = setting("size", 160, 230, 1);
const SOFTNESS = setting("softness", 0, 14, 1);
const ROTATION = setting("rotation", 0, 90, 1);
/** The eyes' place and size, and how thick the head is in 3D: every shape has them. */
const FACE = [
  setting("eyeHeight", -24, 24, 1),
  setting("eyeSize", 0.6, 1.3, 0.01),
  setting("depth", 2, 8, 0.5),
];
const BULBS = [
  setting("stretch", 0.75, 1.3, 0.01),
  setting("length", 0.4, 1.2, 0.01),
  setting("topSize", 0.4, 1.3, 0.01),
  setting("bottomSize", 0.8, 1.4, 0.01),
  setting("waist", 0, 0.6, 0.01),
  SOFTNESS,
  SIZE,
  ...FACE,
];

/** What each shape can be adjusted by, in the order the editor shows it. */
export const SHAPE_SETTINGS: Record<AvatarShape, readonly ShapeSetting[]> = {
  original: [setting("roundness", 0, 100, 1), SIZE, ...FACE],
  flower: [
    setting("petals", 4, 8, 1),
    setting("petalSize", 0.25, 0.6, 0.01),
    SOFTNESS,
    ROTATION,
    SIZE,
    ...FACE,
  ],
  polygon: [
    setting("sides", 3, 6, 1),
    setting("rounding", 4, 60, 1),
    setting("corner", 0, 100, 1),
    ROTATION,
    SIZE,
    ...FACE,
  ],
  pillow: [setting("puff", 0.1, 0.45, 0.01), SOFTNESS, ROTATION, SIZE, ...FACE],
  cloud: [
    setting("topSize", 0.6, 1.4, 0.01),
    setting("sideSize", 0.8, 1.4, 0.01),
    setting("spread", 0.5, 1.3, 0.01),
    SOFTNESS,
    SIZE,
    ...FACE,
  ],
  ghost: [
    setting("length", 0.6, 1.3, 0.01),
    setting("hem", 0.5, 1.2, 0.01),
    SOFTNESS,
    SIZE,
    ...FACE,
  ],
  bot: [
    setting("height", 0.45, 1, 0.01),
    setting("rounding", 10, 100, 1),
    setting("corner", 0, 100, 1),
    SIZE,
    ...FACE,
  ],
  fire: [
    setting("flameHeight", 0.3, 1.2, 0.01),
    setting("middleTip", 0.5, 1.4, 0.01),
    setting("sideTips", 0.5, 1.6, 0.01),
    setting("tipWidth", 0.4, 1.1, 0.01),
    setting("spread", 0.6, 1.3, 0.01),
    setting("notch", 0, 0.25, 0.01),
    setting("lean", 0, 3, 0.1),
    SOFTNESS,
    SIZE,
    ...FACE,
  ],
  cat: [
    setting("earSize", 0.3, 1.1, 0.01),
    setting("earGap", 0.3, 0.75, 0.01),
    setting("earHeight", -0.2, 0.7, 0.01),
    setting("topWidth", 0.5, 1, 0.01),
    setting("bottomWidth", 0.4, 1, 0.01),
    setting("waist", -0.3, 0.5, 0.01),
    setting("rounding", 10, 70, 1),
    setting("corner", 0, 100, 1),
    SOFTNESS,
    SIZE,
    ...FACE,
  ],
  water: BULBS,
  alien: BULBS,
  helmet: [
    setting("topSize", 0.8, 1.5, 0.01),
    setting("bottomWidth", 0.6, 1.2, 0.01),
    setting("bottomHeight", 0.3, 1, 0.01),
    setting("gap", 0.2, 1, 0.01),
    setting("waist", 0, 0.8, 0.01),
    SOFTNESS,
    SIZE,
    ...FACE,
  ],
  "retro-bot": [
    setting("wall", 0.1, 1, 0.01),
    setting("belly", 0, 0.4, 0.01),
    SOFTNESS,
    SIZE,
    ...FACE,
  ],
  shield: [
    setting("topWidth", 0.9, 1.15, 0.01),
    setting("bottomWidth", 0.75, 1.1, 0.01),
    setting("length", 0.8, 1.2, 0.01),
    setting("softness", 3, 10, 1),
    SIZE,
    ...FACE,
  ],
  gem: [
    setting("topWidth", 0.4, 0.8, 0.01),
    setting("height", 0.5, 0.9, 0.01),
    setting("rounding", 10, 60, 1),
    SIZE,
    ...FACE,
  ],
  bull: [
    setting("hornLength", 0.75, 1.3, 0.01),
    setting("hornWidth", 0.7, 1.4, 0.01),
    setting("bottomWidth", 0.8, 1.1, 0.01),
    setting("softness", 1, 5, 1),
    SIZE,
    ...FACE,
  ],
  octopus: [
    setting("arms", 4, 7, 1),
    setting("armLength", 0.85, 1.2, 0.01),
    setting("topSize", 0.92, 1.2, 0.01),
    setting("spread", 0.85, 1.15, 0.01),
    setting("softness", 1, 5, 1),
    SIZE,
    ...FACE,
  ],
};

const PRESETS = {
  original: { roundness: 50, size: 200, depth: 2 },
  flower: { petals: 5, petalSize: 0.42, softness: 5, rotation: 0, size: 207, depth: 5 },
  polygon: { sides: 6, rounding: 40, corner: 100, rotation: 30, size: 200, depth: 5 },
  pillow: { puff: 0.27, softness: 3, rotation: 45, size: 192, depth: 2 },
  cloud: {
    topSize: 0.95,
    sideSize: 1.12,
    spread: 0.83,
    softness: 1,
    size: 214,
    eyeHeight: 10,
    depth: 5,
  },
  ghost: { length: 0.92, hem: 0.93, softness: 3, size: 198, eyeHeight: -6, depth: 3 },
  bot: { height: 0.62, rounding: 100, corner: 0, size: 222, eyeHeight: -5, depth: 5 },
  fire: {
    flameHeight: 0.7,
    middleTip: 0.89,
    sideTips: 1.24,
    tipWidth: 0.6,
    spread: 0.96,
    notch: 0.07,
    lean: 1.4,
    softness: 7,
    size: 221,
    eyeHeight: 19,
    depth: 3,
  },
  cat: {
    earSize: 0.66,
    earGap: 0.55,
    earHeight: 0.17,
    topWidth: 0.73,
    bottomWidth: 0.63,
    waist: 0.14,
    rounding: 56,
    corner: 55,
    softness: 2,
    size: 206,
    eyeHeight: 6,
    depth: 3,
  },
  water: {
    stretch: 1,
    length: 0.82,
    topSize: 0.86,
    bottomSize: 1.2,
    waist: 0.09,
    softness: 9,
    size: 200,
    eyeHeight: 7,
    eyeSize: 0.9,
    depth: 3,
  },
  alien: {
    stretch: 0.98,
    length: 0.7,
    topSize: 0.62,
    bottomSize: 1,
    waist: 0,
    softness: 10,
    size: 195,
    eyeHeight: -1,
    eyeSize: 1.08,
    depth: 5,
  },
  helmet: {
    topSize: 1.24,
    bottomWidth: 0.91,
    bottomHeight: 0.6,
    gap: 0.52,
    waist: 0.1,
    softness: 3,
    size: 216,
    eyeHeight: 1,
    depth: 3,
  },
  "retro-bot": { wall: 0.53, belly: 0.17, softness: 5, size: 202, eyeHeight: -1, depth: 3 },
  shield: {
    topWidth: 1,
    bottomWidth: 1,
    length: 1,
    softness: 5,
    size: 216,
    eyeHeight: -10,
    eyeSize: 0.9,
    depth: 4,
  },
  gem: { topWidth: 0.58, height: 0.8, rounding: 24, size: 224, eyeHeight: -16, depth: 5 },
  bull: {
    hornLength: 1,
    hornWidth: 1,
    bottomWidth: 1,
    softness: 3,
    size: 228,
    eyeHeight: 2,
    eyeSize: 0.84,
    depth: 3,
  },
  octopus: {
    arms: 5,
    armLength: 1,
    topSize: 1,
    spread: 1,
    softness: 2,
    size: 218,
    eyeHeight: -20,
    eyeSize: 0.9,
    depth: 4,
  },
} satisfies Record<AvatarShape, ShapeTune>;

/** A flower keeps its look at every petal count, and a polygon at every side count. */
const PETAL_PRESETS: Record<number, ShapeTune> = {
  4: { petalSize: 0.45, softness: 8, size: 210 },
  6: { petalSize: 0.38 },
  7: { petalSize: 0.38, softness: 3 },
  8: { petalSize: 0.38, softness: 1 },
};
const SIDE_PRESETS: Record<number, ShapeTune> = {
  3: { rounding: 38, corner: 11, rotation: 0, eyeHeight: 7, eyeSize: 0.96, depth: 4 },
  4: { rounding: 48, rotation: 0, size: 210 },
  5: { corner: 60, rotation: 0, size: 206, eyeHeight: 4 },
};

/** The shape's own values: what each slider starts from and what a reset returns to. */
export function shapeDefaults(shape: AvatarShape, tune: ShapeTune = {}): ShapeTune {
  const base: ShapeTune = { eyeHeight: 0, eyeSize: 1, ...PRESETS[shape] };
  if (shape === "flower") return { ...base, ...PETAL_PRESETS[tune.petals ?? 5] };
  if (shape === "polygon") return { ...base, ...SIDE_PRESETS[tune.sides ?? 6] };
  return base;
}

/** The changes that fit the shape: its own settings, inside their ranges, that differ from its own. */
export function fittingTune(shape: AvatarShape, tune: ShapeTune): ShapeTune {
  const kept: ShapeTune = {};
  for (const { id, min, max } of SHAPE_SETTINGS[shape]) {
    const value = tune[id];
    if (value !== undefined) kept[id] = Math.max(min, Math.min(max, value));
  }
  const own = shapeDefaults(shape, kept);
  const base: ShapeTune = PRESETS[shape];
  for (const { id } of SHAPE_SETTINGS[shape]) {
    const same = id === "petals" || id === "sides" ? base[id] : own[id];
    if (kept[id] === same) delete kept[id];
  }
  return kept;
}

const resolved = (shape: AvatarShape, tune: ShapeTune) => {
  const values = { ...shapeDefaults(shape, tune), ...tune };
  return (id: ShapeSettingId) => values[id] ?? 0;
};

/** The plain head: squarer below 50, rounder above it, and smaller as it gets squarer. */
function original(roundness: number, size: number, antenna: boolean): Point[] {
  const head = antenna ? flattened(PLAIN_HEAD) : [...PLAIN_HEAD];
  const away = Math.abs(roundness - 50) / 50;
  const shaped = mixed(head, superellipse(head, roundness < 50 ? 10 : 2.2), away);
  return scaled(shaped, (1 - Math.max(0, 50 - roundness) / 500) * (size / 200));
}

/**
 * The head's outline, in the 240 box. `antenna` leaves room above the head for the ball, and
 * `gaze` (-1 to 1) bends the flame's tips as the eyes move.
 */
export function shapeOutline(
  shape: AvatarShape,
  tune: ShapeTune = {},
  { antenna = false, gaze = 0 }: { antenna?: boolean; gaze?: number } = {},
): Point[] {
  const outline = drawnOutline(shape, tune, antenna, gaze);
  return antenna ? underAntenna(outline) : outline;
}

// The plain head's top under the ball; every head that wears the antenna comes down at least to it.
const ANTENNA_TOP = topOf(flattened(PLAIN_HEAD));

// The top of a head where the ball hangs over it: between ears and horns, not on them.
const middleTop = (outline: readonly Point[]) => {
  const middle = outline.filter((point) => Math.abs(point.x - 120) < 8);
  return topOf(middle.length ? middle : outline);
};

// A head that reaches higher brings its top down and keeps its bottom, squeezed most near the top
// and hardly at the eyes, so the ball rests where it does on the plain head and stays in the box.
function underAntenna(outline: Point[]): Point[] {
  const top = middleTop(outline),
    drop = ANTENNA_TOP - top;
  if (drop <= 0) return outline;
  const bottom = Math.max(...outline.map((point) => point.y));
  return outline.map((point) => ({
    x: point.x,
    y: point.y + drop * ((bottom - point.y) / (bottom - top)) ** 2,
  }));
}

function drawnOutline(
  shape: AvatarShape,
  tune: ShapeTune,
  antenna: boolean,
  gaze: number,
): Point[] {
  const p = resolved(shape, tune);
  const size = p("size");
  switch (shape) {
    case "original":
      return original(p("roundness"), size, antenna);
    case "flower":
      return fitMass(flower(p("petals"), p("petalSize"), p("softness"), p("rotation")), size);
    case "polygon":
      return fit(
        roundedPolygon(regular(p("sides"), p("rotation")), p("rounding"), p("corner")),
        size,
        { dy: p("sides") === 3 ? 2 : 0 },
      );
    case "pillow":
      return fit(flower(4, p("puff"), p("softness"), p("rotation")), size);
    case "cloud":
      return fit(cloud(p("topSize"), p("sideSize"), p("spread"), p("softness")), size);
    case "ghost":
      return fit(ghost(p("length"), p("hem"), p("softness")), size);
    case "bot": {
      const height = 100 * p("height");
      return fit(
        roundedPolygon(box(100, height), (height * p("rounding")) / 100, p("corner")),
        size,
      );
    }
    case "fire": {
      const still = { width: p("tipWidth"), softness: p("softness") };
      return fit(
        flame({
          ...still,
          middle: p("middleTip") * p("flameHeight"),
          sides: p("sideTips") * p("flameHeight"),
          lean: gaze * p("lean"),
          spread: p("spread"),
          notch: p("notch"),
        }),
        size,
        // The tallest flame's frame, so the face keeps its place while the tips change.
        { like: flame({ ...still, middle: 1.18, sides: 1.36 }) },
      );
    }
    case "cat":
      return fit(
        catHead({
          topWidth: p("topWidth"),
          bottomWidth: p("bottomWidth"),
          waist: p("waist"),
          rounding: p("rounding"),
          corner: p("corner"),
          earGap: p("earGap"),
          earSize: p("earSize"),
          earHeight: p("earHeight"),
          softness: p("softness"),
        }),
        size,
      );
    case "water":
    case "alien": {
      const bulbs = pear({
        length: p("length"),
        topSize: p("topSize"),
        bottomSize: p("bottomSize"),
        waist: p("waist"),
        softness: p("softness"),
      });
      return fit(scaled(shape === "alien" ? upsideDown(bulbs) : bulbs, 1, p("stretch")), size);
    }
    case "helmet":
      return fit(
        helmet({
          topSize: p("topSize"),
          bottomWidth: p("bottomWidth"),
          bottomHeight: p("bottomHeight"),
          gap: p("gap"),
          waist: p("waist"),
          softness: p("softness"),
        }),
        size,
      );
    case "retro-bot":
      return fit(dome(p("wall"), p("belly"), p("softness")), size);
    case "shield":
      return fit(
        shield({
          topWidth: p("topWidth"),
          bottomWidth: p("bottomWidth"),
          length: p("length"),
          softness: p("softness"),
        }),
        size,
      );
    case "gem":
      return fit(
        gem({ topWidth: p("topWidth"), height: p("height"), rounding: p("rounding") }),
        size,
      );
    case "bull":
      return fit(
        bull({
          hornLength: p("hornLength"),
          hornWidth: p("hornWidth"),
          bottomWidth: p("bottomWidth"),
          softness: p("softness"),
        }),
        size,
      );
    case "octopus":
      return fit(
        octopus({
          arms: p("arms"),
          armLength: p("armLength"),
          topSize: p("topSize"),
          spread: p("spread"),
          softness: p("softness"),
        }),
        size,
      );
  }
}

/** Where the eyes sit, how big they are and how thick the head is in 3D. */
export function shapeFace(shape: AvatarShape, tune: ShapeTune = {}) {
  const p = resolved(shape, tune);
  return { eyeHeight: p("eyeHeight"), eyeSize: p("eyeSize"), depth: p("depth") };
}

/** How far the head is drawn inside its box: the outline at 94 %, centred. */
export const HEAD_INSET = { offset: 7.2, scale: 0.94 } as const;

/** The antenna ball's resting place over a head: just above its top, on the plain head at 12. */
export function antennaRest(outline: readonly Point[]): number {
  return HEAD_INSET.offset + HEAD_INSET.scale * middleTop(outline) - 23.4;
}
