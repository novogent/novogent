import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";

import { pageStyles } from "./page-styles";

const SKILL = new URL("../../../../hermes-plugin/skills/guide/", import.meta.url);
const WIDGETS = new URL("assets/widgets/", SKILL);

test("a page's classes compile unlayered, with the chat's colours and fonts", async () => {
  const css = await pageStyles(
    `<main class="bg-card font-display p-5 dark:bg-indigo-600 text-[2.75rem]"></main>`,
  );
  assert.match(css, /\.bg-card\s*\{\s*background-color:\s*var\(--card\)/);
  assert.match(css, /\.font-display\s*\{\s*font-family:\s*"Roundo"/);
  assert.ok(css.includes(".text-\\[2\\.75rem\\]"), "an arbitrary value");
  assert.match(css, /data-scheme="dark"/);
  // A page's own `*{padding:0}` beats anything in a cascade layer.
  assert.doesNotMatch(css, /@layer/);
  // Nothing in it loads from anywhere.
  assert.doesNotMatch(css, /url\((?!"data:)|@import/);
});

test("a page styled by hand gets no Tailwind reset, and a class it defines stays its own", async () => {
  assert.equal(await pageStyles(`<h1 class="title">Plain</h1><table class="table"></table>`), "");
  const css = await pageStyles(
    `<style>.p-4{padding:1px}</style><div class="p-4 mt-2 flex"></div><div class="bar-chart"></div>`,
  );
  assert.match(css, /\.mt-2/);
  assert.doesNotMatch(css, /\.p-4/);
});

test("a megabyte of unclosed styles does not hold the server", async () => {
  const started = performance.now();
  for (const piece of ["<style ", "<style>", "<style></style "])
    assert.equal(await pageStyles(piece.repeat(Math.ceil(1_000_000 / piece.length))), "");
  assert.ok(performance.now() - started < 2000);
});

test("an icon named by the page or by what its data may hold is drawn, and nothing else is", async () => {
  const css = await pageStyles(
    `<i data-icon="truck"></i><i data-icon="nothing-of-the-set"></i><i data-icon="\${step.icon}"></i>`,
    JSON.stringify({ enum: ["house", "home"] }),
  );
  assert.match(css, /\[data-icon="truck"\]\{--icon:url\("data:image\/svg\+xml,/);
  assert.match(css, /\[data-icon="house"\]/);
  assert.match(css, /\[data-icon="home"\]/, "a name the set had before");
  assert.doesNotMatch(css, /nothing-of-the-set/);
});

test("every widget the guide offers is named in it, holds sample data and draws its icons", async () => {
  const skill = readFileSync(new URL("references/live-pages.md", SKILL), "utf8");
  const files = readdirSync(WIDGETS);
  assert.ok(files.length >= 12, "the gallery is there");
  for (const file of files) {
    assert.ok(skill.includes(`assets/widgets/${file}`), `${file} is listed in the guide`);
    const page = readFileSync(new URL(file, WIDGETS), "utf8");
    const line = /^Data: (.+)$/m.exec(page)?.[1] ?? "";
    const data: unknown = JSON.parse(line);
    const css = await pageStyles(page, JSON.stringify(data));
    assert.match(css, /\.font-semibold\s*\{/, `${file} compiles`);
    const asked = [
      ...[...page.matchAll(/data-icon="([a-z][a-z0-9-]*)"/g)].map((match) => match[1]),
      ...[...line.matchAll(/"icon": "([^"]+)"/g)].map((match) => match[1]),
    ];
    for (const name of asked)
      assert.ok(css.includes(`[data-icon="${name}"]`), `${file} draws the icon ${name}`);
  }
});
