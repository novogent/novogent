import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { rolldown } from "rolldown";

// What a formula, a diagram and a Bot's page draw with inside the phone's closed frame, made from
// the web app's own files so both draw alike. A frame has no server to load any of it from.

const web = new URL("../../../apps/web/", import.meta.url);
const generated = new URL("../generated/", import.meta.url);
await mkdir(generated, { recursive: true });

async function bundled(entry: string, format: "iife" | "esm"): Promise<string> {
  const bundle = await rolldown({
    input: fileURLToPath(new URL(entry, web)),
    platform: "browser",
    logLevel: "warn",
  });
  const { output } = await bundle.generate({
    format,
    ...(format === "iife" ? { name: "NgDraw" } : {}),
    codeSplitting: false,
    minify: true,
  });
  await bundle.close();
  return output[0].code;
}

// KaTeX writes text and needs no page, so the app itself runs it and a frame gets only the formula.
await writeFile(new URL("frame-math.js", generated), await bundled("src/lib/math.ts", "esm"));

// Mermaid is 5 MB as it is and 1.5 MB packed, which the frame unpacks itself.
const diagram = gzipSync(await bundled("src/lib/diagram.ts", "iife"), { level: 9 });
await writeFile(
  new URL("frame-diagram.js", generated),
  `export const DIAGRAM_CODE = "${diagram.toString("base64")}";\n`,
);

// The web's list of font files, with each file's address replaced by what the file holds.
const source = await readFile(new URL("src/lib/page-fonts.ts", web), "utf8");
const require = createRequire(new URL("package.json", web));
const files = new Map<string, string>();
for (const [, name = "", from = ""] of source.matchAll(
  /^import (\w+) from "([^"]+\.woff2)\?url";$/gm,
)) {
  const path = from.startsWith("@/")
    ? fileURLToPath(new URL(`src/${from.slice(2)}`, web))
    : require.resolve(from);
  files.set(name, (await readFile(path)).toString("base64"));
}
const ranges = new Map(
  [...source.matchAll(/^const (LATIN|LATIN_EXT|EVERY) =\s*"([^"]+)";$/gm)].map(
    ([, name = "", range = ""]) => [name, range],
  ),
);
const list = /const FILES[^=]*= \{\n([\s\S]*?)\n\};/.exec(source)?.[1] ?? "";
const face = (name: string, range: string) => {
  const data = files.get(name);
  const unicodeRange = ranges.get(range);
  if (!data || !unicodeRange) throw new Error(`page-fonts.ts: ${name} in ${range} was not read`);
  return { data, unicodeRange };
};
const fonts = Object.fromEntries(
  [...list.matchAll(/^ {2}"?([^":]+)"?: (?:split\((\w+), (\w+)\)|\[\{ url: (\w+),)/gm)].map(
    ([, family = "", latin = "", ext = "", every = ""]) => [
      family,
      every ? [face(every, "EVERY")] : [face(latin, "LATIN"), face(ext, "LATIN_EXT")],
    ],
  ),
);
if (Object.values(fonts).flat().length !== files.size)
  throw new Error("page-fonts.ts: a font file is on no family's list");
await writeFile(
  new URL("frame-fonts.js", generated),
  `export const FRAME_FONTS = ${JSON.stringify(fonts)};\n`,
);
