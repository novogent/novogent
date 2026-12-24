// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
// The expressions fly-left, fly-right, fly-up, fly-down, sneeze, puppy-eyes,
// doze and beat. Their players (src/expressions/) download the first time one
// of them plays.
//
// Switching follows the rule of every other expression: whatever runs stops at
// once and eases back to rest, a short pause, then the next one starts. Only
// one thing drives the face at a time.
import { AvatarElement, registerAvatarExtension } from "./extension-host.js";
import { endBuiltInAction } from "./expressions.js";
import { reducedMotion, RESTING_EYES as IDLE } from "./shared.js";

const proto = AvatarElement.prototype;
// action → [player, what it is asked to play]
const KIND = {
  "fly-left": ["fly", "left"],
  "fly-right": ["fly", "right"],
  "fly-up": ["fly", "up"],
  "fly-down": ["fly", "down"],
  sneeze: ["sneeze", ""],
  "puppy-eyes": ["more", "puppy-eyes"],
  doze: ["more", "doze"],
  beat: ["more", "beat"],
  "progress-eyes": ["more", "progress-eyes"],
};
const OURS = new Set(Object.keys(KIND));
const SETTLE_MS = 320,
  SETTLE_MAX = 900;

let loading = null;
const loadPlayers = () =>
  (loading ||= Promise.all([
    import("./expressions/fly.js"),
    import("./expressions/sneeze.js"),
    import("./expressions/more.js"),
  ]).then(([fly, sneeze, more]) => ({ fly, sneeze, more })));

const players = new WeakMap();
function playersOf(face, mods) {
  let set = players.get(face);
  if (!set) {
    const all = [];
    const ctx = { busy: () => all.some((player) => player.running()) };
    set = {
      fly: mods.fly.create(ctx),
      sneeze: mods.sneeze.create(ctx),
      more: mods.more.create(ctx),
    };
    all.push(set.fly, set.sneeze, set.more);
    for (const player of all) player.attach(face);
    players.set(face, set);
  }
  return set;
}
const list = (set) => [set.fly, set.sneeze, set.more];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const moving = (face) => {
  const set = players.get(face);
  return !!set && list(set).some((player) => player.active() || player.running());
};

// Stop ours, let the face ease back, then hand it over.
async function settle(face, set) {
  const all = list(set),
    start = performance.now();
  await wait(SETTLE_MS);
  while (all.some((player) => player.active()) && performance.now() - start < SETTLE_MAX)
    await wait(30);
}

async function playMore(face, action) {
  const token = (face._moreToken = (face._moreToken || 0) + 1);
  // With reduced motion these expressions (all movement) do not play.
  if (reducedMotion(face)) return;
  // Everything up to the first wait runs inside play(), before the runtime
  // records this action, so ending the previous one cannot end this one.
  const loaded = players.get(face),
    before = loaded ? list(loaded) : [];
  const wasOurs = before.some((p) => p.active());
  for (const p of before) p.stop();
  // Another action still on the face (waiting, voice, love, a smaller expression...)
  // ends quietly and eases back.
  const busyBefore = !!(
    (face._state && face._state !== "idle") ||
    face._waitingFx ||
    face._voiceFx ||
    face._loveFx ||
    face._randomFx ||
    (!wasOurs && face._expressionLock)
  );
  if (busyBefore) {
    const look = { ...face._look };
    endBuiltInAction(face);
    Object.assign(face._look, look);
    if (face._state !== "idle")
      face.setState("idle", { duration: 140, notify: false, keepGazeLock: true });
    else face._startMorph?.(IDLE, 140, (t) => 1 - Math.pow(1 - t, 5));
    face._headMotion?.getAnimations?.().forEach((animation) => animation.cancel());
  }
  const mods = await loadPlayers();
  if (token !== face._moreToken || !face.isConnected) return;
  const set = playersOf(face, mods),
    all = list(set),
    [kind, arg] = KIND[action],
    player = set[kind];
  if (wasOurs || busyBefore) {
    await settle(face, set);
    if (token !== face._moreToken) return;
  }
  for (const p of all) p.release();
  player.play(arg);
  // The action ends when its player has finished.
  while (player.running()) {
    await wait(50);
    // Cut short by another call: stay unfinished until that call has started,
    // so this action is reported as cancelled, not as ended.
    if (token !== face._moreToken) {
      await face._moreHandoff;
      return;
    }
  }
}

registerAvatarExtension({
  name: "more-expressions",
  actions: Object.fromEntries(
    [...OURS].map((action) => [
      action,
      function () {
        return playMore(this, action);
      },
    ]),
  ),
});

// Any other call while one of ours is moving: ours stops and eases back first,
// then the call goes ahead (it returns a promise in that case).
async function handBack(face) {
  face._moreToken = (face._moreToken || 0) + 1;
  const set = players.get(face);
  for (const p of list(set)) p.stop();
  await settle(face, set);
  for (const p of list(set)) p.release();
}
// Numbers each call, so one that waited for ours to stop gives way to a call made meanwhile.
const newCall = (face) => (face._latestCall = (face._latestCall || 0) + 1);
for (const method of [
  "play",
  "startWaiting",
  "startListening",
  "startSpeaking",
  "input",
  "sleep",
]) {
  const base = proto[method];
  if (typeof base !== "function") continue;
  proto[method] = function (...args) {
    if (method === "input" && args[0] === false) return base.apply(this, args);
    const call = newCall(this);
    if (
      method === "play" &&
      OURS.has(
        String(args[0] ?? "")
          .trim()
          .toLowerCase(),
      )
    )
      return base.apply(this, args);
    if (!moving(this)) return base.apply(this, args);
    let result;
    const begun = handBack(this).then(() => {
      if (call !== this._latestCall) return;
      result = base.apply(this, args);
    });
    this._moreHandoff = begun.catch(() => {});
    return begun.then(() => result);
  };
}
// reset() is immediate: ours stops at once.
const baseReset = proto.reset;
proto.reset = function (...args) {
  newCall(this);
  const set = players.get(this);
  if (set && moving(this)) {
    this._moreToken = (this._moreToken || 0) + 1;
    for (const p of list(set)) {
      p.stop();
      p.release();
    }
  }
  return baseReset.apply(this, args);
};
