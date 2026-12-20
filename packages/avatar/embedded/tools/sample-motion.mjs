// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
// Writes lib/NovogentEyes/src/NovogentEyesMotion.h: where both eyes are every 20 ms while the
// browser engine plays an expression. The device moves between these shapes; it holds no pictures.
// Run it after an expression in ../src/engine changes; --check compares and writes nothing.
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { playedInBrowser } from "./sample-in-browser.mjs";
import { drawnWithoutHead } from "./sample-without-head.mjs";

const HEADER = fileURLToPath(
  new URL("../lib/NovogentEyes/src/NovogentEyesMotion.h", import.meta.url),
);

// The C++ Action enum in its order: [name, where its movement comes from]. "computed" actions
// have their formulas in NovogentEyes.cpp.
const ACTIONS = [
  ["idle", "drawn"],
  ["bored", "drawn"],
  ["waiting-spin", "drawn"],
  ["waiting-wrap", "drawn"],
  ["input", "drawn"],
  ["affirm", "drawn"],
  ["success", "drawn"],
  ["failure", "drawn"],
  ["wary", "drawn"],
  ["inspect", "drawn"],
  ["angry", "drawn"],
  ["refuse", "drawn"],
  ["surprise", "drawn"],
  ["love", "drawn"],
  ["random", "drawn"],
  ["sleep", "drawn"],
  ["wake", "drawn"],
  ["waiting-wave", "computed"],
  ["observe", "played"],
  ["ponder", "played"],
  ["think", "played"],
  ["waiting-bloom", "computed"],
  ["waiting-cross", "computed"],
  ["shape-wait", "played"],
  ["bow", "played"],
  ["shake", "played"],
  ["smug", "played"],
  ["wink", "played"],
  ["dizzy", "played"],
  ["bounce", "played"],
  ["smug-bounce", "played"],
  ["listening", "computed"],
  ["speaking", "computed"],
  ["fly-left", "played"],
  ["fly-right", "played"],
  ["fly-up", "played"],
  ["fly-down", "played"],
  ["sneeze", "played"],
  ["puppy-eyes", "played"],
  ["doze", "played"],
  ["beat", "played"],
];

const from = (source) => ACTIONS.filter(([, its]) => its === source).map(([name]) => name);
const samples = new Map([
  ...(await drawnWithoutHead(from("drawn"))),
  ...(await playedInBrowser(from("played"))),
]);

// x, y, rx, ry, angle, top lid, bottom lid in hundredths, the two lid slopes in 1/4096, corner.
const SCALES = [100, 100, 100, 100, 100, 100, 100, 4096, 4096, 100];
const FRAME = SCALES.length * 2;
const lines = [
  '// Adapted data; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".',
  "// Written by tools/sample-motion.mjs from the browser engine; do not edit it by hand.",
  "#pragma once",
  "#include <stdint.h>",
  "namespace novogent { namespace motion {",
  "struct Clip { const int16_t* values; uint16_t count; };",
];
ACTIONS.forEach(([name], index) => {
  const frames = samples.get(name);
  if (!frames) return;
  // A flight leaves the screen far behind; the data keeps it inside its own range.
  const values = frames.flatMap((frame) =>
    frame.map((value, at) =>
      Math.max(-32000, Math.min(32000, Math.round(value * SCALES[at % SCALES.length]))),
    ),
  );
  if (!values.every(Number.isFinite)) throw new Error(`${name} has a shape without a number`);
  lines.push(`static const int16_t ACTION_${index}[] = {`);
  for (let at = 0; at < values.length; at += FRAME)
    lines.push(`  ${values.slice(at, at + FRAME).join(",")},`);
  lines.push("};");
});
lines.push(
  "static const Clip CLIPS[] = {",
  ...ACTIONS.map(([name], index) =>
    samples.has(name)
      ? `  {ACTION_${index}, ${samples.get(name).length}}, // ${name}`
      : `  {nullptr, 0}, // ${name} (computed)`,
  ),
  "};",
  "} }",
  "",
);

const text = lines.join("\n");
if (process.argv.includes("--check")) {
  const same = (await readFile(HEADER, "utf8")) === text;
  console.log(
    same ? "The device moves as the browser engine does." : "Changed: run sample-motion.mjs.",
  );
  process.exitCode = same ? 0 : 1;
} else {
  await writeFile(HEADER, text);
  console.log(`Wrote ${samples.size} movements.`);
}
