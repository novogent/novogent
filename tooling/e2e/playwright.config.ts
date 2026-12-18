import { harnessConfig } from "./src/config.ts";

// `pnpm smoke [spec…]`: the UI evidence specs on the isolated stack global
// setup starts and stops. `pnpm smoke:list` lists them without starting it.
export default harnessConfig({
  testDir: "specs/smoke",
  globalSetup: "./src/stack/global-setup.ts",
  metadata: { webMode: "dev" },
  // The owner sign-up needs the run's empty database, so it runs before any spec signs in; a
  // dependency runs even when the command names other specs.
  projects: [
    { name: "first-visit", grep: /@first-visit/ },
    { name: "smoke", grepInvert: /@first-visit/, dependencies: ["first-visit"] },
  ],
});
