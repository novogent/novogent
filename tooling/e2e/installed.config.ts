import { harnessConfig } from "./src/config.ts";

// `pnpm smoke --config installed.config.ts`: what only an installed app does, on the same isolated
// stack with a production build of the web app. The dev server's service worker keeps no pages.
export default harnessConfig({
  testDir: "specs/installed",
  globalSetup: "./src/stack/global-setup.ts",
  metadata: { webMode: "preview" },
  projects: [{ name: "installed" }],
});
