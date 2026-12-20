// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
// Skin 2309, Candy Gloss: Mirror Black's glass with its moving
// glints, painted in a candy gradient, with the flat eyes of 705 (Candy) and
// without the lower reflector. The look itself is in home-glass.js.
export const CANDY_GLOSS = {
  flatEye: "#310042",
  pigment: {
    axis: { x1: 0.235, y1: 0.036, x2: 0.7, y2: 0.96 },
    stops: [
      [0, "#ffda69"],
      [0.148, "#ff906a"],
      [0.302, "#ff477a"],
      [0.42, "#f52e87"],
      [0.55, "#c127c6"],
      [0.66, "#8b30ef"],
      [0.76, "#5654f2"],
      [0.89, "#2b8afa"],
      [1, "#58bdff"],
    ],
  },
};

// Repaints the head and the antenna ball with one fixed gradient, after the
// glass tuning has drawn them. `gradient` is native.js's gradient builder.
export function applyPigment(skin, pigment, gradient) {
  for (const key of ["base", "antenna"]) {
    const previous = skin.parts[key];
    previous.remove();
    skin.parts[key] = gradient(
      skin.defs,
      "linearGradient",
      previous.id,
      pigment.axis,
      pigment.stops,
    );
  }
  skin.tunedBase = true;
  // The glass's dark backing in the bevel turns neutral in screen mode, so the
  // contour highlights stay bright over the gradient.
  skin.layers.style.mixBlendMode = "screen";
}
