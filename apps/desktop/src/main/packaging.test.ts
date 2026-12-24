import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { z } from "zod";

import { LINUX_ICONS, LINUX_SIZES, MAC_ICON } from "../../scripts/app-icon.ts";

// The sizes the freedesktop hicolor theme lists under apps/ (its index.theme).
const HICOLOR_APP_SIZES = new Set([16, 22, 24, 32, 36, 48, 64, 72, 96, 128, 192, 256, 512]);

const manifest = z
  .object({
    version: z.string(),
    build: z.object({
      linux: z.object({ icon: z.string().optional() }),
      mac: z.object({
        icon: z.string().optional(),
        entitlements: z.string(),
        entitlementsInherit: z.string(),
        extendInfo: z.record(z.string(), z.string()),
      }),
      publish: z.object({ provider: z.string(), owner: z.string(), repo: z.string() }),
      extraMetadata: z.object({ name: z.string() }),
    }),
  })
  .parse(JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")));

test("the Linux package takes its icons at sizes the icon theme resolves", () => {
  // Without linux.icon, electron-builder installs the 1024 px icon only at 1024x1024, a size the
  // theme does not list, and the menu shows a generic icon.
  assert.equal(manifest.build.linux.icon, LINUX_ICONS);
  for (const size of LINUX_SIZES) assert.ok(HICOLOR_APP_SIZES.has(size), `${size} px`);
  assert.ok(LINUX_SIZES.includes(48), "48 px, the size launchers ask for first");
});

test("the macOS package takes the icon drawn on Apple's grid", () => {
  // Without mac.icon, electron-builder makes the .icns from icon.png, whose tile fills the square.
  assert.equal(manifest.build.mac.icon, MAC_ICON);
});

test("a signed macOS app may ask for each device it gives macOS a reason for", () => {
  const { entitlements, entitlementsInherit, extendInfo } = manifest.build.mac;
  const devices: Record<string, string> = {
    NSMicrophoneUsageDescription: "com.apple.security.device.audio-input",
    NSCameraUsageDescription: "com.apple.security.device.camera",
  };
  for (const file of [entitlements, entitlementsInherit]) {
    const granted = readFileSync(new URL(`../../${file}`, import.meta.url), "utf8");
    for (const reason of Object.keys(extendInfo)) {
      const device = devices[reason];
      assert.ok(device && granted.includes(`<key>${device}</key>`), `${file}: ${reason}`);
    }
  }
});

test("the app carries Novogent's version, which its updates compare against the channel's", () => {
  const source = readFileSync(
    new URL("../../../../packages/api/src/version.ts", import.meta.url),
    "utf8",
  );
  assert.equal(manifest.version, /NOVOGENT_VERSION = "([^"]+)"/.exec(source)?.[1]);
  // The app reads its channel from the app-update.yml electron-builder writes from this.
  assert.equal(manifest.build.publish.provider, "github");
  // The deb's package, its file and the updater's cache folder take this name; the workspace's own
  // name, desktop, would install a system package called "desktop".
  assert.equal(manifest.build.extraMetadata.name, "novogent-desktop");
});
