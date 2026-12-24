import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { rolldown } from "rolldown";

// The page inside the phone's web view has no server to load chunks from, so the skins come along.
const bundle = await rolldown({
  input: fileURLToPath(import.meta.resolve("@novogent/avatar/element")),
  logLevel: "warn",
});
const { output } = await bundle.generate({
  format: "iife",
  name: "NgAvatar",
  codeSplitting: false,
  minify: true,
});
await bundle.close();
const [{ code }] = output;
const file = fileURLToPath(new URL("../generated/face-engine.js", import.meta.url));
await mkdir(new URL("../generated/", import.meta.url), { recursive: true });
// `</script` inside the code would end the element that holds it.
const inline = code.replaceAll("</script", "<\\/script");
await writeFile(file, `export const FACE_ENGINE = ${JSON.stringify(inline)};\n`);
