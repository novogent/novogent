// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
// The expressions puppy-eyes, doze, beat and progress-eyes, loaded on first use by
// big-expressions.js. One player per face (create).
// ctx.busy(): is any other player of the same face still moving.
import { clamp, lerp } from "../shared.js";

export function create(ctx) {
  let raf = 0;
  const wake = () => {
    if (!raf) {
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
  };
  const TAU = Math.PI * 2;
  const ease = (t) => {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };
  const ramp = (x, a, b) => ease((x - a) / (b - a)); // 0 → 1 between a and b
  const bell = (x, a, b) => (x <= a || x >= b ? 0 : Math.sin((Math.PI * (x - a)) / (b - a))); // 0 → 1 → 0
  const envOf = (ms, dur, inMs, outMs) => ramp(ms, 0, inMs) * (1 - ramp(ms, dur - outMs, dur));

  // The component's own eye shapes (its POSES).
  const IDLE = {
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
  const HAPPY = { ...IDLE, w: 58, h: 58, rx: 29, bottomY: 0 };
  const SLEEP = { ...IDLE, w: 58, h: 56, rx: 28, topY: 7, bottomY: 14 };
  const mix = (a, b, k) =>
    Object.fromEntries(Object.keys(a).map((key) => [key, lerp(a[key], b[key] ?? a[key], k)]));
  const sized = (p, s) => ({
    ...p,
    w: p.w * s,
    h: p.h * s,
    rx: p.rx * s,
    topY: p.topY * s,
    bottomY: p.bottomY * s,
  });
  const blinkInto = (p, k) =>
    k > 0 ? mix(p, { ...p, topY: 9 * (p.h / 58), bottomY: 12 * (p.h / 58) }, k) : p; // a quick shut

  // ---------------------------------------------------------------- expressions
  // out(ms, P, d) → { pose, eyes: [[lx, ly], [rx, ry]], x, y, sx, sy, yaw, pitch, ant: [x, y] }
  // d = ±1 (direction, for the ones that have one). x/y: head move; yaw/pitch: 3D
  // turn (the flat face fakes yaw by sliding the eyes).
  const EXPR = {
    puppy: {
      sliders: [
        ["big", 0, 30, 1, 15],
        ["angle", 0, 25, 1, 20],
        ["lower", 0, 15, 1, 9],
        ["lidTop", 0, 100, 1, 66],
        ["lidBot", 0, 100, 1, 100],
        ["dur", 1500, 5000, 100, 2800],
      ],
      out(ms, P) {
        const e = envOf(ms, P.dur, 350, 450),
          t = ms / 1000,
          s = 1 + (P.big / 100) * e;
        let pose = sized(
          {
            ...IDLE,
            topY: lerp(-36, (-36 * P.lidTop) / 100, e),
            bottomY: lerp(36, (36 * P.lidBot) / 100, e),
            topAL: -P.angle * e,
            topAR: P.angle * e,
          },
          s,
        );
        pose = blinkInto(pose, bell(ms, P.dur * 0.5, P.dur * 0.5 + 320));
        const q = 0.5 * Math.sin(TAU * 14 * t) * e,
          sway = Math.sin(TAU * 0.9 * t) * e;
        return {
          pose,
          eyes: [
            [q, -7 * e],
            [q, -7 * e],
          ],
          x: 1.8 * sway,
          y: P.lower * e,
          yaw: 3 * sway,
          pitch: -1.2 * P.lower * e,
          ant: [0, 3 * e],
        };
      },
    },
    doze: {
      sliders: [
        ["times", 1, 3, 1, 2],
        ["cycle", 1500, 5000, 100, 5000],
        ["closeEnd", 30, 95, 1, 80],
        ["closeCurve", 50, 250, 5, 75],
        ["fight", 0, 60, 1, 37],
        ["fightAt", 5, 80, 1, 30],
        ["fightLen", 5, 50, 1, 18],
        ["joltAt", 40, 98, 1, 80],
        ["droop", 0, 20, 1, 12],
        ["sinkCurve", 50, 250, 5, 140],
        ["deeper", 0, 60, 1, 25],
        ["jolt", 0, 150, 5, 100],
        ["wakeBig", 0, 30, 1, 12],
        ["eyeDown", 0, 10, 1, 4],
        ["antDrop", 0, 10, 1, 3],
        ["lidTop", 0, 100, 1, 100],
        ["lidBot", 0, 100, 1, 100],
        ["backMs", 200, 1500, 50, 500],
      ],
      total: (P) => P.times * P.cycle + P.backMs,
      out(ms, P) {
        const C = P.cycle,
          i = Math.min(P.times - 1, Math.floor(ms / C)),
          c = ms - i * C,
          end = ms >= P.times * C;
        const depth = 1 + (P.deeper / 100) * i,
          J = P.jolt / 100,
          joltAt = (P.joltAt / 100) * C;
        const closeEnd = Math.min((P.closeEnd / 100) * C, joltAt);
        let s,
          wake = 0;
        if (end) s = 0;
        else if (c < joltAt) s = Math.pow(clamp(c / joltAt, 0, 1), P.sinkCurve / 100) * depth; // the head sinks the whole time
        else {
          const x = (c - joltAt) / (C - joltAt);
          s = depth * (1 - ease(Math.min(1, x * 4))) - 0.35 * J * bell(x, 0, 0.7);
          wake = bell(x, 0, 0.9) * J;
        }
        // Heavy lids: closing over closeEnd, one fight back open, shut until the jolt.
        const f0 = (P.fightAt / 100) * C,
          f1 = f0 + (P.fightLen / 100) * C;
        const lid =
          end || c >= joltAt
            ? 0
            : clamp(
                Math.pow(clamp(c / closeEnd, 0, 1), P.closeCurve / 100) -
                  (P.fight / 100) * bell(c, f0, f1),
                0,
                1,
              );
        // The eye while still awake (lid sliders), closing into the component's sleep slit.
        const awake = { ...IDLE, topY: (-36 * P.lidTop) / 100, bottomY: (36 * P.lidBot) / 100 };
        let pose = mix(mix(IDLE, awake, ramp(ms, 0, 300)), SLEEP, lid);
        const big = 1 + P.wakeBig / 100;
        if (wake)
          pose = mix(
            pose,
            {
              ...IDLE,
              w: 54 * big,
              h: 58 * big,
              rx: 27 * big,
              topY: -36 * big - 4,
              bottomY: 36 * big + 4,
            },
            wake,
          );
        const back = 1 - ramp(ms, P.times * C, P.times * C + P.backMs);
        const sd = Math.max(0, s);
        return {
          pose: mix(IDLE, pose, back),
          eyes: [
            [0, P.eyeDown * sd * back],
            [0, P.eyeDown * sd * back],
          ],
          y: P.droop * s * back,
          pitch: -1.1 * P.droop * s * back,
          sx: 1 + 0.02 * wake,
          sy: 1 + 0.02 * wake,
          ant: [0, (P.antDrop * sd - 5 * wake) * back],
        };
      },
    },
    beat: {
      dir: true,
      loop: true,
      sliders: [
        ["bpm", 40, 160, 2, 86],
        ["nod", 0, 12, 1, 6],
        ["sway", 0, 10, 1, 7],
        ["lidTop", 0, 100, 1, 100],
        ["lidBot", 0, 100, 1, 0],
        ["dur", 2000, 10000, 100, 5600],
      ],
      out(ms, P, d) {
        const e = envOf(ms, P.dur, 300, 400),
          b = (ms * P.bpm) / 60000;
        const groove = (p) => {
          p = ((p % 1) + 1) % 1;
          return p < 0.22 ? ease(p / 0.22) : 1 - ease((p - 0.22) / 0.55);
        }; // per beat: a quick eased dip, an eased return, a short rest
        const hit = groove(b) * e,
          off = groove(b + 0.5) * e,
          sway = Math.sin(Math.PI * b) * e;
        const smile = { ...HAPPY, topY: (-36 * P.lidTop) / 100, bottomY: (36 * P.lidBot) / 100 }; // default = the component's happy arc
        return {
          pose: mix(IDLE, smile, e),
          eyes: [
            [0, 0],
            [0, 0],
          ],
          x: d * P.sway * sway,
          y: P.nod * hit,
          sx: 1 + 0.015 * hit,
          sy: 1 - 0.02 * hit,
          yaw: d * P.sway * 1.6 * sway,
          pitch: -1.2 * P.nod * hit,
          ant: [d * P.sway * 0.5 * sway, -5 * off],
        };
      },
    },
    progress: {
      sliders: [
        ["thick", 8, 30, 1, 13],
        ["stutter", 0, 100, 5, 60],
        ["dur", 1500, 6000, 100, 3400],
      ],
      out(ms, P) {
        const FULL = 60,
          MIN = 24,
          T = P.thick,
          fillEnd = P.dur - 800;
        const squash = ramp(ms, 0, 200),
          draw = ramp(ms, 200, 400); // first the lids close to a bar, then it draws in
        const u = clamp((ms - 400) / (fillEnd - 400), 0, 1),
          n = 4;
        const pr = lerp(u, u - Math.sin(TAU * n * u) / (TAU * n), P.stutter / 100); // a staircase: pauses along the way
        const w = lerp(MIN, FULL, clamp(pr, 0, 1));
        // A band of the eye between the lids: a rounded bar, grown from its left end.
        // The eye is kept no taller than its width allows (normal proportions), or
        // the 3D head takes a thin eye for one seen edge-on and moves it to the rim.
        const hOf = (w) => Math.max(T + 2, Math.min(58, (w * 58) / 54));
        let bar = { ...IDLE, w, h: hOf(w), rx: w / 2, topY: -T / 2, bottomY: T / 2 };
        bar = blinkInto(bar, bell(ms, fillEnd + 60, fillEnd + 300));
        const back = ramp(ms, P.dur - 450, P.dur);
        // From the normal eye: it squashes into the bar and draws in to its left
        // end (still a bar, never a small round eye), then fills to the right.
        const flat = { ...IDLE, topY: -T / 2, bottomY: T / 2 }; // the normal eye, lids closed to a bar
        const pose = ms < 200 ? mix(IDLE, flat, squash) : ms < 400 ? mix(flat, bar, draw) : bar;
        const ex =
          (ms < 200
            ? 0
            : ms < 400
              ? lerp((54 - FULL) / 2, (w - FULL) / 2, draw) * draw
              : (w - FULL) / 2) *
          (1 - back);
        return {
          pose: mix(pose, IDLE, back),
          eyes: [
            [ex, 0],
            [ex, 0],
          ],
        };
      },
    },
  };

  // ---------------------------------------------------------------- settings
  const defaults = () =>
    Object.fromEntries(
      Object.entries(EXPR).map(([n, e]) => [
        n,
        Object.fromEntries(e.sliders.map((s) => [s[0], s[4]])),
      ]),
    );
  const S = { expr: "puppy", dir: 1, sets: defaults() };
  const totalOf = (name, P) => (EXPR[name].total ? EXPR[name].total(P) : P.dur);

  const faces = [];

  // ---------------------------------------------------------------- engine
  const CH = ["x", "y", "sx", "sy", "yaw", "pitch", "lx", "ly", "rx", "ry", "ax", "ay"];
  const REST = { sx: 1, sy: 1 };
  const ch = Object.fromEntries(CH.map((c) => [c, { v: REST[c] ?? 0, vel: 0 }]));
  const val = (c) => ch[c].v;
  let clock = 0,
    last = performance.now(),
    run = null,
    pending = null,
    resetUntil = 0,
    curPose = IDLE;
  const RESET_MS = 260,
    PAUSE_MS = 260; // switching rule: ease back, pause, then start

  function lockFaces(on) {
    for (const { el } of faces) {
      if (on) {
        el.noteActivity?.();
        el._boredRoutine = null;
        el._look.x = el._look.y = 0;
        if (el._wanderTarget) el._wanderTarget.x = el._wanderTarget.y = 0;
        el._expressionLock = true;
        el._nextBlinkAt = Infinity;
        el._blinkAnim = null;
        el._blink = 1;
      } else {
        el._expressionLock = false;
        el._releaseExpressionLock?.();
        el._nextBlinkAt = performance.now() + 900;
      }
    }
  }
  const atRest = () => CH.every((c) => Math.abs(ch[c].v - (REST[c] ?? 0)) < 0.02);
  function start() {
    lockFaces(true);
    if (run || !atRest()) {
      run = null;
      resetUntil = clock + RESET_MS;
      pending = { at: clock + RESET_MS + PAUSE_MS };
      for (const f of faces) {
        f.el._startMorph(IDLE, 140, (x) => 1 - Math.pow(1 - x, 5));
        f.poseKey = "reset";
      } // eyes back in 140 ms
    } else begin();
  }
  function begin() {
    run = { name: S.expr, start: clock, dir: S.dir };
    pending = null;
    lockFaces(true);
  }
  function stop() {
    if (!run && !pending) return;
    run = null;
    pending = null;
    resetUntil = clock + RESET_MS; // ease back to rest
    for (const f of faces) {
      f.el._startMorph(IDLE, 140, (x) => 1 - Math.pow(1 - x, 5));
      f.poseKey = "reset";
    }
    setTimeout(() => {
      if (!run && !pending && !ctx.busy()) lockFaces(false);
    }, 500);
  }

  function step(dt) {
    clock += dt;
    if (pending && clock >= pending.at) begin();
    let O = null;
    if (run) {
      const P = S.sets[run.name],
        ms = clock - run.start;
      if (ms >= totalOf(run.name, P)) {
        run = null;
        setTimeout(() => {
          if (!run && !pending && !ctx.busy()) lockFaces(false);
        }, 400);
      } else O = EXPR[run.name].out(ms, P, run.dir);
    }
    const T = O
      ? {
          x: O.x ?? 0,
          y: O.y ?? 0,
          sx: O.sx ?? 1,
          sy: O.sy ?? 1,
          yaw: O.yaw ?? 0,
          pitch: O.pitch ?? 0,
          lx: O.eyes[0][0],
          ly: O.eyes[0][1],
          rx: O.eyes[1][0],
          ry: O.eyes[1][1],
          ax: O.ant?.[0] ?? 0,
          ay: O.ant?.[1] ?? 0,
        }
      : null;
    const s = dt / 1000;
    for (const c of CH) {
      const x = ch[c];
      if (T && clock >= resetUntil) {
        x.vel = (T[c] - x.v) / Math.max(s, 1e-3);
        x.v = T[c];
        continue;
      } // played as it is
      const target = REST[c] ?? 0;
      x.vel += (-(x.v - target) * 420 - x.vel * 41) * s;
      x.v += x.vel * s; // eased back to rest
    }
    if (O) curPose = O.pose;
  }

  const active = () => !!(run || pending || !atRest());
  function hook3d(f) {
    const av = f.el._view3dState?.avatar;
    if (!av || av.__m) return;
    const orig = av.pose.bind(av);
    av.pose = (p) => {
      if (!active()) return orig(p);
      const el = f.el,
        lock = el._expressionLock,
        hc = el._headCenteringUntil;
      el._expressionLock = false;
      el._headCenteringUntil = 0;
      try {
        return orig({
          yaw: clamp(val("yaw"), -22, 22),
          pitch: clamp(val("pitch"), -15, 15),
          gazeX: 0,
          gazeY: 0,
        });
      } finally {
        el._expressionLock = lock;
        el._headCenteringUntil = hc;
      }
    };
    av.__m = true;
  }
  function hookAntenna(f) {
    const dot = f.el._antennaDot;
    if (!dot || dot.__m) return;
    const set = dot.setAttribute.bind(dot);
    dot.setAttribute = (n, v) => {
      if (f.driving && (n === "cx" || n === "cy"))
        v = (+v + (n === "cx" ? val("ax") : val("ay"))).toFixed(2);
      return set(n, v);
    };
    dot.__m = true;
  }

  function apply() {
    const on = active();
    for (const f of faces) {
      if (f.is3d) hook3d(f);
      hookAntenna(f);
      const el = f.el,
        m = el._eyeMicro;
      if (el._dragJelly.active) continue; // a real drag wins
      if (!on) {
        if (f.driving) {
          f.driving = false;
          el._headMotion.style.transform = "";
          m.lX = m.rX = m.lY = m.rY = 0;
          el._startMorph(IDLE, 200, (x) => x);
          f.poseKey = "";
        }
        continue;
      }
      f.driving = true;
      // Flat face: no real turn, so a yaw slides the head a little and the eyes more.
      const yaw = f.is3d ? 0 : val("yaw");
      const hm = el._headMotion;
      hm.style.transformBox = "view-box";
      hm.style.transformOrigin = "120px 128px";
      hm.style.transform = `translate(${(val("x") + 0.22 * yaw).toFixed(2)}px, ${val("y").toFixed(2)}px) scale(${val("sx").toFixed(4)}, ${val("sy").toFixed(4)})`;
      m.lX = val("lx") + 0.45 * yaw;
      m.lY = val("ly");
      m.rX = val("rx") + 0.45 * yaw;
      m.rY = val("ry");
      if (run && clock >= resetUntil) {
        const p = curPose,
          key = [p.w, p.h, p.topY, p.bottomY, p.topAL, p.topAR].map((v) => v.toFixed(1)).join();
        if (key !== f.poseKey) {
          f.poseKey = key;
          el._startMorph(p, 30, (x) => x);
        }
      }
      el._resumeFrames?.();
    }
  }
  // Flat only, after its draw: with a faked turn the near eye narrows a little
  // and the far one widens (as the other expressions do).
  function installDraw(f) {
    const R = f.R,
      base = f.el._draw.bind(f.el);
    const scaleRx = (side, k) => {
      const b = R.getElementById(side + "Base");
      if (b) b.setAttribute("rx", (+b.getAttribute("rx") * k).toFixed(2));
    };
    f.el._draw = (now) => {
      base(now);
      if (!f.driving || f.is3d) return;
      const y = val("yaw");
      if (Math.abs(y) < 0.05) return;
      scaleRx(y > 0 ? "right" : "left", 1 - Math.abs(y) * 0.012);
      scaleRx(y > 0 ? "left" : "right", 1 + Math.abs(y) * 0.007);
    };
  }

  function frame(now) {
    const dt = Math.min(40, now - last);
    last = now;
    let left = dt;
    while (left > 0) {
      const s = Math.min(8, left);
      step(s);
      left -= s;
    }
    for (let k = faces.length - 1; k >= 0; k--) if (!faces[k].el.isConnected) faces.splice(k, 1);
    apply();
    raf = running() || active() ? requestAnimationFrame(frame) : 0;
  }

  const NAMES = { "puppy-eyes": "puppy", doze: "doze", beat: "beat", "progress-eyes": "progress" };
  function attach(el) {
    if (el.__moreFace) return;
    const f = {
      el,
      get is3d() {
        return (
          String(el.getAttribute("view") || el._viewWanted || "2d")
            .trim()
            .toLowerCase() === "3d"
        );
      },
      R: el.shadowRoot,
      driving: false,
      poseKey: "",
    };
    el.__moreFace = f;
    faces.push(f);
    installDraw(f);
  }
  function play(action, dir = 1) {
    wake();
    const n = NAMES[action];
    if (!n) return;
    S.expr = n;
    S.dir = dir;
    start();
  }

  // Still moving? and hand the face back at once (see fly.js).
  function release() {
    run = null;
    pending = null;
    resetUntil = 0;
    for (const c of CH) {
      ch[c].v = REST[c] ?? 0;
      ch[c].vel = 0;
    }
    apply(); // not active any more: every face it drove is reset here
  }

  const running = () => !!(run || pending);
  return {
    attach,
    play,
    stop: (...a) => {
      wake();
      return stop(...a);
    },
    active,
    release,
    running,
  };
}
