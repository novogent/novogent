// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
import { AvatarElement, registerAvatarExtension } from "./extension-host.js";
import { clamp01, emitFaceState, lerp, smooth } from "./shared.js";

const proto = AvatarElement.prototype;
const baseUpdateLook = proto._updateLook;
const baseOnPointerMove = proto._onPointerMove;

const outQuint = (t) => 1 - Math.pow(1 - t, 5);

const WARY_TIMING = Object.freeze({
  W1: 480,
  W2: 400,
  W4: 600,
  W5: 200,
  W5P: 300,
  W6: 200,
  W6P: 500,
  W7: 100,
  W8: 800,
  W9: 227,
});

function buildWaryPhases() {
  let cursor = 0;
  const phases = {};
  for (const key of ["W2", "W4", "W5", "W5P", "W6", "W6P", "W7", "W8", "W9"]) {
    phases[`${key.toLowerCase()}Start`] = cursor;
    cursor += WARY_TIMING[key];
    phases[`${key.toLowerCase()}End`] = cursor;
  }
  phases.duration = cursor;
  return Object.freeze(phases);
}

const WARY_PHASES = buildWaryPhases();

function segment(t, a, b, from, to) {
  if (t <= a) return from;
  if (t >= b) return to;
  return lerp(from, to, smooth((t - a) / (b - a)));
}

function refuseEyeSweep(t) {
  if (t < 0.16) return segment(t, 0, 0.16, 0, -1);
  if (t < 0.4) return segment(t, 0.16, 0.4, -1, 1);
  if (t < 0.64) return segment(t, 0.4, 0.64, 1, -0.88);
  if (t < 0.84) return segment(t, 0.64, 0.84, -0.88, 0.58);
  return segment(t, 0.84, 1, 0.58, 0);
}

function centerHeadTransform(instance) {
  if (!instance._headMotion) return;
  instance._headMotion.style.transformBox = "view-box";
  instance._headMotion.style.transformOrigin = "120px 120px";
}

function cancelCustomMotion(instance) {
  instance._refuseShake = null;
  instance._waryFx = null;
  instance._look.x = 0;
  instance._look.y = 0;
}

function interruptRunningAction(instance) {
  ++instance._transitionToken;
  instance._inputWanted = false;
  instance._boredRoutine = null;
  instance._boredLookSpeed = null;
  instance._eyeNod = null;
  instance._eyeBob = null;
  instance._angryEyeDrop = null;
  instance._surpriseShake = null;
  cancelCustomMotion(instance);
  if (instance._headMotion?.getAnimations) {
    instance._headMotion.getAnimations().forEach((animation) => animation.cancel());
  }
  if (instance._headMotion) instance._headMotion.style.transform = "";
}

function playBuiltInAction(action) {
  if (action === "idle") return this.reset();
  if (action === "input" && (this._inputWanted || this._state === "input")) return this;
  if (action === "wake" && !this._sleeping && this._state !== "sleep") return this;
  if (action === "sleep" && this._sleeping) return this;

  interruptRunningAction(this);

  return this[action]();
}

const BUILT_IN_ACTIONS = [
  "idle",
  "bored",
  "input",
  "affirm",
  "success",
  "wary",
  "refuse",
  "angry",
  "surprise",
  "sleep",
  "wake",
];

const actionHandlers = Object.fromEntries(
  BUILT_IN_ACTIONS.map((action) => [
    action,
    function () {
      return playBuiltInAction.call(this, action);
    },
  ]),
);

// Idle gaze on (the default) lets the eyes look around now and then while
// nothing happens; off keeps them on the viewer. The pointer, expressions and
// the bored routine still move them.
proto.setIdleGaze = function (enabled = true) {
  this._idleGaze = enabled !== false;
  if (!this._idleGaze && !this._boredRoutine) {
    this._wanderTarget.x = this._wanderTarget.y = 0;
  }
  this._resumeFrames?.();
  return this;
};

proto.setPointerFollow = function (enabled = true) {
  this._pointerFollowEnabled = enabled !== false;
  if (!this._pointerFollowEnabled) {
    this._pointer.active = false;
    this._pointer.influence = 0;
    this._pointer.lastMove = 0;
    this._headCenteringUntil = performance.now() + 320;
  }
  return this;
};

proto._onPointerMove = function (event) {
  if (this._pointerFollowEnabled === false) return;
  return baseOnPointerMove.call(this, event);
};

proto._returnToIdle = async function (duration = 320, ease = outQuint) {
  const token = this._transitionToken;
  this.setState("idle", { duration, ease, keepGazeLock: true });
  this._headCenteringUntil = Math.max(this._headCenteringUntil || 0, performance.now() + duration);
  await this._wait(duration);
  if (token === this._transitionToken && this._state === "idle") this._releaseExpressionLock();
};

proto.affirm = async function () {
  this.noteActivity();
  this._inputWanted = false;
  if (!(await this._prepareExpression({ normalizePose: true, duration: 180, pause: 320 }))) return;
  const token = this._transitionToken;
  this._eyeNod = { start: performance.now(), duration: 760 };
  this._animateHead(
    [
      { transform: "translateY(0px)" },
      { transform: "translateY(5px)", offset: 0.52 },
      { transform: "translateY(0px)" },
    ],
    920,
  );
  await this._wait(860);
  if (token !== this._transitionToken) return;
  this._eyeNod = null;
  this._releaseExpressionLock();
};

proto.wake = async function () {
  if (!this._sleeping && this._state !== "sleep") return;
  this._resumeFrames?.();
  const token = ++this._transitionToken;
  this._expressionLock = true;
  this._sleeping = false;
  this._animateHead(
    [
      { transform: "translateY(4px) scale(1)" },
      { transform: "translateY(-2px) scale(1.015)", offset: 0.55 },
      { transform: "translateY(0) scale(1)" },
    ],
    500,
  );
  this.setState("sleepy", { duration: 240, keepGazeLock: true });
  await this._wait(260);
  if (token !== this._transitionToken) return;
  this.setState("surprise", { duration: 120, keepGazeLock: true });
  await this._wait(190);
  if (token !== this._transitionToken) return;
  await this._returnToIdle(300);
  if (token !== this._transitionToken) return;
  this._lastActivity = performance.now();
};

proto.refuse = async function () {
  this.noteActivity();
  this._inputWanted = false;
  cancelCustomMotion(this);
  if (!(await this._prepareExpression({ normalizePose: true, duration: 180, pause: 240 }))) return;

  const token = this._transitionToken;
  const eyeDuration = 980;
  const headDuration = 1380;
  this._refuseShake = { start: performance.now(), duration: eyeDuration };
  emitFaceState(this, "refuse");

  centerHeadTransform(this);
  if (this._headMotion?.animate) {
    const animationToken = this._transitionToken;
    const anim = this._headMotion.animate(
      [
        { transform: "translateX(0px)", offset: 0, easing: "cubic-bezier(.38,0,.28,1)" },
        { transform: "translateX(-4px)", offset: 0.34, easing: "cubic-bezier(.35,0,.22,1)" },
        { transform: "translateX(4px)", offset: 0.72, easing: "cubic-bezier(.35,0,.22,1)" },
        { transform: "translateX(0px)", offset: 1 },
      ],
      { duration: headDuration, easing: "linear", fill: "forwards" },
    );
    anim.onfinish = () => {
      if (animationToken === this._transitionToken)
        this._headMotion.style.transform = "translateX(0px)";
    };
  }

  await this._wait(headDuration + 40);
  if (token !== this._transitionToken) return;
  this._refuseShake = null;
  this._look.x = 0;
  this._look.y = 0;
  this._releaseExpressionLock();
  emitFaceState(this, "idle");
};

proto.wary = async function () {
  this.noteActivity();
  this._inputWanted = false;
  cancelCustomMotion(this);
  if (
    !(await this._prepareExpression({
      normalizePose: true,
      duration: 200,
      pause: WARY_TIMING.W1 - 200,
    }))
  )
    return;

  const token = this._transitionToken;
  const duration = WARY_PHASES.duration;
  this._waryFx = { start: performance.now(), duration };
  emitFaceState(this, "wary");

  centerHeadTransform(this);
  if (this._headMotion?.animate) {
    const animationToken = this._transitionToken;
    const anim = this._headMotion.animate(
      [
        { transform: "translateY(0px)", offset: 0 },
        {
          transform: "translateY(0px)",
          offset: WARY_PHASES.w5Start / duration,
          easing: "cubic-bezier(.38,0,.25,1)",
        },
        {
          transform: "translateY(5px)",
          offset: WARY_PHASES.w5End / duration,
          easing: "cubic-bezier(.35,0,.22,1)",
        },
        {
          transform: "translateY(5px)",
          offset: WARY_PHASES.w5pEnd / duration,
          easing: "cubic-bezier(.35,0,.22,1)",
        },
        { transform: "translateY(-4px)", offset: WARY_PHASES.w6End / duration },
        {
          transform: "translateY(-4px)",
          offset: WARY_PHASES.w6pEnd / duration,
          easing: "cubic-bezier(.35,0,.22,1)",
        },
        { transform: "translateY(0px)", offset: WARY_PHASES.w7End / duration },
        { transform: "translateY(0px)", offset: 1 },
      ],
      { duration, easing: "linear", fill: "forwards" },
    );
    anim.onfinish = () => {
      if (animationToken === this._transitionToken)
        this._headMotion.style.transform = "translateY(0px)";
    };
  }

  await this._wait(duration + 40);
  if (token !== this._transitionToken) return;
  this._waryFx = null;
  this._look.x = 0;
  this._look.y = 0;
  this._releaseExpressionLock();
  emitFaceState(this, "idle");
};

proto._startBoredRoutine = function (now) {
  this._boredRoutine = {
    index: 0,
    nextAt: now,
    steps: [
      { x: -18, y: -16, hold: 1400, lookSpeed: 0.5 },
      { x: 18, y: -16, hold: 1400, lookSpeed: 0.5 },
      { x: 0, y: 0, hold: 320, lookSpeed: 0.5 },
    ],
  };
};

proto._updateLook = function (now, dt) {
  baseUpdateLook.call(this, now, dt);

  if (this._refuseShake) {
    const t = clamp01((now - this._refuseShake.start) / this._refuseShake.duration);
    this._look.x = refuseEyeSweep(t) * 30;
    this._look.y = 0;
    if (t >= 1) this._refuseShake = null;
  }
};

function drawWary(now) {
  const fx = this._waryFx;
  if (!fx) return;

  const elapsed = Math.max(0, Math.min(fx.duration, now - fx.start));

  let proximity = elapsed < WARY_PHASES.w2End ? smooth(elapsed / WARY_TIMING.W2) : 1;

  let lids = elapsed < WARY_PHASES.w2End ? smooth(elapsed / WARY_TIMING.W2) : 1;

  const release =
    elapsed > WARY_PHASES.w8End ? 1 - smooth((elapsed - WARY_PHASES.w8End) / WARY_TIMING.W9) : 1;
  proximity *= release;
  lids *= release;

  let lidShift = 0;
  const lightPress = 4.2;
  const w4PressEnd = Math.min(WARY_PHASES.w4Start + 120, WARY_PHASES.w4End);
  if (elapsed >= WARY_PHASES.w4Start && elapsed < WARY_PHASES.w4End) {
    lidShift =
      elapsed < w4PressEnd
        ? segment(elapsed, WARY_PHASES.w4Start, w4PressEnd, 0, lightPress)
        : lightPress;
  } else if (elapsed >= WARY_PHASES.w5Start && elapsed < WARY_PHASES.w5End) {
    lidShift = segment(elapsed, WARY_PHASES.w5Start, WARY_PHASES.w5End, lightPress, 20.5);
  } else if (elapsed >= WARY_PHASES.w5pStart && elapsed < WARY_PHASES.w5pEnd) {
    lidShift = 20.5;
  } else if (elapsed >= WARY_PHASES.w6Start && elapsed < WARY_PHASES.w6End) {
    lidShift = segment(elapsed, WARY_PHASES.w6Start, WARY_PHASES.w6End, 20.5, -6.5);
  } else if (elapsed >= WARY_PHASES.w6pStart && elapsed < WARY_PHASES.w6pEnd) {
    lidShift = -6.5;
  } else if (elapsed >= WARY_PHASES.w7Start && elapsed < WARY_PHASES.w7End) {
    lidShift = segment(elapsed, WARY_PHASES.w7Start, WARY_PHASES.w7End, -6.5, lightPress);
  } else if (elapsed >= WARY_PHASES.w8Start && elapsed < WARY_PHASES.w8End) {
    lidShift = lightPress;
  }

  let farLowOffset = 0;
  if (elapsed >= WARY_PHASES.w5Start && elapsed < WARY_PHASES.w5End) {
    farLowOffset = segment(elapsed, WARY_PHASES.w5Start, WARY_PHASES.w5End, 0, 2.4);
  } else if (elapsed >= WARY_PHASES.w5pStart && elapsed < WARY_PHASES.w5pEnd) {
    farLowOffset = 2.4;
  } else if (elapsed >= WARY_PHASES.w6Start && elapsed < WARY_PHASES.w6End) {
    farLowOffset = segment(elapsed, WARY_PHASES.w6Start, WARY_PHASES.w6End, 2.4, 0);
  }

  let farDeepLidDrop = 0;
  if (elapsed >= WARY_PHASES.w5Start && elapsed < WARY_PHASES.w5End) {
    farDeepLidDrop = segment(elapsed, WARY_PHASES.w5Start, WARY_PHASES.w5End, 0, 3.5);
  } else if (elapsed >= WARY_PHASES.w5pStart && elapsed < WARY_PHASES.w5pEnd) {
    farDeepLidDrop = 3.5;
  } else if (elapsed >= WARY_PHASES.w6Start && elapsed < WARY_PHASES.w6End) {
    farDeepLidDrop = segment(elapsed, WARY_PHASES.w6Start, WARY_PHASES.w6End, 3.5, 0);
  }

  const nearSX = lerp(1, 1.37, proximity);
  const nearSY = lerp(1, 1.4, proximity);
  const farSX = lerp(1, 0.68, proximity);
  const farSY = lerp(1, 0.99, proximity);

  const nearTilt = lerp(0, -6.5, proximity);
  const farTilt = lerp(0, 7.5, proximity);

  const nearX = lerp(86, 102.0, proximity);
  const farX = lerp(154, 174.5, proximity);
  const nearY = lerp(126, 125.5, proximity);
  const farY = lerp(126, 133.5, proximity) + farLowOffset;

  this._leftEye.setAttribute(
    "transform",
    `translate(${nearX.toFixed(2)} ${nearY.toFixed(2)}) rotate(${nearTilt.toFixed(2)}) scale(${nearSX.toFixed(3)} ${nearSY.toFixed(3)})`,
  );
  this._rightEye.setAttribute(
    "transform",
    `translate(${farX.toFixed(2)} ${farY.toFixed(2)}) rotate(${farTilt.toFixed(2)}) scale(${farSX.toFixed(3)} ${farSY.toFixed(3)})`,
  );

  const nearTopY = lerp(-36, -8.0, lids) + lidShift;
  const farTopY = lerp(-36, -10.0, lids) + lidShift * 0.95 + farDeepLidDrop;
  const nearTopRot = lerp(0, 25.0, lids);
  const farTopRot = lerp(0, -17.0, lids);

  this._leftTop.setAttribute("y", (nearTopY - 90).toFixed(2));
  this._leftTop.setAttribute("height", "90");
  this._leftTop.setAttribute(
    "transform",
    `rotate(${nearTopRot.toFixed(2)} 0 ${nearTopY.toFixed(2)})`,
  );

  this._rightTop.setAttribute("y", (farTopY - 90).toFixed(2));
  this._rightTop.setAttribute("height", "90");
  this._rightTop.setAttribute(
    "transform",
    `rotate(${farTopRot.toFixed(2)} 0 ${farTopY.toFixed(2)})`,
  );

  const nearBottomY = lerp(36, 35.3, lids);
  const farBottomY = lerp(36, 35.6, lids);
  this._leftBottom.setAttribute("y", nearBottomY.toFixed(2));
  this._leftBottom.setAttribute("height", "90");
  this._leftBottom.setAttribute("transform", `rotate(0 0 ${nearBottomY.toFixed(2)})`);
  this._rightBottom.setAttribute("y", farBottomY.toFixed(2));
  this._rightBottom.setAttribute("height", "90");
  this._rightBottom.setAttribute("transform", `rotate(0 0 ${farBottomY.toFixed(2)})`);
}

registerAvatarExtension({
  name: "actions",
  actions: actionHandlers,
  reset() {
    interruptRunningAction(this);
  },
  draw: drawWary,
});
