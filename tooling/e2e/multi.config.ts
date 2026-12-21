import { harnessConfig } from "./src/config.ts";

// Give enrollment and revocation their own company. Neither should change a
// later single-home spec's roster, pause acknowledgements or access history.
export default harnessConfig({
  testDir: "specs/multi",
  projects: [{ name: "two-homes" }],
});
