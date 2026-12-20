// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
import { clamp, lerp, RESTING_EYES, setAttribute as setA } from "./shared.js";
import { pathOf } from "../geometry.ts";
import { shapeOutline } from "../shapes.ts";

const EASE = {
  outQuint: (t) => 1 - Math.pow(1 - t, 5),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
};

// The eyes travel between the typing cursor in the middle and their own
// places in this many ms: almost at once, with just a hint of the motion.
const CURSOR_MS = 160;

const POSES = {
  idle: RESTING_EYES,
  happy: {
    w: 58,
    h: 58,
    rx: 29,
    topY: -36,
    bottomY: 0,
    topAL: 0,
    topAR: 0,
    bottomAL: 0,
    bottomAR: 0,
    scale: 1,
  },
  sad: {
    w: 58,
    h: 58,
    rx: 29,
    topY: -5,
    bottomY: 36,
    topAL: -16,
    topAR: 16,
    bottomAL: 0,
    bottomAR: 0,
    scale: 1,
  },
  angry: {
    w: 58,
    h: 58,
    rx: 29,
    topY: -5,
    bottomY: 36,
    topAL: 16,
    topAR: -16,
    bottomAL: 0,
    bottomAR: 0,
    scale: 1,
  },
  sleepy: {
    w: 58,
    h: 56,
    rx: 28,
    topY: 0,
    bottomY: 36,
    topAL: 0,
    topAR: 0,
    bottomAL: 0,
    bottomAR: 0,
    scale: 1,
  },
  input: {
    w: 15,
    h: 78,
    rx: 2,
    topY: -44,
    bottomY: 44,
    topAL: 0,
    topAR: 0,
    bottomAL: 0,
    bottomAR: 0,
    scale: 1,
  },
  // Same eye as sleepy; the lids meet in a thin slit instead of squashing it.
  sleep: {
    w: 58,
    h: 56,
    rx: 28,
    topY: 7,
    bottomY: 14,
    topAL: 0,
    topAR: 0,
    bottomAL: 0,
    bottomAR: 0,
    scale: 1,
  },
  surprise: {
    w: 68,
    h: 68,
    rx: 34,
    topY: -40,
    bottomY: 40,
    topAL: 0,
    topAR: 0,
    bottomAL: 0,
    bottomAR: 0,
    scale: 1,
  },
};

// How far a drag pulls the head: up to 15, stiffening on the way so it eases
// into the limit: f(m) = m - m^5 / (5 * L^4), which reaches 4L/5 = 15 at
// L = 18.75 and stays there.
const PULL_REACH = 18.75;
const stiffPull = (p) => {
  const m = Math.min(Math.abs(p), PULL_REACH);
  return Math.sign(p) * (m - m ** 5 / (5 * PULL_REACH ** 4));
};
const clonePose = (p) => ({ ...p });
const DEFAULT_SIZE = 112;
const parseSize = (value) => {
  const text = String(value ?? "").trim();
  if (!/^(?:\d+(?:\.\d+)?|\.\d+)(?:px)?$/i.test(text)) return DEFAULT_SIZE;
  const numeric = Number.parseFloat(text);
  return Number.isFinite(numeric) && numeric > 0 ? numeric : DEFAULT_SIZE;
};
const connectedFaces = new Set();

const forEachConnectedFace = (callback) => {
  for (const face of connectedFaces) {
    if (face.isConnected) callback(face);
  }
};

const handleGlobalPointerMove = (event) => {
  forEachConnectedFace((face) => {
    face._onPointerMove(event);
    if (face._dragJelly.active || face._gestureFx?.held) face._onDragMove(event);
  });
};
const handleGlobalPointerDown = (event) =>
  forEachConnectedFace((face) => {
    if (typeof face._noteEnvironmentActivity === "function") face._noteEnvironmentActivity(event);
    else face.noteActivity();
  });
const handleGlobalKeyDown = (event) =>
  forEachConnectedFace((face) => {
    if (typeof face._noteEnvironmentActivity === "function") face._noteEnvironmentActivity(event);
    else face.noteActivity();
  });
const handleGlobalPointerEnd = (event) => {
  forEachConnectedFace((face) => {
    if (face._dragJelly.active || face._gestureFx?.held) face._onDragEnd(event);
  });
};
const handleGlobalVisibility = () => forEachConnectedFace((face) => face._onVisibility());

function registerConnectedFace(face) {
  if (connectedFaces.has(face)) return;
  const first = connectedFaces.size === 0;
  connectedFaces.add(face);
  if (!first) return;

  window.addEventListener("pointermove", handleGlobalPointerMove, { passive: true });
  window.addEventListener("pointerdown", handleGlobalPointerDown, { passive: true });
  window.addEventListener("keydown", handleGlobalKeyDown, { passive: true });
  window.addEventListener("pointerup", handleGlobalPointerEnd, { passive: true });
  window.addEventListener("pointercancel", handleGlobalPointerEnd, { passive: true });
  document.addEventListener("visibilitychange", handleGlobalVisibility);
}

function unregisterConnectedFace(face) {
  connectedFaces.delete(face);
  if (connectedFaces.size > 0) return;

  window.removeEventListener("pointermove", handleGlobalPointerMove);
  window.removeEventListener("pointerdown", handleGlobalPointerDown);
  window.removeEventListener("keydown", handleGlobalKeyDown);
  window.removeEventListener("pointerup", handleGlobalPointerEnd);
  window.removeEventListener("pointercancel", handleGlobalPointerEnd);
  document.removeEventListener("visibilitychange", handleGlobalVisibility);
}

export class AvatarElement extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._state = "idle";
    this._pose = clonePose(POSES.idle);
    this._fromPose = clonePose(this._pose);
    this._toPose = clonePose(this._pose);
    this._morphStart = performance.now();
    this._morphDuration = 0;
    this._morphEase = EASE.outQuint;

    this._wander = { x: 0, y: 0 };
    this._wanderTarget = { x: 0, y: 0 };
    this._nextWanderAt = performance.now() + 500;
    this._pointer = { x: 0, y: 0, active: false, lastMove: 0 };
    this._look = { x: 0, y: 0 };
    this._headFollowPose = { x: 0, y: 0, rot: 0 };
    this._headFollowVel = { x: 0, y: 0, rot: 0 };
    this._headCenteringUntil = 0;
    this._eyeMicro = { lX: 0, lY: 0, rX: 0, rY: 0 };
    this._blink = 1;
    this._blinkAnim = null;
    this._nextBlinkAt = performance.now() + 1800 + Math.random() * 1800;
    this._inputPhase = 0;
    this._eyeNod = null;
    this._eyeBob = null;
    this._angryEyeDrop = null;
    this._surpriseShake = null;
    this._expressionLock = false;
    this._transitionToken = 0;
    this._inputWanted = false;
    this._sleeping = false;
    this._idleTimer = null;
    this._pendingWaits = new Map();
    this._boredRoutine = null;
    this._boredLookSpeed = null;
    this._autoSleepMs = Number(this.getAttribute("auto-sleep")) || 0;
    this._lastActivity = performance.now();
    this._running = true;
    this._framePaused = false;
    this._lastFrame = 0;
    this._raf = 0;
    this._dragJelly = {
      active: false,
      returning: false,
      snapped: false,
      moved: false,
      pointerId: null,
      startX: 0,
      startY: 0,
      hotX: 120,
      hotY: 120,
      targetX: 0,
      targetY: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      targetStretch: 0,
      stretch: 0,
      stretchVel: 0,
      angle: 0,
      threshold: 52,
      ux: 0,
      uy: 0,
      anchorX: 50,
      anchorY: 50,
      shear: 0,
      targetShear: 0,
      shearVel: 0,
      targetPullX: 0,
      targetPullY: 0,
      pullX: 0,
      pullY: 0,
      pullVX: 0,
      pullVY: 0,
      maxDist: 0,
      angryThreshold: 32,
      pendingReaction: null,
      intent: "angry",
    };
    this._suppressClick = false;
    this._boundDragStart = (e) => this._onDragStart(e);
    this._boundClickCapture = (e) => this._onClickCapture(e);
    this._renderShell();
  }

  connectedCallback() {
    registerConnectedFace(this);
    this.addEventListener("pointerdown", this._boundDragStart);
    this.addEventListener("click", this._boundClickCapture, true);
    this._running = !document.hidden;
    this._lastActivity = performance.now();
    this._resumeFrames();
  }

  disconnectedCallback() {
    // This callback is captured when the custom element is defined, so the
    // runtime teardown must be entered from the registered core lifecycle.
    this._runtimeDisconnecting = true;
    try {
      unregisterConnectedFace(this);
      this.removeEventListener("pointerdown", this._boundDragStart);
      this.removeEventListener("click", this._boundClickCapture, true);
      // Removal cancels work; reattachment starts idle with appearance settings intact.
      this._resetToIdle(false);
      this._blinkAnim = null;
      this._blink = 1;
      this._pointer.active = false;
      this._pointer.influence = 0;
      const drag = this._dragJelly;
      if (drag.pointerId != null) {
        try {
          this.releasePointerCapture(drag.pointerId);
        } catch {}
      }
      drag.active = false;
      drag.pointerId = null;
      this._finishDragReturn(null);
      this._suppressClick = false;
      this._running = false;
      cancelAnimationFrame(this._raf);
      this._raf = 0;
    } finally {
      this._teardownRuntime?.();
      this._runtimeDisconnecting = false;
    }
  }

  static get observedAttributes() {
    return ["color", "size", "auto-sleep"];
  }
  attributeChangedCallback(name, oldV, newV) {
    if (oldV === newV) return;
    if (name === "color") this._applyColor(newV);
    if (name === "size") this._syncSizeAttribute();
    if (name === "auto-sleep") {
      this._autoSleepMs = Number(newV) || 0;
      this._scheduleAutoSleep?.();
    }
  }

  _syncSizeAttribute() {
    if (!this.hasAttribute("size")) {
      this.style.removeProperty("--face-size");
      return DEFAULT_SIZE;
    }
    const size = parseSize(this.getAttribute("size"));
    this.style.setProperty("--face-size", `${size}px`);
    return size;
  }

  _applyColor(value) {
    const color = value || "#08090b";
    for (const part of [
      this._head,
      this._leftTop,
      this._rightTop,
      this._leftBottom,
      this._rightBottom,
      this._antennaDot,
    ]) {
      if (part) part.setAttribute("fill", color);
    }
  }

  _renderShell() {
    this.shadowRoot.innerHTML = `
      <style>
        :host{display:inline-block;width:var(--face-size,112px);height:var(--face-size,112px);contain:layout style;overflow:visible;cursor:pointer;user-select:none;-webkit-user-select:none;touch-action:manipulation}
        svg{display:block;width:100%;height:100%;overflow:visible}
        #dragMotion{transform-box:view-box;transform-origin:120px 120px;will-change:transform}
        #headFollow{will-change:transform}
        #headMotion{transform-origin:120px 120px;will-change:transform}
        #inputL,#inputR{opacity:1}
      </style>
      <svg viewBox="0 0 240 240" role="img" aria-label="Bot">
        <defs>
          <path id="headShape"/>
          <clipPath id="headClip"><use href="#headShape" transform="translate(7.2 7.2) scale(.94)"/></clipPath>
          <clipPath id="eyeMaskClip" clipPathUnits="userSpaceOnUse"><rect x="-40" y="-54" width="80" height="108"/></clipPath>
        </defs>
        <g id="dragMotion">
          <g id="headFollow">
            <g id="headMotion">
            <use id="head" href="#headShape" fill="#08090b" transform="translate(7.2 7.2) scale(.94)"/>
            <g clip-path="url(#headClip)">
              <g id="leftEye" transform="translate(86 126)">
                <ellipse id="leftBase" cx="0" cy="0" rx="27" ry="29" fill="#fff"/>
                <rect id="leftInputBase" x="-6" y="-39" width="12" height="78" rx="3" fill="#fff" opacity="0"/>
                <g clip-path="url(#eyeMaskClip)">
                  <rect id="leftTop" x="-70" y="-96" width="140" height="60" fill="#08090b"/>
                  <rect id="leftBottom" x="-70" y="36" width="140" height="60" fill="#08090b"/>
                </g>
              </g>
              <g id="rightEye" transform="translate(154 126)">
                <ellipse id="rightBase" cx="0" cy="0" rx="27" ry="29" fill="#fff"/>
                <rect id="rightInputBase" x="-6" y="-39" width="12" height="78" rx="3" fill="#fff" opacity="0"/>
                <g clip-path="url(#eyeMaskClip)">
                  <rect id="rightTop" x="-70" y="-96" width="140" height="60" fill="#08090b"/>
                  <rect id="rightBottom" x="-70" y="36" width="140" height="60" fill="#08090b"/>
                </g>
              </g>
            </g>
          </g>
        </g>
      </g>
      </svg>`;
    this._headShape = this.shadowRoot.getElementById("headShape");
    this._dragMotion = this.shadowRoot.getElementById("dragMotion");
    this._headFollow = this.shadowRoot.getElementById("headFollow");
    this._headMotion = this.shadowRoot.getElementById("headMotion");
    this._head = this.shadowRoot.getElementById("head");
    this._leftEye = this.shadowRoot.getElementById("leftEye");
    this._rightEye = this.shadowRoot.getElementById("rightEye");
    this._leftBase = this.shadowRoot.getElementById("leftBase");
    this._rightBase = this.shadowRoot.getElementById("rightBase");
    this._leftInputBase = this.shadowRoot.getElementById("leftInputBase");
    this._rightInputBase = this.shadowRoot.getElementById("rightInputBase");
    this._leftTop = this.shadowRoot.getElementById("leftTop");
    this._rightTop = this.shadowRoot.getElementById("rightTop");
    this._leftBottom = this.shadowRoot.getElementById("leftBottom");
    this._rightBottom = this.shadowRoot.getElementById("rightBottom");
    this._applyColor(this.getAttribute("color"));
    this._baseHeadPoints = shapeOutline("original", {}, { antenna: true });
    this._baseHeadPathD = this._pointsToPath(this._baseHeadPoints);
    this._headShape.setAttribute("d", this._baseHeadPathD);
  }

  _pointsToPath(points) {
    return points.length ? pathOf(points) : this._baseHeadPathD || "";
  }

  _clientToLocal(clientX, clientY) {
    const r = this.getBoundingClientRect();
    return {
      x: clamp(((clientX - r.left) / Math.max(1, r.width)) * 240, 0, 240),
      y: clamp(((clientY - r.top) / Math.max(1, r.height)) * 240, 0, 240),
    };
  }

  _applyHeadDeform() {
    const j = this._dragJelly;
    if (!this._headShape || !this._baseHeadPoints?.length) return;
    const amount = Math.hypot(j.pullX, j.pullY);
    if (amount < 0.015) {
      setA(this._headShape, "d", this._baseHeadPathD);
      return;
    }
    const radius = (50 + amount * 0.8) * 0.92;
    const pts = this._baseHeadPoints.map((p) => {
      const dx = p.x - j.hotX;
      const dy = p.y - j.hotY;
      const w = Math.exp(-(dx * dx + dy * dy) / (2 * radius * radius));
      return { x: p.x + j.pullX * w, y: p.y + j.pullY * w };
    });
    setA(this._headShape, "d", this._pointsToPath(pts));
  }

  _onVisibility() {
    this._running = !document.hidden;
    if (this._running) this._resumeFrames();
    else {
      this._cancelGesture?.();
      cancelAnimationFrame(this._raf);
      this._raf = 0;
    }
  }

  _onClickCapture(e) {
    if (!this._suppressClick) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    this._suppressClick = false;
  }

  _onPointerMove(e) {
    const r = this.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const near = Math.max(r.width, r.height) * 2.55;
    const dist = Math.hypot(dx, dy);
    const influence = clamp(1 - dist / near, 0, 1);
    // Measure the pointer offset as if the avatar were demo-sized, so a large
    // avatar does not look further than a small one for the same gesture.
    const scale = Math.min(1, 120 / Math.max(1, r.width, r.height));
    this._pointer.x = clamp(dx * 0.42 * scale, -48, 48);
    this._pointer.y = clamp(dy * 0.38 * scale, -34, 34);
    this._pointer.active = influence > 0.001;
    this._pointer.influence = influence;
    this._pointer.lastMove = performance.now();
    if ((this._pointer.influence || 0) > 0.65 && this._boredRoutine) {
      this._boredRoutine = null;
      this._boredLookSpeed = null;
    }
  }

  _onDragStart(e) {
    if (e.button != null && e.button !== 0) return;
    const r = this.getBoundingClientRect();
    const j = this._dragJelly;
    j.active = true;
    j.returning = false;
    j.snapped = false;
    j.moved = false;
    j.pointerId = e.pointerId;
    j.startX = e.clientX;
    j.startY = e.clientY;
    const local = this._clientToLocal(e.clientX, e.clientY);
    j.hotX = local.x;
    j.hotY = local.y;
    j.targetX = j.x;
    j.targetY = j.y;
    j.targetStretch = j.stretch;
    j.targetShear = j.shear;
    j.targetPullX = j.pullX;
    j.targetPullY = j.pullY;
    j.threshold = clamp(r.width * 0.4, 24, 46);
    j.maxDist = 0;
    j.pendingReaction = null;
    j.intent = "angry";
    j.angryThreshold = Math.max(j.threshold * 0.76, 22);
    this._suppressClick = false;
    this._boredRoutine = null;
    this._boredLookSpeed = null;
    this._wanderTarget.x = this._wanderTarget.y = 0;
    try {
      this.setPointerCapture(e.pointerId);
    } catch {}
  }

  _onDragMove(e) {
    const j = this._dragJelly;
    if (!j.active || e.pointerId !== j.pointerId) return;
    const dx = e.clientX - j.startX;
    const dy = e.clientY - j.startY;
    const dist = Math.hypot(dx, dy);
    j.maxDist = Math.max(j.maxDist, dist);
    if (dist > 2.5) {
      j.moved = true;
      this._suppressClick = true;
    }
    const r = this.getBoundingClientRect();
    const size = Math.max(1, Math.max(r.width, r.height));
    const localScale = 240 / size;
    const pdx = dx * localScale;
    const pdy = dy * localScale;
    const cx = 120,
      cy = 120;
    const rx = j.hotX - cx;
    const ry = j.hotY - cy;
    const rl = Math.max(1, Math.hypot(rx, ry));
    const rux = rx / rl;
    const ruy = ry / rl;
    const radial = pdx * rux + pdy * ruy;
    const tangent = -pdx * ruy + pdy * rux;
    const motionLen = Math.max(1, Math.hypot(pdx, pdy));
    j.ux = pdx / motionLen;
    j.uy = pdy / motionLen;
    j.angle = Math.atan2(j.uy, j.ux);
    j.intent = radial < -6 ? "success" : "angry";
    const gain = dist > j.threshold * 0.6 ? 0.24 : 0.19;
    j.targetPullX = stiffPull(pdx * gain);
    j.targetPullY = stiffPull(pdy * gain);
    j.targetX = clamp(dx * 0.065, -5.2, 5.2);
    j.targetY = clamp(dy * 0.065, -5.2, 5.2);
    j.targetStretch = clamp((radial / 240) * 0.08, -0.028, 0.052);
    j.targetShear = clamp((tangent / 240) * 0.05, -0.022, 0.022);
    j.anchorX = clamp(50 - rux * 31, 15, 85);
    j.anchorY = clamp(50 - ruy * 31, 15, 85);
  }

  _onDragEnd(e) {
    const j = this._dragJelly;
    if (!j.active || e.pointerId !== j.pointerId) return;
    j.active = false;
    try {
      this.releasePointerCapture(e.pointerId);
    } catch {}
    j.pointerId = null;
    const reactionThreshold = Math.max(j.angryThreshold, 22);
    j.pendingReaction = j.maxDist >= reactionThreshold ? j.intent : null;
    j.returning = true;
    j.targetX = 0;
    j.targetY = 0;
    j.targetStretch = 0;
    j.targetShear = 0;
    j.targetPullX = 0;
    j.targetPullY = 0;
  }

  _finishDragReturn(reaction) {
    const j = this._dragJelly;
    j.returning = false;
    j.pendingReaction = null;
    j.x = j.y = j.vx = j.vy = 0;
    j.stretch = j.stretchVel = 0;
    j.shear = j.shearVel = 0;
    j.pullX = j.pullY = j.pullVX = j.pullVY = 0;
    if (this._dragMotion) this._dragMotion.style.transform = "";
    if (this._headShape) setA(this._headShape, "d", this._baseHeadPathD);
    if (reaction === "angry") this.angry({ fromDrag: true });
    else if (reaction === "success") this.success({ fromDrag: true });
  }

  _updateDragJelly(dt) {
    const j = this._dragJelly;
    const dtS = Math.min(dt, 34) / 1000;
    if (j.active) {
      const fast = Math.min(1, dt / 14);
      const k = 0.36 + 0.3 * fast;
      j.x = lerp(j.x, j.targetX, k);
      j.y = lerp(j.y, j.targetY, k);
      j.stretch = lerp(j.stretch, j.targetStretch, k * 0.85);
      j.shear = lerp(j.shear, j.targetShear, k * 0.8);
      j.pullX = lerp(j.pullX, j.targetPullX, k * 0.95);
      j.pullY = lerp(j.pullY, j.targetPullY, k * 0.95);
    } else if (j.returning) {
      const kx = 135,
        dx = 8.2;
      const ax = -j.x * kx - j.vx * dx;
      const ay = -j.y * kx - j.vy * dx;
      j.vx += ax * dtS;
      j.vy += ay * dtS;
      j.x += j.vx * dtS;
      j.y += j.vy * dtS;
      const ks = 128,
        ds = 7.5;
      const as = -j.stretch * ks - j.stretchVel * ds;
      j.stretchVel += as * dtS;
      j.stretch += j.stretchVel * dtS;
      const kh = 118,
        dh = 7.2;
      const ah = -j.shear * kh - j.shearVel * dh;
      j.shearVel += ah * dtS;
      j.shear += j.shearVel * dtS;
      const kp = 118,
        dp = 7.1;
      const apx = -j.pullX * kp - j.pullVX * dp;
      const apy = -j.pullY * kp - j.pullVY * dp;
      j.pullVX += apx * dtS;
      j.pullVY += apy * dtS;
      j.pullX += j.pullVX * dtS;
      j.pullY += j.pullVY * dtS;

      const visuallyRecovered =
        Math.abs(j.x) < 0.34 &&
        Math.abs(j.y) < 0.34 &&
        Math.abs(j.stretch) < 0.008 &&
        Math.abs(j.shear) < 0.0035 &&
        Math.abs(j.pullX) < 0.4 &&
        Math.abs(j.pullY) < 0.4;
      if (j.pendingReaction && visuallyRecovered) {
        this._finishDragReturn(j.pendingReaction);
      } else if (
        Math.abs(j.x) < 0.02 &&
        Math.abs(j.y) < 0.02 &&
        Math.abs(j.vx) < 0.04 &&
        Math.abs(j.vy) < 0.04 &&
        Math.abs(j.stretch) < 0.001 &&
        Math.abs(j.stretchVel) < 0.003 &&
        Math.abs(j.shear) < 0.0005 &&
        Math.abs(j.shearVel) < 0.002 &&
        Math.abs(j.pullX) < 0.03 &&
        Math.abs(j.pullY) < 0.03 &&
        Math.abs(j.pullVX) < 0.06 &&
        Math.abs(j.pullVY) < 0.06
      ) {
        this._finishDragReturn(null);
      }
    }
    j.stretch = clamp(j.stretch, -0.035, 0.055);
    j.shear = clamp(j.shear, -0.026, 0.026);
    j.pullX = clamp(j.pullX, -26, 26);
    j.pullY = clamp(j.pullY, -26, 26);
    // At rest there is nothing to draw: skip the writes (the runtime keeps
    // the resting look; writing the identity transform each frame and
    // clearing it again made the browser redo the head every frame).
    if (
      !j.active &&
      !j.returning &&
      !j.pendingReaction &&
      !j.x &&
      !j.y &&
      !j.stretch &&
      !j.shear &&
      !j.pullX &&
      !j.pullY
    )
      return;
    this._applyHeadDeform();
    if (this._dragMotion) {
      const sx = 1 + j.stretch;
      const sy = 1 - j.stretch * 0.3;
      const shearDeg = (j.shear * 180) / Math.PI;
      this._dragMotion.style.transformOrigin = `${j.anchorX.toFixed(2)}% ${j.anchorY.toFixed(2)}%`;
      this._dragMotion.style.transform = `translate(${j.x.toFixed(2)}px, ${j.y.toFixed(2)}px) rotate(${j.angle.toFixed(4)}rad) scale(${sx.toFixed(4)}, ${sy.toFixed(4)}) skewY(${shearDeg.toFixed(3)}deg) rotate(${(-j.angle).toFixed(4)}rad)`;
    }
  }

  noteActivity(wake = true) {
    this._lastActivity = performance.now();
    this._resumeFrames();
    if (wake && this._sleeping) this.wake();
  }

  play(name) {
    const action = String(name || "")
      .trim()
      .toLowerCase();
    switch (action) {
      case "idle":
        return this.reset();
      case "bored":
        return this.bored();
      case "input":
        return this.input(true);
      case "affirm":
        return this.affirm();
      case "success":
        return this.success();
      case "refuse":
        return this.refuse();
      case "angry":
        return this.angry();
      case "surprise":
        return this.surprise();
      case "sleep":
        return this.sleep();
      case "wake":
        return this.wake();
      default:
        throw new Error(`Unknown AvatarElement action: ${name}`);
    }
  }

  reset() {
    return this._resetToIdle();
  }

  _resetToIdle(notify = true) {
    this._resetExtensionEffects?.();
    this._inputWanted = false;
    ++this._transitionToken;
    this._cancelPendingWaits();
    this._boredRoutine = null;
    this._boredLookSpeed = null;
    this._sleeping = false;
    this._eyeNod = null;
    this._eyeBob = null;
    this._angryEyeDrop = null;
    this._surpriseShake = null;
    this.setState("idle", { notify, duration: notify ? 320 : 0 });
    return this;
  }

  setState(name, opts = {}) {
    if (!POSES[name]) throw new Error(`Unknown AvatarElement state: ${name}`);
    this._resumeFrames();
    this._state = name;
    this._sleeping = name === "sleep";
    if (name === "idle" && !opts.keepGazeLock) this._releaseExpressionLock();
    this._startMorph(
      POSES[name],
      opts.duration ?? (name === "surprise" ? 170 : 320),
      opts.ease || EASE.outQuint,
    );
    if (opts.notify !== false)
      this.dispatchEvent(new CustomEvent("face-state", { detail: { state: name } }));
    return this;
  }

  _startMorph(target, duration, ease) {
    this._fromPose = clonePose(this._pose);
    this._toPose = clonePose(target);
    // The input cursor sits in the middle: the eyes slide there and back
    // with the morph instead of jumping.
    this._centerFrom = this._center ?? 0;
    this._centerTo = this._state === "input" ? 1 : 0;
    if (Math.abs(this._centerTo - this._centerFrom) > 0.01 && duration > 0) {
      duration = CURSOR_MS;
      ease = EASE.outCubic;
    }
    this._morphStart = performance.now();
    this._morphDuration = Math.max(0, duration);
    this._morphEase = ease;
  }

  async success(opts = {}) {
    const fromDrag = !!opts.fromDrag;
    this.noteActivity();
    this._inputWanted = false;
    if (fromDrag) {
      ++this._transitionToken;
      this._expressionLock = true;
      this._eyeMicro.lX = this._eyeMicro.lY = 0;
      this._eyeMicro.rX = this._eyeMicro.rY = 0;
      this._wanderTarget.x = this._wanderTarget.y = 0;
      this._headCenteringUntil = performance.now() + 120;
      this._look.x = 0;
      this._look.y = 0;
    } else {
      if (!(await this._prepareExpression({ normalizePose: true, duration: 180, pause: 320 })))
        return;
    }
    const token = this._transitionToken;
    this.setState("happy", { duration: fromDrag ? 180 : 220, keepGazeLock: true });
    this._eyeBob = { start: performance.now(), duration: 620, amp: 8 };
    this._animateHead(
      [
        { transform: "translateY(0px)" },
        { transform: "translateY(-2.4px)", offset: 0.42 },
        { transform: "translateY(0px)" },
      ],
      760,
    );
    await this._wait(980);
    if (token !== this._transitionToken) return;
    this._eyeBob = null;
    if (this._state === "happy") await this._returnToIdle(520);
  }

  async angry(opts = {}) {
    const fromDrag = !!opts.fromDrag;
    this.noteActivity();
    this._inputWanted = false;
    if (fromDrag) {
      ++this._transitionToken;
      this._expressionLock = true;
      this._eyeMicro.lX = this._eyeMicro.lY = 0;
      this._eyeMicro.rX = this._eyeMicro.rY = 0;
      this._wanderTarget.x = this._wanderTarget.y = 0;
      this._headCenteringUntil = performance.now() + 120;
      this._look.x = 0;
      this._look.y = 0;
    } else {
      if (!(await this._prepareExpression({ normalizePose: true, duration: 180, pause: 320 })))
        return;
    }
    const token = this._transitionToken;
    this.setState("angry", { duration: fromDrag ? 180 : 280, keepGazeLock: true });
    this._angryEyeDrop = { start: performance.now(), duration: 680, amount: 4.8 };
    this._animateHead(
      [
        { transform: "translateY(0px)" },
        { transform: "translateY(2.6px)", offset: 0.46 },
        { transform: "translateY(0px)" },
      ],
      820,
    );
    await this._wait(980);
    if (token !== this._transitionToken) return;
    this._angryEyeDrop = null;
    if (this._state === "angry") await this._returnToIdle(500);
  }

  async surprise() {
    this.noteActivity();
    this._inputWanted = false;
    if (!(await this._prepareExpression({ normalizePose: true, duration: 180, pause: 320 })))
      return;
    const token = this._transitionToken;
    this._surpriseShake = null;
    const pre = { ...POSES.idle, w: 34, h: 36, rx: 18 };
    this._startMorph(pre, 235, EASE.inOutCubic);
    await this._wait(235);
    if (token !== this._transitionToken || this._state !== "idle") return;
    this.setState("surprise", { duration: 175, ease: EASE.outQuint, keepGazeLock: true });
    this._animateHead([{ transform: "scale(1)" }, { transform: "scale(1.035)" }], 175);
    await this._wait(175);
    if (token !== this._transitionToken || this._state !== "surprise") return;
    this._surpriseShake = { start: performance.now(), duration: 420 };
    await this._wait(420);
    if (token !== this._transitionToken) return;
    this._surpriseShake = null;
    if (this._state === "surprise") {
      this._animateHead([{ transform: "scale(1.035)" }, { transform: "scale(1)" }], 430);
      await this._returnToIdle(430, EASE.inOutCubic);
    }
  }

  async sleep() {
    if (this._sleeping) return;
    if (!(await this._prepareExpression({ normalizePose: true, duration: 160 }))) return;
    const token = this._transitionToken;
    this._blinkAnim = null;
    this._blink = 1;
    this._nextBlinkAt = performance.now() + 10000;
    this.setState("sleepy", { duration: 940, ease: EASE.inOutCubic, keepGazeLock: true });
    await this._wait(980);
    if (token !== this._transitionToken || this._state !== "sleepy") return;
    const reopen = { ...POSES.idle, topY: -22, bottomY: 36 };
    this._startMorph(reopen, 105, EASE.outQuint);
    await this._wait(120);
    if (token !== this._transitionToken || this._state !== "sleepy") return;
    this.setState("sleepy", { duration: 820, ease: EASE.inOutCubic, keepGazeLock: true });
    await this._wait(870);
    if (token !== this._transitionToken || this._state !== "sleepy") return;
    await this._wait(120);
    if (token !== this._transitionToken || this._state !== "sleepy") return;
    this._animateHead([{ transform: "translateY(0)" }, { transform: "translateY(4px)" }], 980);
    this._startMorph(POSES.sleep, 980, EASE.inOutCubic);
    this._state = "sleep";
    this.dispatchEvent(new CustomEvent("face-state", { detail: { state: "sleep" } }));
    this._sleeping = true;
    this._nextBlinkAt = performance.now() + 3200 + Math.random() * 2200;
  }

  async input(active = true) {
    this.noteActivity();
    if (active) {
      if (this._inputWanted || this._state === "input") return;
      this._inputWanted = true;
      if (!(await this._prepareExpression({ normalizePose: true, duration: 140 }))) return;
      if (!this._inputWanted) return;
      this.setState("input", { duration: 210, keepGazeLock: true });
    } else {
      this._inputWanted = false;
      ++this._transitionToken;
      if (this._state === "input") this.setState("idle", { duration: 260 });
      else this._releaseExpressionLock();
    }
  }

  _animateHead(frames, duration) {
    if (!this._headMotion.animate) return;
    const token = this._transitionToken;
    const anim = this._headMotion.animate(frames, {
      duration,
      easing: "cubic-bezier(.16,1,.3,1)",
      fill: "forwards",
    });
    anim.onfinish = () => {
      if (token === this._transitionToken) {
        this._headMotion.style.transform = frames[frames.length - 1].transform || "";
      }
    };
    return anim;
  }

  _wait(ms) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this._pendingWaits.delete(timer);
        resolve();
      }, ms);
      this._pendingWaits.set(timer, resolve);
    });
  }

  _cancelPendingWaits() {
    for (const [timer, resolve] of this._pendingWaits) {
      clearTimeout(timer);
      resolve();
    }
    this._pendingWaits.clear();
  }

  async _prepareExpression({ normalizePose = true, duration = 180, pause = 320 } = {}) {
    const token = ++this._transitionToken;
    this._expressionLock = true;
    this._eyeMicro.lX = this._eyeMicro.lY = 0;
    this._eyeMicro.rX = this._eyeMicro.rY = 0;
    this._wanderTarget.x = this._wanderTarget.y = 0;
    this._headCenteringUntil = performance.now() + duration + pause;
    // Leaving the typing cursor takes longer: the eyes slide back apart first.
    const fromCursor = (this._center ?? 0) > 0.01;
    if (normalizePose && this._state !== "idle") {
      this.setState("idle", { duration: Math.min(140, duration), keepGazeLock: true });
    }
    await this._wait(fromCursor ? Math.max(duration, CURSOR_MS) : duration);
    if (token !== this._transitionToken) return false;
    if (pause > 0) await this._wait(pause);
    return token === this._transitionToken;
  }

  async bored() {
    this.noteActivity();
    this._inputWanted = false;
    this._sleeping = false;
    if (!(await this._prepareExpression({ normalizePose: true, duration: 180, pause: 620 })))
      return;
    this._expressionLock = false;
    this._look.x = 0;
    this._look.y = 0;
    this._wander.x = 0;
    this._wander.y = 0;
    this._startBoredRoutine(performance.now());
  }

  _updateBored(now) {
    if (!this._boredRoutine) return false;
    if (now < this._boredRoutine.nextAt) return true;
    const step = this._boredRoutine.steps[this._boredRoutine.index];
    if (!step) {
      this._boredRoutine = null;
      this._boredLookSpeed = null;
      this._wanderTarget.x = this._wanderTarget.y = 0;
      return false;
    }
    this._wanderTarget.x = step.x;
    this._wanderTarget.y = step.y;
    this._boredLookSpeed = step.lookSpeed ?? null;
    this._boredRoutine.index += 1;
    this._boredRoutine.nextAt = now + step.hold;
    return true;
  }

  _releaseExpressionLock() {
    this._expressionLock = false;
    this._headCenteringUntil = 0;
  }

  _updateMorph(now) {
    if (!this._morphDuration) {
      this._pose = clonePose(this._toPose);
      this._center = this._centerTo ?? 0;
      return;
    }
    const t = clamp((now - this._morphStart) / this._morphDuration, 0, 1);
    const k = this._morphEase(t);
    this._center = lerp(this._centerFrom ?? 0, this._centerTo ?? 0, k);
    const p = {};
    for (const key of Object.keys(this._toPose))
      p[key] = lerp(this._fromPose[key], this._toPose[key], k);
    this._pose = p;
    if (t >= 1) this._morphDuration = 0;
  }

  _updateBlink(now) {
    if (this._sleeping || this._state === "input") return;
    if (this._blinkAnim) {
      const t = clamp((now - this._blinkAnim.start) / this._blinkAnim.duration, 0, 1);
      this._blink = t < 0.5 ? lerp(1, 0.08, t * 2) : lerp(0.08, 1, (t - 0.5) * 2);
      if (t >= 1) {
        this._blinkAnim = null;
        this._blink = 1;
        this._nextBlinkAt = now + 1900 + Math.random() * 2600;
      }
    } else if (!this._expressionLock && now >= this._nextBlinkAt) {
      this._blinkAnim = { start: now, duration: 150 + Math.random() * 70 };
    }
  }

  _updateLook(now, dt) {
    this._updateBored(now);
    const pointerFresh = now - this._pointer.lastMove < 900;
    const antennaGaze = this._gestureFx?.kind === "antenna-drag" && this._gestureFx.held;
    const gazeLocked = this._expressionLock && !antennaGaze;
    // Idle gaze: the eyes wander now and then. idle-gaze="false" (or
    // setIdleGaze(false)) keeps them looking straight ahead instead.
    const idleGaze =
      this._idleGaze ??
      String(this.getAttribute("idle-gaze") ?? "")
        .trim()
        .toLowerCase() !== "false";
    if (!idleGaze && !this._boredRoutine) this._wanderTarget.x = this._wanderTarget.y = 0;
    if (
      idleGaze &&
      !this._expressionLock &&
      !this._boredRoutine &&
      !this._sleeping &&
      this._state !== "input" &&
      now >= this._nextWanderAt
    ) {
      const ampX = 12 + Math.random() * 13;
      const ampY = 5 + Math.random() * 9;
      this._wanderTarget.x = (Math.random() * 2 - 1) * ampX;
      this._wanderTarget.y = (Math.random() * 2 - 1) * ampY;
      this._nextWanderAt = now + 1150 + Math.random() * 1900;
    }
    const draggingJelly = this._dragJelly.active || this._dragJelly.returning;
    const pointerMix =
      !gazeLocked &&
      !this._boredRoutine &&
      pointerFresh &&
      this._pointer.active &&
      !this._sleeping &&
      this._state !== "input"
        ? Math.pow(this._pointer.influence || 0, 1.6)
        : 0;
    let targetX = antennaGaze
      ? this._gestureFx.gazeX
      : gazeLocked
        ? 0
        : lerp(this._wanderTarget.x, this._pointer.x, pointerMix);
    let targetY = antennaGaze
      ? this._gestureFx.gazeY
      : gazeLocked
        ? 0
        : lerp(this._wanderTarget.y, this._pointer.y, pointerMix);
    // The eyes reach 48 sideways and 34 up or down, but not both at once: a
    // diagonal look would push them past the head's rounded corners.
    const reach = Math.hypot(targetX / 48, targetY / 34);
    if (reach > 1) {
      targetX /= reach;
      targetY /= reach;
    }
    const lookSpeed = antennaGaze
      ? 0.42
      : gazeLocked
        ? 0.4
        : draggingJelly
          ? 0.42
          : this._boredRoutine && this._boredLookSpeed != null
            ? this._boredLookSpeed
            : pointerMix > 0.05
              ? 0.28
              : 0.16;
    const kL = 1 - Math.pow(1 - clamp(lookSpeed, 0.02, 0.9), dt / 16.67);
    this._look.x = lerp(this._look.x, targetX, kL);
    this._look.y = lerp(this._look.y, targetY, kL);
    if (this._sleeping) {
      this._look.x *= 0.92;
      this._look.y *= 0.92;
    }
  }

  _updateHeadFollow(now, dt) {
    const pointerFresh = now - this._pointer.lastMove < 900;
    const pointerInRange =
      pointerFresh && this._pointer.active && (this._pointer.influence || 0) > 0.03;
    const headCentering = now < (this._headCenteringUntil || 0);
    const jellyBusy = this._dragJelly.active || this._dragJelly.returning;
    const canFollowPointer =
      pointerInRange &&
      !jellyBusy &&
      !this._sleeping &&
      !this._boredRoutine &&
      !headCentering &&
      !this._expressionLock;
    const srcX = canFollowPointer ? this._pointer.x : this._look.x;
    const srcY = canFollowPointer ? this._pointer.y : this._look.y;
    const nx = clamp(srcX / 48, -1, 1);
    const ny = clamp(srcY / 34, -1, 1);
    const diag = clamp(nx * ny, -1, 1);
    const targetRot = diag * 8;
    const targetX = canFollowPointer ? nx * 4.2 : 0;
    const targetY = canFollowPointer ? ny * 4.2 : 0;

    const dtS = Math.min(dt, 34) / 1000;
    const rotStiffness = canFollowPointer ? 70 : 56;
    const rotDamping = canFollowPointer ? 15 : 13;
    const aRot =
      (targetRot - this._headFollowPose.rot) * rotStiffness - this._headFollowVel.rot * rotDamping;
    this._headFollowVel.rot += aRot * dtS;
    this._headFollowPose.rot += this._headFollowVel.rot * dtS;
    const stiffness = canFollowPointer ? 95 : 80;
    const damping = canFollowPointer ? 16 : 14;
    const ax = (targetX - this._headFollowPose.x) * stiffness - this._headFollowVel.x * damping;
    const ay = (targetY - this._headFollowPose.y) * stiffness - this._headFollowVel.y * damping;
    this._headFollowVel.x += ax * dtS;
    this._headFollowVel.y += ay * dtS;
    this._headFollowPose.x += this._headFollowVel.x * dtS;
    this._headFollowPose.y += this._headFollowVel.y * dtS;

    if (!canFollowPointer) {
      if (Math.abs(this._headFollowPose.x) < 0.01 && Math.abs(this._headFollowVel.x) < 0.01) {
        this._headFollowPose.x = 0;
        this._headFollowVel.x = 0;
      }
      if (Math.abs(this._headFollowPose.y) < 0.01 && Math.abs(this._headFollowVel.y) < 0.01) {
        this._headFollowPose.y = 0;
        this._headFollowVel.y = 0;
      }
      if (Math.abs(this._headFollowPose.rot) < 0.01 && Math.abs(this._headFollowVel.rot) < 0.01) {
        this._headFollowPose.rot = 0;
        this._headFollowVel.rot = 0;
      }
    }

    if (this._headFollow) {
      const a = this._headFollowPose.rot.toFixed(2);
      const tx = this._headFollowPose.x.toFixed(2);
      const ty = this._headFollowPose.y.toFixed(2);
      setA(
        this._headFollow,
        "transform",
        `translate(${tx} ${ty}) translate(120 120) rotate(${a}) translate(-120 -120)`,
      );
    }
  }

  _draw(now) {
    const p = this._pose;
    let nodY = 0;
    let nodScaleY = 1;
    if (this._eyeNod) {
      const elapsed = now - this._eyeNod.start;
      let depth = 0;
      if (elapsed < 150) depth = elapsed / 150;
      else if (elapsed < 300) depth = 1 - (elapsed - 150) / 150;
      else if (elapsed < 450) depth = (elapsed - 300) / 150;
      else if (elapsed < 760) depth = 1 - (elapsed - 450) / 310;
      else {
        depth = 0;
        this._eyeNod = null;
      }
      depth = clamp(depth, 0, 1);
      nodY = 31 * depth;
      nodScaleY = 1 - 0.3 * depth;
    }

    let angryDropY = 0;
    if (this._angryEyeDrop) {
      const t = clamp((now - this._angryEyeDrop.start) / this._angryEyeDrop.duration, 0, 1);
      const settle = 1 - Math.exp(-5.2 * t) * Math.cos(8.6 * t);
      angryDropY = this._angryEyeDrop.amount * settle;
      if (t >= 1) angryDropY = this._angryEyeDrop.amount;
    }

    let emotionBobY = 0;
    if (this._eyeBob) {
      const t = clamp((now - this._eyeBob.start) / this._eyeBob.duration, 0, 1);
      const cycles = 2;
      emotionBobY = Math.sin(t * Math.PI * cycles * 2) * this._eyeBob.amp * (1 - 0.38 * t);
      if (t >= 1) this._eyeBob = null;
    }

    let surpriseScale = 1;
    if (this._surpriseShake) {
      const t = clamp((now - this._surpriseShake.start) / this._surpriseShake.duration, 0, 1);
      surpriseScale = 1 + 0.022 * Math.sin(t * Math.PI * 8) * (1 - 0.18 * t);
      if (t >= 1) this._surpriseShake = null;
    }

    const blinkH = Math.max(2.6, p.h * this._blink * nodScaleY * surpriseScale);
    const yAdjust = (p.h - blinkH) * 0.02;
    const cursorPeriod = 1060; // a text caret's pace: 530 ms on, 530 ms off
    const inputBlinkOn =
      this._state === "input" ? Math.floor(now / (cursorPeriod / 2)) % 2 === 0 : true;
    const inputPulseL = this._state === "input" ? (inputBlinkOn ? 1 : 0) : 1;
    const inputPulseR = inputPulseL;

    const jellyEyeOffset = (cx, cy) => {
      const j = this._dragJelly;
      const amount = Math.hypot(j.pullX, j.pullY);
      if (amount < 0.05) return { x: 0, y: 0 };
      const radius = (50 + amount * 0.8) * 0.92;
      const dx = cx - j.hotX;
      const dy = cy - j.hotY;
      const w = Math.exp(-(dx * dx + dy * dy) / (2 * radius * radius)) * 0.24;
      return { x: j.pullX * w, y: j.pullY * w };
    };

    // 1 = the cursor, 0 = a normal eye; in between it is changing.
    const cursor = clamp(this._center ?? 0, 0, 1);
    // The cursor's corner: the original 3, or half-round ends (rounded eyes).
    const cursorCorner =
      String(this.getAttribute("eye-style") || "")
        .trim()
        .toLowerCase() === "sharp"
        ? 3
        : p.w / 2;
    const setEye = (base, inputBase, top, bottom, side, cx, microX, microY, opacity) => {
      // While it changes to or from an eye, the cursor stays a rounded
      // rectangle whose corners grow into the eye's ellipse (no pointed
      // narrow ellipse on the way).
      const isInput = this._state === "input" || cursor > 0.001;
      const projectedX = cx + this._look.x + microX;
      const edgeDistance = side === "L" ? projectedX - 32 : 208 - projectedX;
      const edgeFactor = clamp(1 - edgeDistance / 58, 0, 1);
      const baseW = p.w * surpriseScale;
      const baseH = blinkH;
      const w = baseW * (1 - 0.22 * edgeFactor * edgeFactor);
      const h = baseH * (1 - 0.08 * edgeFactor * edgeFactor);
      const inwardShift = (baseW - w) * 0.58 * (side === "L" ? 1 : -1);

      if (isInput) {
        setA(base, "opacity", "0");
        setA(inputBase, "x", (-p.w / 2).toFixed(2));
        setA(inputBase, "y", (-p.h / 2 + yAdjust).toFixed(2));
        setA(inputBase, "width", p.w.toFixed(2));
        setA(inputBase, "height", p.h.toFixed(2));
        setA(inputBase, "rx", lerp(p.w / 2, cursorCorner, cursor).toFixed(2));
        setA(inputBase, "ry", lerp(p.h / 2, cursorCorner, cursor).toFixed(2));
        setA(inputBase, "opacity", opacity.toFixed(3));
      } else {
        setA(inputBase, "opacity", "0");
        setA(base, "cx", "0");
        setA(base, "cy", yAdjust.toFixed(2));
        setA(base, "rx", (w / 2).toFixed(2));
        setA(base, "ry", (h / 2).toFixed(2));
        setA(base, "opacity", opacity.toFixed(3));
      }
      const topY = p.topY;
      const bottomY = p.bottomY;
      const ta = side === "L" ? p.topAL : p.topAR;
      const ba = side === "L" ? p.bottomAL : p.bottomAR;
      setA(top, "y", (topY - 90).toFixed(2));
      setA(top, "height", "90");
      setA(top, "transform", `rotate(${ta.toFixed(2)} 0 ${topY.toFixed(2)})`);
      setA(bottom, "y", bottomY.toFixed(2));
      setA(bottom, "height", "90");
      setA(bottom, "transform", `rotate(${ba.toFixed(2)} 0 ${bottomY.toFixed(2)})`);
      const jelly = jellyEyeOffset(cx, 126);
      return `translate(${(cx + this._look.x + microX + jelly.x + (isInput ? 0 : inwardShift)).toFixed(2)} ${(126 + this._look.y + microY + jelly.y + nodY + angryDropY + emotionBobY).toFixed(2)})`;
    };

    const inputCenter = clamp(this._center ?? 0, 0, 1);
    const surpriseSpread =
      this._state === "surprise"
        ? 3.4 * EASE.outQuint(clamp((p.w - 34) / (POSES.surprise.w - 34), 0, 1))
        : 0;
    const leftCX = lerp(86 - surpriseSpread, 120, inputCenter);
    const rightCX = lerp(154 + surpriseSpread, 120, inputCenter);
    setA(
      this._leftEye,
      "transform",
      setEye(
        this._leftBase,
        this._leftInputBase,
        this._leftTop,
        this._leftBottom,
        "L",
        leftCX,
        this._eyeMicro.lX,
        this._eyeMicro.lY,
        inputPulseL,
      ),
    );
    setA(
      this._rightEye,
      "transform",
      setEye(
        this._rightBase,
        this._rightInputBase,
        this._rightTop,
        this._rightBottom,
        "R",
        rightCX,
        this._eyeMicro.rX,
        this._eyeMicro.rY,
        inputPulseR,
      ),
    );
  }

  _resumeFrames() {
    if (!this.isConnected || document.hidden || this._raf) return;
    this._running = true;
    this._framePaused = false;
    this._lastFrame = performance.now();
    this._raf = requestAnimationFrame(this._loop);
  }

  // Shapes designed as one, drawn by both eyes on top of each other: the
  // heart, the voice kit's circle and crossed ovals (and the morphs between
  // them), and the shape wait. While the two eyes overlap there, a skin
  // paints them as one surface; otherwise each eye's own shading shows a
  // seam. Eyes that only pass each other (spin, dizzy) stay two eyes.
  // margin: how close (avatar units) already counts as touching; the 3D head
  // draws the eyes a little larger on its curved face, so it asks early.
  _eyesAsOne(margin = 0) {
    if (
      !(
        this._loveFx ||
        this._voiceFx ||
        this._voiceExit ||
        this._leftBase?.hasAttribute("data-shape")
      )
    )
      return false;
    const parent = this._leftEye?.parentElement;
    if (!parent?.getCTM?.()) return false;
    const box = (eye) => {
      const b = eye.getBBox(),
        m = parent.getCTM().inverse().multiply(eye.getCTM());
      const xs = [],
        ys = [];
      for (const [x, y] of [
        [b.x, b.y],
        [b.x + b.width, b.y],
        [b.x, b.y + b.height],
        [b.x + b.width, b.y + b.height],
      ]) {
        xs.push(m.a * x + m.c * y + m.e);
        ys.push(m.b * x + m.d * y + m.f);
      }
      return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    };
    // The eye shapes themselves (their groups also hold the wide lid masks).
    const a = box(this._leftBase),
      c = box(this._rightBase);
    return (
      a.x1 + margin > c.x0 && c.x1 + margin > a.x0 && a.y1 + margin > c.y0 && c.y1 + margin > a.y0
    );
  }

  _canPauseFrames(now) {
    if (!this._sleeping || this._state !== "sleep") return false;
    if (now - this._morphStart < this._morphDuration) return false;
    if (this._dragJelly.active || this._dragJelly.returning) return false;
    if (this._waitingFx || this._inspectFx || this._failureFx || this._waryFx || this._refuseShake)
      return false;
    const animations = this._headMotion?.getAnimations?.() || [];
    return !animations.some(
      (animation) => animation.playState === "running" || animation.playState === "pending",
    );
  }

  _loop = (ts = performance.now()) => {
    if (!this._running || !this.isConnected) {
      this._raf = 0;
      return;
    }
    if (ts - this._lastFrame >= 33) {
      const dt = Math.min(66, ts - (this._lastFrame || ts - 33));
      this._lastFrame = ts;
      this._updateMorph(ts);
      this._updateBlink(ts);
      this._updateLook(ts, dt);
      this._updateHeadFollow(ts, dt);
      this._updateDragJelly(dt);
      this._draw(ts);
    }
    if (this._canPauseFrames(ts)) {
      this._framePaused = true;
      this._raf = 0;
      return;
    }
    this._raf = requestAnimationFrame(this._loop);
  };
}
