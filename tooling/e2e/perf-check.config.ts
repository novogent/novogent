import { harnessConfig } from "./src/config.ts";

// `pnpm perf:check`: route coverage and byte budgets of an existing web build,
// plus the harness's own checks on fixed inputs. It starts no stack and never builds.
export default harnessConfig({
  testDir: "specs/perf",
  projects: [{ name: "perf-static", testMatch: /\/static\.spec\.ts$/ }],
});
