import { harnessConfig } from "./src/config.ts";

// `pnpm bots:eval [scenario…]`: how Bots judge, on the isolated stack with a real model. It spends
// model use, so it runs only when the maintainer asks (AGENTS.md "Money or security/privacy policy").
export default harnessConfig({
  testDir: "specs/eval",
  globalSetup: "./src/stack/global-setup.ts",
  // A run takes hours; the dev server would carry every edit of the checkout into its pages.
  metadata: { webMode: "preview" },
  projects: [
    { name: "first-visit", testDir: "specs/smoke", grep: /@first-visit/ },
    { name: "eval", dependencies: ["first-visit"] },
  ],
});
