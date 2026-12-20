// One still picture of a look, for the many small faces that would not be worth a live one each.
import { captureDrawing } from "./capture.js";

// The picture reaches past the 240 box on every side, for the largest antenna ball.
const MARGIN = 20,
  SIZE = 224;
const pictures = new Map();

async function paint(look, closed) {
  const { svg, styles, vars } = await captureDrawing((face) => {
    face.setAttribute("motion", "reduce");
    face.wear({ ...look, view: "2d", voiceLook: null });
  });
  if (closed)
    for (const side of ["left", "right"]) {
      svg.querySelector(`#${side}Base`)?.setAttribute("ry", "4");
      svg.querySelector(`#${side}Eye`)?.removeAttribute("clip-path");
    }
  svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  svg.setAttribute("viewBox", `${-MARGIN} ${-MARGIN} ${240 + 2 * MARGIN} ${240 + 2 * MARGIN}`);
  svg.setAttribute("width", SIZE);
  svg.setAttribute("height", SIZE);
  for (const [name, value] of vars) svg.style.setProperty(name, value);
  const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
  style.textContent = styles;
  svg.prepend(style);
  const image = new Image(SIZE, SIZE);
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  await image.decode();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  canvas.getContext("2d").drawImage(image, 0, 0, SIZE, SIZE);
  const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("avatar: the picture could not be painted.");
  return URL.createObjectURL(blob);
}

// One at a time, with a pause after each, so a page full of faces stays responsive.
let queue = Promise.resolve();
const pause = () => new Promise((done) => setTimeout(done, 0));

/** The address of the picture; looks that draw the same share one, and a failed one is tried again. */
export function pictureOf(look, { closed = false } = {}) {
  const { shape, tune, skin, color, eyeColor, eyeStyle, antenna } = look;
  const key = JSON.stringify([
    shape,
    tune,
    skin,
    skin ? null : color,
    eyeColor,
    eyeStyle,
    antenna,
    closed,
  ]);
  let picture = pictures.get(key);
  if (!picture) {
    picture = queue.then(() => paint(look, closed));
    queue = picture.then(pause, pause);
    pictures.set(key, picture);
    picture.catch(() => pictures.delete(key));
  }
  return picture;
}
