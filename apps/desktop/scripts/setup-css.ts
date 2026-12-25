/**
 * Builds the stylesheets of the shell's own pages with Tailwind and Novogent's tokens, the way the
 * web app's Vite build does, so they use the same type, spacing, radii and colours. Runs after tsdown.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { compile, optimize } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

for (const page of ["setup", "computer", "tray", "screen"]) {
  const input = resolve(root, `src/${page}/${page}.css`);
  const output = resolve(root, `dist/${page}/${page}.css`);
  const compiler = await compile(readFileSync(input, "utf8"), {
    base: dirname(input),
    from: input,
    onDependency: () => undefined,
  });
  const candidates = new Scanner({ sources: compiler.sources }).scan();
  const css = optimize(compiler.build(candidates), { file: output, minify: true }).code;
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, css);
}
