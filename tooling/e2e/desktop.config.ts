import { harnessConfig } from "./src/config.ts";

// `pnpm smoke --config desktop.config.ts`: the desktop app (apps/desktop) driven through
// Playwright's Electron support against the same isolated stack the smoke specs start.
export default harnessConfig({
  testDir: "specs/desktop",
  globalSetup: "./src/stack/global-setup.ts",
  metadata: { webMode: "dev" },
  projects: [{ name: "desktop" }],
});
