// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
// Draws a look once on a hidden face and keeps its finished drawing.

export const EYES = [
  ["leftEye", 86, 126],
  ["rightEye", 154, 126],
];

/**
 * `dress` puts the look on the hidden face. `plain` takes the eyes out of the shape's own placement
 * and slant, for the 3D head, which places them itself.
 */
export async function captureDrawing(dress, { plain = false } = {}) {
  const el = document.createElement("ng-avatar");
  el.style.cssText = "position:fixed;left:-9999px;top:0;--face-size:240px";
  dress(el);
  if (plain) el._showPlainEyes();
  const skin = el.getAttribute("skin");
  el.setAttribute("aria-hidden", "true");
  document.body.append(el);
  const root = el.shadowRoot;
  // Painters are preloaded by the page, so a skin is usually in place within a
  // frame or two; check every frame instead of waiting a fixed time.
  for (let i = 0; i < 120; i++) {
    if (!skin || root.querySelector("svg defs linearGradient, svg defs radialGradient")) break;
    await new Promise((r) => requestAnimationFrame(r));
  }
  // Draw one frame ourselves: a background tab may never run the component's
  // own frames, and the first frame is what adds the antenna and the standard
  // (flattened) head outline.
  for (let i = 0; i < 3; i++) el._draw?.(performance.now());
  // That frame changes the outline, and the skin re-traces its highlight
  // ribbons from it right afterwards; let that happen before copying.
  for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r));
  const styles = [...root.querySelectorAll("style")].map((s) => s.textContent).join("\n");
  const svg = root.querySelector("svg").cloneNode(true);
  // Paint a skin uses only in the 3D view (the terminal skins' lined eyes).
  for (const n of svg.querySelectorAll("[data-skin-3d-fill]"))
    n.style.setProperty("fill", n.getAttribute("data-skin-3d-fill"));
  const vars = [...el.style]
    .filter((p) => p.startsWith("--"))
    .map((p) => [p, el.style.getPropertyValue(p)]);
  el.remove();
  // Freeze the neutral pose: no blink, no look offset, no idle sway.
  for (const id of ["dragMotion", "headFollow", "headMotion"]) {
    const n = svg.querySelector("#" + id);
    n?.removeAttribute("transform");
    n?.removeAttribute("style");
  }
  for (const [id, x, y] of EYES)
    svg.querySelector("#" + id)?.setAttribute("transform", `translate(${x} ${y})`);
  // The 3D head places the eyes itself, so the shape's own placement comes off again.
  const shapeEyes = svg.querySelector("#shapeEyes");
  if (plain && shapeEyes) {
    shapeEyes.replaceWith(...shapeEyes.childNodes);
  }
  const eyeLids = { Top: -96, Bottom: 36 };
  for (const side of ["left", "right"])
    for (const [k, y] of Object.entries(eyeLids)) {
      const n = svg.querySelector(`#${side}${k}`);
      n?.setAttribute("y", y);
      n?.setAttribute("height", 60);
      n?.setAttribute("transform", `rotate(0 0 ${k === "Top" ? -36 : 36})`);
    }
  return { styles, svg, vars };
}
