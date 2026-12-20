// What the face plays at each moment of a Bot's work. enter(moment) moves from one to the next:
// a waiting loop is only left where its motion is back at its start, an expression that ends
// while its moment goes on comes back now and then, and a loop already on screen keeps going.
import { AvatarElement } from "./extension-host.js";
import { reducedMotion } from "./shared.js";
import { BOT_STATES } from "@novogent/tokens";
import { MOMENT_EXPRESSIONS } from "../expressions.ts";

// Milliseconds after which a loop is back at its starting pose.
const SEAM = { default: 1600, wave: 1100, wrap: 2400 };
// Moments that are over once their expression has played.
const PASSING = new Set(["done", "error"]);
const CALM_MS = 6000;

const expressionOf = (face, moment, previous) => {
  const own = face._moments?.[moment];
  // Inside a spoken conversation the thinking loop grows out of the listening eye.
  if (!own && moment === "thinking" && (previous === "listening" || previous === "speaking"))
    return "waiting-bloom";
  return own ?? MOMENT_EXPRESSIONS[moment];
};

function startLoop(face, expression) {
  if (expression.startsWith("waiting"))
    return face.startWaiting({ variant: expression.slice("waiting-".length) || "spin" });
  if (expression === "listening") return face.startListening();
  if (expression === "speaking") return face.startSpeaking();
  return null;
}

// Waking opens closed eyes, so a face that is awake shuts them first.
function playOnce(face, expression) {
  if (expression === "wake" && !face._sleeping) face.setState("sleep", { duration: 0 });
  return Promise.resolve(face.play(expression));
}

function untilSeam(face) {
  const fx = face._waitingFx,
    period = SEAM[fx?.variant];
  if (!period || !fx.continuous || reducedMotion(face)) return 0;
  const left = period - ((performance.now() - fx.start) % period);
  return left < 50 ? 0 : left;
}

function show(face, moment, expression) {
  face._shownExpression = expression;
  if (expression === "idle") {
    face.reset();
    return;
  }
  // Expressions resolve when they finish; one that was cut short needs no answer.
  const playing = startLoop(face, expression);
  if (playing) {
    playing.catch(() => {});
    return;
  }
  const current = () => face._moment === moment && face._shownExpression === expression;
  const turn = (face._passing = PASSING.has(moment) ? {} : null);
  const passed = () => {
    if (turn && face._passing === turn) face._passing = null;
  };
  const again = () => {
    clearTimeout(face._momentTimer);
    if (current() && face.isConnected) show(face, moment, expression);
  };
  playOnce(face, expression).then(() => {
    passed();
    const stays =
      PASSING.has(moment) ||
      expression === "input" ||
      expression === "sleep" ||
      reducedMotion(face);
    if (current() && !stays) face._momentTimer = setTimeout(again, CALM_MS);
  }, passed);
}

AvatarElement.prototype.enter = function (moment) {
  if (!BOT_STATES.includes(moment))
    throw new Error(`Unknown avatar moment: ${moment}. Use one of ${BOT_STATES.join(", ")}.`);
  const previous = this._moment,
    expression = expressionOf(this, moment, previous);
  if (moment === previous && expression === this._shownExpression) return this;
  this._moment = moment;
  this._expressed = null;
  clearTimeout(this._momentTimer);
  // A finished or failed turn plays to its end, which is the resting face.
  if (expression === "idle" && this._passing) {
    this._shownExpression = expression;
    return this;
  }
  if (expression === this._shownExpression && !PASSING.has(moment)) return this;
  const wait = untilSeam(this);
  if (wait) this._momentTimer = setTimeout(() => show(this, moment, expression), wait);
  else show(this, moment, expression);
  return this;
};

// Expressions that go on until something else begins.
const ENDLESS = new Set(["idle", "input", "sleep", "doze"]);
const GLIMPSE_MS = 4200;

// Plays one expression over the moment the face is at, then goes back to that moment; one that has
// no end of its own is shown for a few seconds.
AvatarElement.prototype.express = function (expression) {
  clearTimeout(this._momentTimer);
  const turn = (this._expressed = {});
  const back = () => {
    if (this._expressed !== turn) return;
    const moment = this._moment ?? "idle";
    this._moment = this._shownExpression = null;
    this.enter(moment);
  };
  const glimpse = () => (this._momentTimer = setTimeout(back, GLIMPSE_MS));
  const loop = startLoop(this, expression);
  if (loop) {
    loop.catch(() => {});
    glimpse();
    return this;
  }
  const played = playOnce(this, expression);
  if (ENDLESS.has(expression)) {
    played.catch(() => {});
    glimpse();
  } else played.then(back, back);
  return this;
};
