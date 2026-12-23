import { harnessConfig } from "./src/config.ts";

// `pnpm smoke [spec…]`: the UI evidence specs on the isolated stack global
// setup starts and stops. `pnpm smoke:list` lists them without starting it.

// These need ada and bora to have worked with one person only. A Bot a second person was ever given
// keeps each person's notes apart from then on, so they run before the specs that invite somebody.
const ONE_PERSON = /\/(groups|knowledge)\.spec\.ts$/;

export default harnessConfig({
  testDir: "specs/smoke",
  globalSetup: "./src/stack/global-setup.ts",
  metadata: { webMode: "dev" },
  // The owner sign-up needs the run's empty database, so it runs before any spec signs in; a
  // dependency runs even when the command names other specs.
  projects: [
    { name: "first-visit", grep: /@first-visit/ },
    {
      name: "one-person",
      testMatch: ONE_PERSON,
      grepInvert: /@first-visit/,
      dependencies: ["first-visit"],
    },
    {
      name: "smoke",
      testIgnore: ONE_PERSON,
      grepInvert: /@first-visit/,
      dependencies: ["first-visit"],
    },
  ],
});
