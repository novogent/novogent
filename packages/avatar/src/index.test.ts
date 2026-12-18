import assert from "node:assert/strict";
import { test } from "node:test";

import { bodyOf } from "./bodies.ts";
import type { Layer, Shape } from "./drawing.ts";
import {
  AVATAR_BODIES,
  AVATAR_EYES,
  AVATAR_FACEWEAR,
  AVATAR_HEADWEAR,
  AVATAR_NECKWEAR,
  defaultAvatar,
  drawAvatar,
  randomLook,
  sameLook,
  type AvatarParts,
} from "./index.ts";
import { outline } from "./outline.ts";

test("every body holds its eyes, hat band and collar line inside its outline", () => {
  for (const body of AVATAR_BODIES) {
    const { top, bottom, hat, eyes, ear, neck } = bodyOf(body).anchors;
    assert.ok(top < hat.y && hat.y < eyes.y && eyes.y < neck.y && neck.y < bottom, body);
    assert.ok(eyes.gap + 5 * eyes.k < eyes.side, `${body}: the eyes sit inside the body`);
    assert.ok(hat.w > 10 && ear.x > 15 && neck.w > 12, `${body}: anchors on the body`);
    assert.ok(top >= 18 && bottom <= 90, `${body}: room for wear inside the ring`);
  }
});

test("every part draws on every body, with every expression, in plain numbers", () => {
  const base: AvatarParts = { body: "round", eyes: "pill", head: null, face: null, neck: null };
  const text = (layers: Layer[]) =>
    layers.map((layer) => `${layer.transform ?? ""} ${layer.shapes.map((s) => s.d).join(" ")}`);
  const paths = (shapes: Shape[]) => shapes.map((shape) => shape.d);
  for (const body of AVATAR_BODIES) {
    const looks: AvatarParts[] = [
      ...AVATAR_EYES.map((eyes) => ({ ...base, body, eyes })),
      ...AVATAR_HEADWEAR.map((head) => ({ ...base, body, head })),
      ...AVATAR_FACEWEAR.map((face) => ({ ...base, body, face })),
      ...AVATAR_NECKWEAR.map((neck) => ({ ...base, body, neck })),
    ];
    for (const parts of looks) {
      for (const expression of ["open", "happy", "closed", "worried", "intent"] as const) {
        const drawing = drawAvatar(parts, expression);
        const all = [
          drawing.body,
          ...text(drawing.back),
          ...paths(drawing.eyes[0]),
          ...paths(drawing.eyes[1]),
          ...paths(drawing.brows),
          ...text(drawing.front),
        ].join(" ");
        assert.doesNotMatch(all, /NaN|Infinity|undefined/, JSON.stringify(parts));
      }
    }
  }
  const worn = drawAvatar({ ...base, head: "chef-hat", face: "glasses", neck: "tie" });
  assert.equal(worn.front.length, 3, "neckwear, facewear and headwear each add a layer");
  assert.equal(drawAvatar(base, "worried").brows.length, 2);
  assert.equal(drawAvatar(base, "intent").brows.length, 2);
  assert.equal(drawAvatar(base).brows.length, 0);
});

test("a Bot nobody dressed gets a body and calm eyes from its id, the same on every device", () => {
  assert.deepEqual(defaultAvatar("ada"), defaultAvatar("ada"));
  const looks = ["ada", "bora", "nova", "kai", "mira", "leo", "remy", "juno"].map(defaultAvatar);
  assert.ok(new Set(looks.map((look) => look.body)).size > 2, "different Bots, different bodies");
  for (const look of looks) {
    assert.ok(AVATAR_EYES.indexOf(look.eyes) < 6, "calm eyes");
    assert.deepEqual([look.head, look.face, look.neck, look.color], [null, null, null, null]);
  }
});

test("looks compare by every part and colour, and a shuffle draws from the catalogue", () => {
  const look = defaultAvatar("ada");
  assert.equal(sameLook(look, { ...look }), true);
  assert.equal(sameLook(look, { ...look, head: "crown" }), false);
  assert.equal(sameLook(look, { ...look, color: "#123456" }), false);
  assert.equal(sameLook(look, null), false);
  let seed = 0;
  const shuffled = randomLook(() => (seed = (seed + 0.37) % 1), "#123456");
  assert.ok(AVATAR_BODIES.includes(shuffled.body) && AVATAR_EYES.includes(shuffled.eyes));
  assert.equal(shuffled.color, "#123456");
});

test("a body path with commands the outline cannot measure is refused", () => {
  assert.throws(() => outline("M10 10A5 5 0 0 1 20 20Z"), /M, L, C, Q and Z only/);
});
