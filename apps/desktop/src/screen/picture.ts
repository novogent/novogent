import type { ScreenPicture } from "../shared/screen.ts";
import type { Box, Pair, Point } from "./corners.ts";

export type Tool = "box" | "arrow" | "blur";
export interface Mark extends Pair {
  tool: Tool;
}

/** The picture as a canvas takes it: red and blue change places, and every pixel is solid. */
export function canvasPixels({ pixels }: ScreenPicture): Uint8ClampedArray<ArrayBuffer> {
  const turned = new Uint8ClampedArray(pixels.length);
  for (let at = 0; at < pixels.length; at += 4) {
    turned[at] = pixels[at + 2] ?? 0;
    turned[at + 1] = pixels[at + 1] ?? 0;
    turned[at + 2] = pixels[at] ?? 0;
    turned[at + 3] = 255;
  }
  return turned;
}

/** Where a picture stands in `room`, whole and never larger than `largest`. */
export function fit(
  picture: { width: number; height: number },
  room: { width: number; height: number },
  largest = Infinity,
): Box & { scale: number } {
  const scale = Math.min(room.width / picture.width, room.height / picture.height, largest);
  const width = picture.width * scale;
  const height = picture.height * scale;
  return { x: (room.width - width) / 2, y: (room.height - height) / 2, width, height, scale };
}

/** `box` in whole pixels of a picture, at least one each way and never past its edges. */
export function wholePixels(box: Box, picture: { width: number; height: number }): Box {
  const x = Math.min(Math.max(Math.floor(box.x), 0), picture.width - 1);
  const y = Math.min(Math.max(Math.floor(box.y), 0), picture.height - 1);
  return {
    x,
    y,
    width: Math.max(1, Math.min(Math.ceil(box.x + box.width), picture.width) - x),
    height: Math.max(1, Math.min(Math.ceil(box.y + box.height), picture.height) - y),
  };
}

/** How many averages a blurred area keeps each way: far too few to work a word back out of them. */
const BLUR_CELLS = 3;

/** What a blur leaves of an area: the average colours of a few cells, and nothing else of it. */
export function blurred(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): { width: number; height: number; data: Uint8ClampedArray<ArrayBuffer> } {
  const across = Math.min(BLUR_CELLS, width);
  const down = Math.min(BLUR_CELLS, height);
  const sums = new Float64Array(across * down * 4);
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      const cell = Math.floor((y * down) / height) * across + Math.floor((x * across) / width);
      for (let part = 0; part < 3; part += 1)
        sums[cell * 4 + part]! += data[(y * width + x) * 4 + part] ?? 0;
      sums[cell * 4 + 3]! += 1;
    }
  const left = new Uint8ClampedArray(sums.length);
  for (let cell = 0; cell < across * down; cell += 1) {
    const count = sums[cell * 4 + 3] || 1;
    for (let part = 0; part < 3; part += 1)
      left[cell * 4 + part] = (sums[cell * 4 + part] ?? 0) / count;
    left[cell * 4 + 3] = 255;
  }
  return { width: across, height: down, data: left };
}

/** The two ends of an arrow's head at `to`, each `size` long. */
export function arrowHead({ from, to }: Pair, size: number): [Point, Point] {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const end = (turn: number): Point => ({
    x: to.x - size * Math.cos(angle + turn),
    y: to.y - size * Math.sin(angle + turn),
  });
  return [end(Math.PI / 6), end(-Math.PI / 6)];
}
