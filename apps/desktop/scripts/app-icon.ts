/**
 * Writes the packaged app's icons from the same drawing the shell uses at runtime (src/main/icon.ts),
 * so the launcher, the dock and the window show the Novogent mark: `resources/icon.png` (1024 px),
 * which electron-builder turns into the .ico, `resources/mac-icon.png` (1024 px, on Apple's grid)
 * for the .icns, and `resources/icons/<n>x<n>.png` for Linux, each drawn at its own size. Linux
 * needs the sizes the hicolor theme lists (up to 512): an icon only at 1024 resolves nowhere and the
 * menu shows a generic one, and electron-builder installs a single PNG at its own size without
 * resizing it.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { png } from "@novogent/avatar/png";

import { appIcon, macIcon } from "../src/main/icon.ts";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** Where electron-builder's `linux.icon` points: one PNG per size, named `<n>x<n>.png`. */
export const LINUX_ICONS = "resources/icons";
/** Sizes the hicolor theme lists for apps; the menu resolves an icon only at one of these. */
export const LINUX_SIZES = [16, 24, 32, 48, 64, 128, 256, 512] as const;
/** Where electron-builder's `mac.icon` points. */
export const MAC_ICON = "resources/mac-icon.png";

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const icons = resolve(root, LINUX_ICONS);
  mkdirSync(icons, { recursive: true });
  writeFileSync(resolve(root, "resources/icon.png"), png(appIcon(1024)));
  writeFileSync(resolve(root, MAC_ICON), png(macIcon(1024)));
  for (const size of LINUX_SIZES)
    writeFileSync(resolve(icons, `${size}x${size}.png`), png(appIcon(size)));
  console.log(`app icons: ${resolve(root, "resources")}`);
}
