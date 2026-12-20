// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
// setHeadShape(name, tune) changes the head's outline and everything that depends on it: where
// the eyes sit, where the antenna rests and how thick the head is in 3D.
import { AvatarElement, registerAvatarExtension } from "./extension-host.js";
import { antennaShown } from "./antenna.js";
import { clamp, setAttribute } from "./shared.js";
import { antennaRest, AVATAR_SHAPES, shapeFace, shapeOutline } from "../shapes.ts";

const proto = AvatarElement.prototype;
const NS = "http://www.w3.org/2000/svg";

/** One group around both eyes, which a shape moves and scales; the eyes' own moves stay apart. */
function eyeFrame(root) {
  let frame = root.getElementById("shapeEyes");
  if (!frame) {
    const left = root.getElementById("leftEye");
    frame = document.createElementNS(NS, "g");
    frame.id = "shapeEyes";
    left.before(frame);
    frame.append(left, root.getElementById("rightEye"));
  }
  return frame;
}

// ---------- the alien's slanted eyes ----------
// Expressions are made for plain eyes: they take the slant away at once, and it eases back after
// half a second of calm. A blink keeps it. One group inside each eye holds it.
const CALM_MS = 500;

const inExpression = (face) =>
  Boolean(
    face._expressionLock ||
    (face._state && face._state !== "idle") ||
    face._sleeping ||
    face._waitingFx ||
    face._voiceFx ||
    face._voiceShown ||
    face._randomFx ||
    face._loveFx ||
    face._inspectFx ||
    face._failureFx,
  );

function drawSlant(face) {
  const root = face.shadowRoot,
    slant = face._slant ?? 0,
    slanted = slant > 0.001;
  for (const [side, sign] of [
    ["left", 1],
    ["right", -1],
  ]) {
    let inner = root.getElementById(`${side}EyeStyle`);
    if (!inner) {
      if (!slanted) continue;
      const eye = root.getElementById(`${side}Eye`);
      inner = document.createElementNS(NS, "g");
      inner.id = `${side}EyeStyle`;
      inner.append(...eye.childNodes);
      eye.append(inner);
    }
    if (slanted)
      setAttribute(
        inner,
        "transform",
        `rotate(${(-24 * sign * slant).toFixed(2)}) scale(${(1 + 0.06 * slant).toFixed(4)} ${(1 + 0.22 * slant).toFixed(4)})`,
      );
    else inner.removeAttribute("transform");
  }
  // The lids wait just outside each eye and would tilt into the other one, so they are clipped
  // to the eye itself while it is slanted.
  const clip = root.querySelector("#eyeMaskClip rect");
  for (const [name, value] of Object.entries(
    slanted
      ? { x: -31, y: -34, width: 62, height: 68 }
      : { x: -40, y: -54, width: 80, height: 108 },
  )) {
    setAttribute(clip, name, String(value));
  }
}

function stepSlant(face, now) {
  if (face._shape?.name !== "alien") return;
  const slant = face._slant ?? 0;
  if (inExpression(face)) {
    face._calmSince = 0;
    if (slant === 0) return;
    face._slant = 0;
  } else {
    face._calmSince ||= now;
    if (slant >= 1 || now - face._calmSince < CALM_MS) return;
    face._slant = slant > 0.995 ? 1 : slant + (1 - slant) * 0.19;
  }
  drawSlant(face);
}

/** Keeps the eyes plain: the hidden copy the 3D head is painted from. */
proto._showPlainEyes = function () {
  this._slant = 0;
  this._calmSince = Infinity;
  drawSlant(this);
};

// ---------- the flame ----------
// Its tips trail behind the gaze: looking right bends them a little to the left.
function stepFlame(face) {
  if (face._shape?.name !== "fire") return;
  const target = clamp(-(face._look?.x || 0) / 36, -1, 1);
  const bend = (face._flameBend ?? 0) + (target - (face._flameBend ?? 0)) * 0.33;
  face._flameBend = bend;
  if (Math.abs(bend - (face._flameShown ?? 0)) < 0.004) return;
  face._flameShown = bend;
  setOutline(face, shapeOutline("fire", face._shape.tune, { gaze: bend }));
}

function setOutline(face, points) {
  face._baseHeadPoints = points;
  face._baseHeadPathD = face._pointsToPath(points);
  if (face._dragJelly?.active || face._dragJelly?.returning) face._applyHeadDeform();
  else setAttribute(face._headShape, "d", face._baseHeadPathD);
}

/** Draws the current shape again; also runs when the antenna is turned on or off. */
proto._applyHeadShape = function () {
  const { name, tune } = (this._shape ??= { name: "original", tune: {} });
  const before = this._baseHeadPathD;
  const points = shapeOutline(name, tune, { antenna: antennaShown(this) });
  const { eyeHeight, eyeSize, depth } = shapeFace(name, tune);
  this._flameBend = this._flameShown = 0;
  setOutline(this, points);
  const frame = eyeFrame(this.shadowRoot);
  if (eyeHeight || eyeSize !== 1)
    setAttribute(
      frame,
      "transform",
      `translate(120 ${126 + eyeHeight}) scale(${eyeSize}) translate(-120 -126)`,
    );
  else frame.removeAttribute("transform");
  this._antennaLift = antennaRest(name, points) - 12;
  this._headDepth = depth;
  this._slant = name === "alien" && this._calmSince !== Infinity ? 1 : 0;
  drawSlant(this);
  // The 3D head is built again when this changes.
  this._shapeVersion = (this._shapeVersion || 0) + 1;
  // A skin paints its highlights for the outline it was put on.
  const skin = this._skinShown;
  if (skin && before !== this._baseHeadPathD) {
    this.setSkin(null);
    this.setSkin(skin);
  }
  this._skinShapeChanged?.();
  this._resumeFrames?.();
};

/** `tune` holds the shape's adjusted settings; the ones it leaves out keep the shape's own values. */
proto.setHeadShape = function (name = "original", tune = {}) {
  const shape =
    String(name ?? "")
      .trim()
      .toLowerCase() || "original";
  if (!AVATAR_SHAPES.includes(shape))
    throw new Error(`Unknown avatar head shape: ${name}. Use one of ${AVATAR_SHAPES.join(", ")}.`);
  this._shape = { name: shape, tune: { ...tune } };
  this._applyHeadShape();
  return this;
};

proto.getHeadShape = function () {
  return this._shape?.name ?? "original";
};

// An unknown name in markup warns and keeps the plain head, so it never breaks the page.
proto._applyHeadShapeAttribute = function () {
  const value = this.getAttribute("head-shape");
  this._headShapeAttributeApplied = value;
  const shape =
    String(value ?? "")
      .trim()
      .toLowerCase() || "original";
  if (!AVATAR_SHAPES.includes(shape))
    console.warn(`avatar: unknown head shape "${value}". Use one of ${AVATAR_SHAPES.join(", ")}.`);
  this.setHeadShape(AVATAR_SHAPES.includes(shape) ? shape : "original");
};

registerAvatarExtension({
  name: "head-shape",
  draw(now) {
    stepSlant(this, now);
    stepFlame(this);
  },
});
