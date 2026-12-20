import assert from "node:assert/strict";
import { test } from "node:test";

import {
  AVATAR_SHAPES,
  AVATAR_SKIN_SERIES,
  AVATAR_SKINS,
  defaultAvatar,
  fittingTune,
  headPaint,
  plainLook,
  randomLook,
  sameLook,
  seriesOf,
  SHAPE_SETTINGS,
  stillFace,
  toneOf,
  withSetting,
  withShape,
  type AvatarLook,
} from "./index.ts";
import { HEAD_INSET, shapeOutline } from "./shapes.ts";

const inBox = (look: AvatarLook, what: string) => {
  for (const { x, y } of shapeOutline(look.shape, look.tune)) {
    const at = [x, y].map((value) => HEAD_INSET.offset + HEAD_INSET.scale * value);
    assert.ok(
      at.every((value) => value > -2 && value < 242),
      `${what}: ${at.join(" ")} is inside the 240 box`,
    );
  }
};

test("every shape stays in its box at both ends of each of its settings", () => {
  for (const shape of AVATAR_SHAPES) {
    inBox(plainLook(shape), shape);
    for (const { id, min, max } of SHAPE_SETTINGS[shape]) {
      for (const value of [min, max]) {
        const look = withSetting(plainLook(shape), { [id]: value });
        inBox(look, `${shape} ${id} ${value}`);
        for (const eyes of ["open", "happy", "worried", "closed"] as const) {
          assert.doesNotMatch(JSON.stringify(stillFace(look, eyes)), /null,|NaN|Infinity/);
        }
      }
    }
  }
});

test("every head wears the antenna, its ball no higher than over the plain head, and can take it off", () => {
  const plain = stillFace(plainLook("original")).antenna!.y;
  for (const shape of AVATAR_SHAPES) {
    const looks = [
      plainLook(shape),
      ...SHAPE_SETTINGS[shape].flatMap(({ id, min, max }) =>
        [min, max].map((value) => withSetting(plainLook(shape), { [id]: value })),
      ),
    ];
    for (const look of looks) {
      const ball = stillFace(look).antenna;
      assert.ok(ball && ball.y >= plain - 0.01, `${shape}: the ball rests at ${ball?.y}`);
    }
    const bare = plainLook(shape);
    assert.equal(stillFace({ ...bare, antenna: { ...bare.antenna, shown: false } }).antenna, null);
  }
});

test("a look keeps only the settings that differ from its shape's own, inside their ranges", () => {
  assert.deepEqual(fittingTune("flower", { petals: 5, petalSize: 9, hem: 1 }), { petalSize: 0.6 });
  // Six petals bring their own petal size, so that size is not a change.
  assert.deepEqual(fittingTune("flower", { petals: 6, petalSize: 0.38 }), { petals: 6 });
  const tall = withSetting(plainLook("ghost"), { length: 1.2 });
  assert.deepEqual(withShape(tall, "ghost").tune, { length: 1.2 });
  assert.deepEqual(withShape(tall, "cloud").tune, {});
});

test("a Bot nobody dressed gets a shape from its id, the same on every device", () => {
  assert.deepEqual(defaultAvatar("ada"), defaultAvatar("ada"));
  assert.equal(defaultAvatar("ada").view, "3d");
  const looks = ["ada", "bora", "nova", "kai", "mira", "leo", "remy", "juno"].map(defaultAvatar);
  assert.ok(new Set(looks.map((look) => look.shape)).size > 3, "different Bots, different shapes");
});

test("looks compare by everything they hold, and a shuffle keeps what the Bot does", () => {
  const look = withSetting(plainLook("cat"), { earSize: 0.9, waist: 0.3 });
  const turned = { ...look, tune: { waist: 0.3, earSize: 0.9 } };
  assert.equal(sameLook(look, turned), true, "the order of settings does not count");
  assert.equal(sameLook(look, { ...look, moments: { done: "wink" } }), false);
  assert.equal(sameLook(look, null), false);
  let seed = 0;
  const shuffled = randomLook(() => (seed = (seed + 0.37) % 1), {
    ...look,
    view: "2d",
    color: "#123456",
    moments: { done: "wink" },
  });
  assert.equal(shuffled.color, "#123456");
  assert.equal(shuffled.view, "2d", "a flat head stays flat");
  assert.deepEqual(shuffled.moments, { done: "wink" });
  assert.ok(shuffled.skin === null || AVATAR_SKINS.includes(shuffled.skin));
});

test("a skin id names its series, and each is listed once", () => {
  assert.equal(new Set(AVATAR_SKINS).size, 268);
  for (const { id, skins } of AVATAR_SKIN_SERIES) {
    assert.equal(new Set(skins.map((skin) => skin.slice(0, -2))).size, 1, id);
  }
  assert.equal(seriesOf("1504"), "food");
  assert.equal(seriesOf("1410"), null);
});

test("eyes stay readable: light on a mid or dark head, dark on a light one", () => {
  assert.equal(headPaint("#1b1b1b", 265).eyes, "#ffffff");
  assert.notEqual(headPaint("#fff3c4", 95).eyes, "#ffffff");
  assert.deepEqual(["#1b1b1b", "#fff3c4", "#e5536b"].map(toneOf), ["dark", "light", "mid"]);
});
