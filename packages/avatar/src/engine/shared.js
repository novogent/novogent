// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
/** Helpers every module of the engine draws with. */
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const clamp01 = (value) => clamp(value, 0, 1);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (value) => {
  const t = clamp01(value);
  return t * t * (3 - 2 * t);
};

/** Writes an attribute only when it changes: an equal write still costs a style, layout and paint pass. */
export const setAttribute = (node, name, value) => {
  if (node.getAttribute(name) !== value) node.setAttribute(name, value);
};

/** The typing cursor's neutral counterpart: the resting eyes every expression starts and ends with. */
export const RESTING_EYES = Object.freeze({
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
});

export const emitFaceState = (face, state) =>
  face.dispatchEvent(new CustomEvent("face-state", { detail: { state } }));

// Asked every frame by every face: the query is made once and its `matches` follows the setting.
let reduceQuery;

/** Whether the face must keep still: its own `motion` attribute first, then the system's setting. */
export function reducedMotion(face) {
  const asked = String(face.getAttribute("motion") || "auto")
    .trim()
    .toLowerCase();
  if (asked === "reduce") return true;
  if (asked === "full") return false;
  reduceQuery ??=
    typeof window !== "undefined"
      ? (window.matchMedia?.("(prefers-reduced-motion: reduce)") ?? null)
      : null;
  return reduceQuery?.matches === true;
}
