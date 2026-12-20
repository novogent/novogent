// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
import { registerAvatarExtension } from "./extension-host.js";
import { defineSettings } from "./settings.js";
import { setAttribute as setA } from "./shared.js";
import { wearsAntenna } from "../shapes.ts";

const SVG_NS = "http://www.w3.org/2000/svg";
// Where the ball rests, its size, and the spring that lets it trail behind the head.
const antennaSettings = defineSettings("antenna", {
  x: [120, 60, 180],
  y: [12, -40, 60],
  radius: [15, 2, 40],
  stiffness: [180, 5, 300],
  damping: [5.6, 0.5, 40],
});

/** Whether the ball shows: antenna="false" hides it, and most shapes never wear one. */
export const antennaShown = (instance) =>
  wearsAntenna(instance._shape?.name ?? "original") &&
  String(instance.getAttribute("antenna") ?? "")
    .trim()
    .toLowerCase() !== "false";

// instance._antennaLift moves the ball to the top of the current head shape.
function antennaHome(instance) {
  const { x, y } = antennaSettings(instance);
  return { x, y: y + (instance._antennaLift || 0) };
}

function ensureAntenna(instance, now) {
  if (instance._antennaDot?.isConnected && instance._antennaSpring) return true;

  const svg = instance.shadowRoot?.querySelector("svg");
  if (!svg || !instance._headMotion) return false;

  const home = antennaHome(instance);
  let dot = instance.shadowRoot.getElementById("antennaDot");
  if (!dot) {
    dot = document.createElementNS(SVG_NS, "circle");
    dot.id = "antennaDot";
    dot.setAttribute("cx", String(home.x));
    dot.setAttribute("cy", String(home.y));
    dot.setAttribute("r", String(antennaSettings(instance).radius));
    dot.setAttribute("fill", instance._head?.getAttribute("fill") || "#08090b");
    dot.setAttribute("aria-hidden", "true");
    dot.style.pointerEvents = "auto";
    svg.appendChild(dot);
  }

  instance._antennaDot = dot;
  instance._antennaSpring = {
    x: home.x,
    y: home.y,
    vx: 0,
    vy: 0,
    last: now,
    initialized: false,
  };
  return true;
}

function antennaTarget(instance) {
  const svg = instance.shadowRoot?.querySelector("svg");
  const headMatrix = instance._headMotion?.getScreenCTM?.();
  const svgMatrix = svg?.getScreenCTM?.();
  const home = antennaHome(instance);
  if (!svg || !headMatrix || !svgMatrix || typeof DOMPoint === "undefined") return home;

  try {
    const screenPoint = new DOMPoint(home.x, home.y).matrixTransform(headMatrix);
    const localPoint = screenPoint.matrixTransform(svgMatrix.inverse());
    return { x: localPoint.x, y: localPoint.y };
  } catch {
    return home;
  }
}

function updateAntenna(instance, now) {
  if (!ensureAntenna(instance, now)) return;

  const spring = instance._antennaSpring;
  const dot = instance._antennaDot;
  // A hidden ball cannot be tugged either.
  const shown = antennaShown(instance) ? "" : "none";
  if (dot.style.display !== shown) dot.style.display = shown;
  setA(dot, "r", String(antennaSettings(instance).radius));
  const target = antennaTarget(instance);

  if (instance._isReducedMotion?.()) {
    spring.x = target.x;
    spring.y = target.y;
    spring.vx = 0;
    spring.vy = 0;
    spring.last = now;
    spring.initialized = true;
  } else {
    if (!spring.initialized) {
      spring.x = target.x;
      spring.y = target.y;
      spring.last = now;
      spring.initialized = true;
    }

    const dt = Math.max(0.001, Math.min(0.05, (now - spring.last) / 1000 || 0.033));
    spring.last = now;

    const { stiffness, damping } = antennaSettings(instance);
    const ax = (target.x - spring.x) * stiffness - spring.vx * damping;
    const ay = (target.y - spring.y) * stiffness - spring.vy * damping;
    spring.vx += ax * dt;
    spring.vy += ay * dt;
    spring.x += spring.vx * dt;
    spring.y += spring.vy * dt;
  }

  setA(dot, "cx", spring.x.toFixed(2));
  setA(dot, "cy", spring.y.toFixed(2));
  setA(dot, "r", String(antennaSettings(instance).radius));
  setA(dot, "fill", instance._head?.getAttribute("fill") || "#08090b");
}

registerAvatarExtension({
  name: "antenna",
  draw(now) {
    updateAntenna(this, now);
  },
});
