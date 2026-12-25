import assert from "node:assert/strict";
import { test } from "node:test";

import { boxOf, Corners } from "./corners.ts";
import { blurred, canvasPixels, fit, wholePixels } from "./picture.ts";

const corners = () => new Corners(() => ({ width: 100, height: 80 }));

test("a drag, two clicks and the keyboard each take an area", () => {
  const drag = corners();
  assert.equal(drag.press({ x: 50, y: 40 }), null);
  const pair = drag.release({ x: 10, y: 200 });
  // It ends at the edge of the surface, whichever way it went.
  assert.deepEqual(pair && boxOf(pair), { x: 10, y: 40, width: 40, height: 40 });

  const clicks = corners();
  clicks.press({ x: 5, y: 5 });
  assert.equal(clicks.release({ x: 6, y: 5 }), null);
  assert.deepEqual(clicks.press({ x: 30, y: 20 }), { from: { x: 5, y: 5 }, to: { x: 30, y: 20 } });

  const keys = corners();
  keys.mark();
  keys.move({ x: 20, y: 20 });
  assert.deepEqual(keys.mark(), { from: { x: 0, y: 0 }, to: { x: 20, y: 20 } });
});

test("a second corner on the first one takes nothing", () => {
  const same = corners();
  same.mark();
  assert.equal(same.mark(), null);
  assert.deepEqual(same.from, { x: 0, y: 0 });
});

test("a blurred area cannot be read back", () => {
  // Two areas of 30 by 3 pixels whose cells hold the same light in another order.
  const area = (bright: number) => {
    const data = new Uint8ClampedArray(30 * 3 * 4).fill(255);
    for (let at = 0; at < 90; at += 1)
      data.set(at % 2 === bright ? [200, 200, 200] : [0, 0, 0], at * 4);
    return blurred(data, 30, 3);
  };
  assert.deepEqual(area(0), area(1));
  assert.deepEqual([area(0).width, area(0).height], [3, 3]);
  assert.deepEqual(Array.from(area(0).data.slice(0, 4)), [100, 100, 100, 255]);
});

test("pictures keep their colours and their place", () => {
  const picture = { width: 1, height: 1, pixels: new Uint8Array([1, 2, 3, 0]) };
  assert.deepEqual([...canvasPixels(picture)], [3, 2, 1, 255]);
  assert.deepEqual(fit({ width: 200, height: 100 }, { width: 100, height: 100 }), {
    x: 0,
    y: 25,
    width: 100,
    height: 50,
    scale: 0.5,
  });
  assert.deepEqual(
    wholePixels({ x: 9.5, y: -3, width: 40, height: 3.2 }, { width: 20, height: 10 }),
    {
      x: 9,
      y: 0,
      width: 11,
      height: 1,
    },
  );
});
