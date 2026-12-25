import { defineConfig, type UserConfig } from "tsdown";

/** CommonJS with every dependency but Electron bundled, so the packaged app carries no node_modules. */
const node: UserConfig = {
  format: "cjs",
  platform: "node",
  target: "node24",
  outDir: "dist",
  clean: false,
  dts: false,
  deps: { neverBundle: ["electron"], alwaysBundle: [/^(?!electron$)/] },
};

/** The shell's own pages, each a plain browser module beside its HTML. */
const page: UserConfig = {
  format: "esm",
  platform: "browser",
  target: "chrome150",
  clean: false,
  dts: false,
};

export default defineConfig([
  { ...node, entry: { main: "src/main/index.ts" }, clean: true },
  // Its own build: a sandboxed preload cannot require a shared chunk, so it must be one file.
  { ...node, entry: { preload: "src/preload/index.ts" } },
  { ...node, entry: { computer: "src/preload/computer.ts" } },
  { ...node, entry: { tray: "src/preload/tray.ts" } },
  { ...node, entry: { screen: "src/preload/screen.ts" } },
  {
    ...page,
    entry: { setup: "src/setup/setup.ts" },
    outDir: "dist/setup",
    copy: [{ from: "src/setup/index.html", to: "dist/setup" }],
  },
  {
    ...page,
    entry: { computer: "src/computer/computer.ts" },
    outDir: "dist/computer",
    copy: [{ from: "src/computer/index.html", to: "dist/computer" }],
  },
  {
    ...page,
    entry: { tray: "src/tray/tray.ts" },
    outDir: "dist/tray",
    copy: [{ from: "src/tray/index.html", to: "dist/tray" }],
  },
  {
    ...page,
    entry: { screen: "src/screen/screen.ts" },
    outDir: "dist/screen",
    copy: [{ from: "src/screen/index.html", to: "dist/screen" }],
  },
]);
