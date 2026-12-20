// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
import { AvatarElement, registerAvatarExtension } from "./extension-host.js";
import { defineSettings } from "./settings.js";
import { emitFaceState, lerp, smooth } from "./shared.js";

const proto = AvatarElement.prototype;

// How far the lids close, how far the eyes scan, and how long each step lasts in ms.
const inspectSettings = defineSettings("inspect", {
  aperture: [16, 6, 40],
  scanOffset: [16, 0, 24],
  prepPause: [120, 0, 2400],
  close: [220, 40, 2400],
  holdClosed: [880, 0, 2400],
  down1: [400, 40, 2400],
  holdDown1: [560, 0, 2400],
  up1: [160, 40, 2400],
  holdUp1: [580, 0, 2400],
  center1: [140, 40, 2400],
  holdCenter: [760, 0, 2400],
  down2: [140, 40, 2400],
  holdDown2: [620, 0, 2400],
  up2: [180, 40, 2400],
  holdUp2: [620, 0, 2400],
  center2: [100, 40, 2400],
  holdAfter: [940, 0, 2400],
  open: [260, 40, 2400],
});

function makeTimeline(config) {
  let cursor = 0;
  const phases = {};
  const add = (key) => {
    phases[`${key}Start`] = cursor;
    cursor += config[key];
    phases[`${key}End`] = cursor;
  };
  for (const key of [
    "close",
    "holdClosed",
    "down1",
    "holdDown1",
    "up1",
    "holdUp1",
    "center1",
    "holdCenter",
    "down2",
    "holdDown2",
    "up2",
    "holdUp2",
    "center2",
    "holdAfter",
    "open",
  ])
    add(key);
  phases.duration = cursor;
  return phases;
}

function move(elapsed, start, end, from, to) {
  if (elapsed <= start) return from;
  if (elapsed >= end) return to;
  const span = Math.max(1, end - start);
  return lerp(from, to, smooth((elapsed - start) / span));
}

function verticalShift(elapsed, phases, offset) {
  if (elapsed < phases.down1Start) return 0;
  if (elapsed < phases.down1End)
    return move(elapsed, phases.down1Start, phases.down1End, 0, offset);
  if (elapsed < phases.holdDown1End) return offset;
  if (elapsed < phases.up1End)
    return move(elapsed, phases.up1Start, phases.up1End, offset, -offset);
  if (elapsed < phases.holdUp1End) return -offset;
  if (elapsed < phases.center1End)
    return move(elapsed, phases.center1Start, phases.center1End, -offset, 0);
  if (elapsed < phases.holdCenterEnd) return 0;

  // Second pass: down to the lowest point, hold, then return directly to center.
  // Do not overshoot upward again.
  if (elapsed < phases.down2End)
    return move(elapsed, phases.down2Start, phases.down2End, 0, offset);
  if (elapsed < phases.holdDown2End) return offset;
  if (elapsed < phases.up2End) return move(elapsed, phases.up2Start, phases.up2End, offset, 0);
  return 0;
}

// The head follows the first pass: down, up past center, then back to center.
function animateInspectHead(instance, phases) {
  if (!instance._headMotion?.animate) return;
  const token = instance._transitionToken;
  const start = phases.down1Start;
  const end = phases.center1End;
  const duration = Math.max(1, end - start);
  const offset = (time) => Math.max(0, Math.min(1, (time - start) / duration));

  instance._headMotion.style.transformBox = "view-box";
  instance._headMotion.style.transformOrigin = "120px 120px";
  const anim = instance._headMotion.animate(
    [
      { transform: "translateY(0px)", offset: 0, easing: "cubic-bezier(.38,0,.25,1)" },
      { transform: "translateY(5px)", offset: offset(phases.down1End) },
      {
        transform: "translateY(5px)",
        offset: offset(phases.holdDown1End),
        easing: "cubic-bezier(.35,0,.22,1)",
      },
      { transform: "translateY(-4px)", offset: offset(phases.up1End) },
      {
        transform: "translateY(-4px)",
        offset: offset(phases.holdUp1End),
        easing: "cubic-bezier(.35,0,.22,1)",
      },
      { transform: "translateY(0px)", offset: 1 },
    ],
    {
      duration,
      delay: start,
      easing: "linear",
      fill: "forwards",
    },
  );
  anim.onfinish = () => {
    if (token === instance._transitionToken)
      instance._headMotion.style.transform = "translateY(0px)";
  };
}

proto.inspect = async function () {
  this.noteActivity();
  this._inputWanted = false;

  const config = inspectSettings(this);
  this.reset();
  if (
    !(await this._prepareExpression({
      normalizePose: true,
      duration: 160,
      pause: config.prepPause,
    }))
  )
    return;

  const token = this._transitionToken;
  this._expressionLock = true;
  this._look.x = 0;
  this._look.y = 0;

  const phases = makeTimeline(config);
  this._inspectFx = { start: performance.now(), duration: phases.duration, config, phases };
  emitFaceState(this, "inspect");
  animateInspectHead(this, phases);

  await this._wait(phases.duration + 30);
  if (token !== this._transitionToken) return;

  this._inspectFx = null;
  this._look.x = 0;
  this._look.y = 0;
  this._releaseExpressionLock();
  emitFaceState(this, "idle");
};

function drawInspect(now) {
  const fx = this._inspectFx;
  if (!fx) return;

  const { config, phases } = fx;
  const elapsed = Math.max(0, Math.min(phases.duration, now - fx.start));

  let lidBlend = 1;
  if (elapsed < phases.closeEnd) {
    lidBlend = smooth(elapsed / Math.max(1, config.close));
  } else if (elapsed >= phases.openStart) {
    lidBlend = 1 - smooth((elapsed - phases.openStart) / Math.max(1, config.open));
  }

  const yShift = verticalShift(elapsed, phases, config.scanOffset);

  // Keep the original eye geometry. The squint is made only by the top/bottom masks.
  this._leftEye.setAttribute("transform", `translate(86 ${(126 + yShift).toFixed(2)}) scale(1 1)`);
  this._rightEye.setAttribute(
    "transform",
    `translate(154 ${(126 + yShift).toFixed(2)}) scale(1 1)`,
  );

  const apertureHalf = config.aperture / 2;
  const topEdge = lerp(-36, -apertureHalf, lidBlend);
  const bottomEdge = lerp(36, apertureHalf, lidBlend);

  for (const top of [this._leftTop, this._rightTop]) {
    top.setAttribute("y", (topEdge - 90).toFixed(2));
    top.setAttribute("height", "90");
    top.setAttribute("transform", `rotate(0 0 ${topEdge.toFixed(2)})`);
  }
  for (const bottom of [this._leftBottom, this._rightBottom]) {
    bottom.setAttribute("y", bottomEdge.toFixed(2));
    bottom.setAttribute("height", "90");
    bottom.setAttribute("transform", `rotate(0 0 ${bottomEdge.toFixed(2)})`);
  }
}

registerAvatarExtension({
  name: "inspect",
  actions: {
    inspect() {
      return this.inspect();
    },
  },
  beforePlay(action) {
    if (action === "inspect") return;
    this._inspectFx = null;
  },
  reset() {
    this._inspectFx = null;
  },
  draw: drawInspect,
});
