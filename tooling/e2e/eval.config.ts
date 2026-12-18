import { harnessConfig } from "./src/config.ts";

// `pnpm bots:eval [scenario…]`: how Bots judge, on the isolated stack with a real model. It spends
// model use, so it runs only when the maintainer asks (AGENTS.md "Money or security/privacy policy").
export default harnessConfig({
  testDir: "specs/eval",
  globalSetup: "./src/stack/global-setup.ts",
  metadata: { webMode: "dev" },
  projects: [
    { name: "first-visit", testDir: "specs/smoke", grep: /@first-visit/ },
    { name: "eval", dependencies: ["first-visit"] },
  ],
});
