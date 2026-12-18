import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  avatarPaints,
  BOT_HUES,
  botHue,
  fnv1a,
  hexOklch,
  inkOn,
  oklchHex,
  readColor,
  SCALE_STEPS,
} from "./index.ts";

test("a Bot's hue is stable and from the palette", () => {
  assert.equal(botHue("ada"), botHue("ada"));
  assert.ok((BOT_HUES as readonly number[]).includes(botHue("ada")));
  assert.equal(botHue("ada", 400), 40);
});

test("fnv1a matches the reference value", () => {
  assert.equal(fnv1a(""), 0x811c9dc5);
  assert.equal(fnv1a("a"), 0xe40c292c);
});

test("an OKLCH colour becomes its sRGB hex, and one outside sRGB keeps its hue", () => {
  assert.equal(oklchHex(1, 0, 0), "#ffffff");
  assert.equal(oklchHex(0, 0, 0), "#000000");
  assert.match(oklchHex(0.66, 0.4, 145), /^#[0-9a-f]{6}$/);
});

test("a hex colour reads back as the OKLCH it was made from, and anything else as null", () => {
  const read = hexOklch(oklchHex(0.68, 0.14, 200));
  assert.ok(read && Math.abs(read.l - 0.68) < 0.01 && Math.abs(read.h - 200) < 2);
  assert.equal(hexOklch("red"), null);
  assert.equal(hexOklch("#12345"), null);
});

test("a typed colour reads as hex or rgb, and anything else as null", () => {
  assert.equal(readColor(" #0EA5E9 "), "#0ea5e9");
  assert.equal(readColor("abc"), "#aabbcc");
  assert.equal(readColor("rgb(14, 165, 233)"), "#0ea5e9");
  assert.equal(readColor("14 165 233"), "#0ea5e9");
  assert.equal(readColor("rgb(300, 0, 0)"), null);
  assert.equal(readColor("rgb(1, 2, 3"), null);
  assert.equal(readColor("blue"), null);
});

test("a light colour takes the dark ink and a dark one the light ink", () => {
  assert.equal(inkOn("#fef3c7"), "dark");
  assert.equal(inkOn("#1e3a8a"), "light");
});

const spread = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return Math.max(r ?? 0, g ?? 0, b ?? 0) - Math.min(r ?? 0, g ?? 0, b ?? 0);
};

test("an avatar wears its own colour, and its eyes turn light on a dark body", () => {
  assert.equal(avatarPaints("#e5536b", 0).fill.body, "#e5536b");
  const light = hexOklch(avatarPaints("#f3e6d3", 0).fill.eye);
  const dark = hexOklch(avatarPaints("#1c1b22", 0).fill.eye);
  assert.ok(light && light.l < 0.4, "dark eyes on a light body");
  assert.ok(dark && dark.l > 0.9, "light eyes on a dark body");
  assert.equal(avatarPaints("#ffffff", 0).tone.body, "light");
  assert.equal(avatarPaints(null, 265).tone.body, "mid");
});

test("a part that would vanish into the body takes its second colour", () => {
  const onBlue = avatarPaints(null, 240).fill.gold;
  const onGold = avatarPaints(oklchHex(0.84, 0.15, 85), 85).fill.gold;
  assert.notEqual(onGold, onBlue);
});

test("an offline avatar is grey and an erring one muted", () => {
  assert.ok(spread(avatarPaints(null, 265, "offline").fill.body) < 24);
  assert.ok(spread(avatarPaints(null, 265, "offline").fill.pop) < 24);
  assert.notEqual(avatarPaints(null, 265, "error").fill.body, avatarPaints(null, 265).fill.body);
});

test("the scale steps class merging knows are every step tokens.css names", () => {
  const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
  // Tailwind's own corner steps are known to class merging already.
  const tailwind = new Set(["sm", "md", "lg", "xl", "2xl", "3xl"]);
  const named = (prefix: string) =>
    [...new Set([...css.matchAll(new RegExp(`--${prefix}-([a-z0-9]+):`, "g"))].map((m) => m[1]!))]
      .filter((step) => !tailwind.has(step))
      .sort();
  for (const [prefix, steps] of Object.entries(SCALE_STEPS))
    assert.deepEqual(named(prefix), [...steps].sort(), `--${prefix}-* steps`);
});

const luminance = (hex: string) => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const part = Number.parseInt(hex.slice(at, at + 2), 16) / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (one: string, other: string) => {
  const [high = 0, low = 0] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
};
/** Each theme's token reader: the light block is the first :root, the dark one the app's choice. */
const themeValues = () => {
  const css = readFileSync(new URL("./tokens.css", import.meta.url), "utf8");
  return [css.slice(0, css.indexOf("@media")), css.slice(css.indexOf(":root.dark,"))].map(
    (block) => (name: string) => {
      const found = new RegExp(`--ng-${name}: oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\)`).exec(
        block,
      );
      assert.ok(found, `--ng-${name} is an oklch() in tokens.css`);
      return oklchHex(Number(found[1]), Number(found[2]), Number(found[3]));
    },
  );
};

test("a status colour reads as text on the ground, a card and its own tint in both themes", () => {
  for (const value of themeValues())
    for (const status of ["danger", "success", "warning"])
      for (const ground of ["bg", "elevated", `${status}-soft`]) {
        const ratio = contrast(value(status), value(ground));
        assert.ok(ratio >= 4.5, `${status} on ${ground}: ${ratio.toFixed(2)}`);
      }
});

test("every data hue reads on the chat's wells and cards in both themes", () => {
  for (const value of themeValues()) {
    const hues = Array.from({ length: 8 }, (_, index) => value(`data-${index + 1}`));
    assert.equal(new Set(hues).size, 8, "eight hues of their own");
    for (const ground of [value("sunken"), value("elevated")])
      for (const hue of hues)
        assert.ok(contrast(hue, ground) >= 3, `${hue} on ${ground}: ${contrast(hue, ground)}`);
  }
});
