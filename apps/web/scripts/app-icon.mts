/**
 * Writes the web app's icon files into public/ from Novogent's mark (`MARK_PATHS` in packages/avatar,
 * its colours and `APP_ICON` in packages/tokens): `logo.svg`, the mark alone in the ink of the
 * light or dark ground it shows on, and `app-icon.svg`, the mark on its lime tile, from which the
 * PWA icons and the tab icon are generated at build. Run `pnpm --filter web icon` after the mark or
 * its colours change, and commit the files it writes.
 */
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { MARK_PATHS } from "@novogent/avatar";
import { APP_ICON, NOVOGENT_MARK, oklchHex, type Oklch } from "@novogent/tokens";

const publicDir = resolve(dirname(fileURLToPath(import.meta.url)), "../public");
const hex = ({ l, c, h }: Oklch) => oklchHex(l, c, h);
const round = (n: number) => Math.round(n * 1e4) / 1e4;

/** `--ng-ink-base` on a light ground (the tile's ink) and on a dark one. */
const INK = { light: hex(NOVOGENT_MARK.tileInk), dark: oklchHex(0.965, 0.003, 286) };

const logo = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Novogent">
  <style>
    .ink { fill: ${INK.light}; }
    .ball { fill: ${hex(NOVOGENT_MARK.limeOnLight)}; }
    @media (prefers-color-scheme: dark) { .ink { fill: ${INK.dark}; } .ball { fill: ${hex(NOVOGENT_MARK.lime)}; } }
  </style>
  <path class="ink" fill-rule="evenodd" d="${MARK_PATHS.body}"/>
  <path class="ball" d="${MARK_PATHS.ball}"/>
</svg>
`;

const inset = round(APP_ICON.inset * 64);
const appIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="${round(APP_ICON.radius * 64)}" fill="${hex(NOVOGENT_MARK.lime)}"/>
  <g transform="translate(${inset} ${inset}) scale(${round(1 - 2 * APP_ICON.inset)})" fill="${hex(NOVOGENT_MARK.tileInk)}">
    <path fill-rule="evenodd" d="${MARK_PATHS.body}"/>
    <path d="${MARK_PATHS.ball}"/>
  </g>
</svg>
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(resolve(publicDir, "logo.svg"), logo);
  writeFileSync(resolve(publicDir, "app-icon.svg"), appIcon);
  console.log(`web icons: ${publicDir}`);
}
