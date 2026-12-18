import { surfaceIds } from "./src/perf/budgets.ts";
import { harnessConfig } from "./src/config.ts";

// `pnpm perf [surface…]`: vitals on the smoke stack, whose web app is served
// from a production build here, because the ceilings describe a production
// build. The build goes under the run directory, never into apps/web/dist.
export default harnessConfig({
  testDir: "specs/perf",
  globalSetup: "./src/stack/global-setup.ts",
  metadata: { webMode: "preview" },
  projects: surfaceIds.map((surface) => ({
    name: `perf-${surface}`,
    testMatch: new RegExp(`/${surface}\\.spec\\.ts$`),
  })),
});
