// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
// The first expressions move the head as well as the eyes, and a screen of eyes has no head. This
// runs the engine's own drawing in Node with the head's movement left out.
const ENGINE = new URL("../../src/engine/", import.meta.url);
const EXTENSIONS = ["actions", "waiting", "failure", "inspect", "love", "random"];
const RESTING = {
  w: 54,
  h: 58,
  rx: 27,
  topY: -36,
  bottomY: 36,
  topAL: 0,
  topAR: 0,
  bottomAL: 0,
  bottomAR: 0,
  scale: 1,
};
/** How long each one is sampled, in ms: past its end, or one turn of a movement that repeats. */
const LENGTHS = {
  idle: 0,
  bored: 4000,
  "waiting-spin": 3320,
  "waiting-wrap": 2520,
  input: 800,
  affirm: 1400,
  success: 2000,
  failure: 2800,
  wary: 3900,
  inspect: 7300,
  angry: 2000,
  refuse: 1850,
  surprise: 1800,
  love: 3200,
  random: 2600,
  sleep: 3400,
  wake: 800,
};

let clock = 0;

class Node {
  attributes = new Map();
  style = {};
  setAttribute(name, value) {
    this.attributes.set(name, String(value));
  }
  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }
  getAnimations() {
    return [];
  }
}

const multiply = (a, b) => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

function matrixOf(text) {
  let matrix = [1, 0, 0, 1, 0, 0];
  for (const [, kind, args] of text.matchAll(/(translate|scale|rotate)\(([^)]+)\)/g)) {
    const v = args.trim().split(/[ ,]+/).map(Number);
    let next = [1, 0, 0, 1, v[0], v[1] || 0];
    if (kind === "scale") next = [v[0], 0, 0, v[1] ?? v[0], 0, 0];
    if (kind === "rotate") {
      const angle = (v[0] * Math.PI) / 180;
      const c = Math.cos(angle);
      const s = Math.sin(angle);
      next = [c, s, -s, c, 0, 0];
      if (v.length === 3)
        next = multiply(multiply([1, 0, 0, 1, v[1], v[2]], next), [1, 0, 0, 1, -v[1], -v[2]]);
    }
    matrix = multiply(matrix, next);
  }
  return matrix;
}

/** A face with everything its drawing reads, and a clock this file moves. */
function faceOf(AvatarElement) {
  const waits = [];
  const face = Object.assign(Object.create(AvatarElement.prototype), {
    _state: "idle",
    _pose: { ...RESTING },
    _fromPose: { ...RESTING },
    _toPose: { ...RESTING },
    _morphStart: 0,
    _morphDuration: 0,
    _morphEase: (t) => t,
    _look: { x: 0, y: 0 },
    _eyeMicro: { lX: 0, lY: 0, rX: 0, rY: 0 },
    _blink: 1,
    _transitionToken: 0,
    _wander: { x: 0, y: 0 },
    _wanderTarget: { x: 0, y: 0 },
    _nextWanderAt: Infinity,
    _pointer: { active: false, lastMove: 0, x: 0, y: 0, influence: 0 },
    _pendingWaits: new Map(),
    _dragJelly: { pullX: 0, pullY: 0, active: false, returning: false },
    _sleeping: false,
    _headMotion: new Node(),
    _resumeFrames() {},
    noteActivity() {},
    dispatchEvent() {},
    getAttribute: () => "full",
    _wait: (ms) => new Promise((resolve) => waits.push({ at: clock + ms, resolve })),
    _cancelPendingWaits() {},
    _animateHead: () => null,
  });
  for (const side of ["left", "right"])
    for (const part of ["Eye", "Base", "InputBase", "Top", "Bottom"])
      face[`_${side}${part}`] = new Node();
  return { face, waits };
}

/** One eye as the device draws it: centre, radii, angle, lid edges and slopes, corner. */
function eyeOf(face, side) {
  const part = (name) => face[`_${side}${name}`];
  const read = (node, key, fallback = 0) => Number(node.getAttribute(key) ?? fallback);
  const base = part("Base");
  const input = part("InputBase");
  const isCursor = read(input, "opacity") > 0;
  const m = matrixOf(part("Eye").getAttribute("transform") || "");
  const sx = Math.hypot(m[0], m[1]);
  const sy = Math.hypot(m[2], m[3]);
  const cx = isCursor ? read(input, "x") + read(input, "width") / 2 : read(base, "cx");
  const cy = isCursor ? read(input, "y") + read(input, "height") / 2 : read(base, "cy");
  let rx = isCursor ? read(input, "width") / 2 : read(base, "rx");
  let ry = isCursor ? read(input, "height") / 2 : read(base, "ry");
  // The typing cursor's blink is the device's own, so it is sampled as if it were always lit.
  if (face._state === "input" && !isCursor) {
    rx = face._pose.w / 2;
    ry = face._pose.h / 2;
  }
  const slope = (node) => {
    const turn = /rotate\(([^ ]+)/.exec(node.getAttribute("transform") || "");
    return (Math.tan((Number(turn?.[1] || 0) * Math.PI) / 180) * sy) / (sx || 1);
  };
  const top = part("Top");
  const bottom = part("Bottom");
  return [
    m[0] * cx + m[2] * cy + m[4] - 40,
    m[1] * cx + m[3] * cy + m[5] - 76,
    rx * sx,
    ry * sy,
    (Math.atan2(m[1], m[0]) * 180) / Math.PI,
    (read(top, "y") + read(top, "height") - cy) * sy,
    (read(bottom, "y") - cy) * sy,
    slope(top),
    slope(bottom),
    face._state === "input" ? 3 * sx : -1,
  ];
}

const settle = async () => {
  for (let turn = 0; turn < 12; turn++) await Promise.resolve();
};

function start(face, action) {
  if (action === "waiting-spin") return face.startWaiting();
  if (action === "waiting-wrap") return face.startWaiting({ variant: "wrap" });
  if (action === "wake") {
    const asleep = { ...RESTING, w: 62, h: 10, rx: 2, topY: -20, bottomY: 20 };
    Object.assign(face, { _state: "sleep", _sleeping: true, _pose: { ...asleep } });
    Object.assign(face, { _fromPose: { ...asleep }, _toPose: { ...asleep } });
  }
  return face.play(action);
}

export async function drawnWithoutHead(actions) {
  Object.defineProperty(globalThis, "performance", {
    value: { now: () => clock },
    configurable: true,
  });
  globalThis.HTMLElement ??= class {};
  const { AvatarElement } = await import(new URL("extension-host.js", ENGINE));
  for (const name of EXTENSIONS) await import(new URL(`${name}.js`, ENGINE));

  const samples = new Map();
  for (const action of actions) {
    clock = 0;
    const { face, waits } = faceOf(AvatarElement);
    start(face, action);
    await settle();
    const frames = [];
    let last = 0;
    for (let t = 0; t <= LENGTHS[action]; t += 10) {
      clock = t;
      face._updateMorph(t);
      face._updateLook(t, t - last);
      last = t;
      for (;;) {
        const due = waits.findIndex((wait) => wait.at <= t);
        if (due < 0) break;
        waits.splice(due, 1)[0].resolve();
        await settle();
      }
      face._updateMorph(t);
      face._draw(t);
      if (t % 20 === 0) frames.push([...eyeOf(face, "left"), ...eyeOf(face, "right")]);
    }
    samples.set(action, frames);
  }
  return samples;
}
