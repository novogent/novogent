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

export default defineConfig([
  { ...node, entry: { main: "src/main/index.ts" }, clean: true },
  // Its own build: a sandboxed preload cannot require a shared chunk, so it must be one file.
  { ...node, entry: { preload: "src/preload/index.ts" } },
  {
    // The address page, a plain browser module beside its HTML.
    entry: { setup: "src/setup/setup.ts" },
    format: "esm",
    platform: "browser",
    target: "chrome150",
    outDir: "dist/setup",
    clean: false,
    dts: false,
    copy: [{ from: "src/setup/index.html", to: "dist/setup" }],
  },
]);
