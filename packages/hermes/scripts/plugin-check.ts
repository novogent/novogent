// Checks Novogent's Hermes plugin (`hermes-plugin/`) with the installed Hermes: Hermes's own plugin
// doctor, then the plugin's tests on the Python that Hermes runs it with. Run from the repository
// root: pnpm hermes:plugin
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { resolve } from "node:path";

import { hermesProcessEnv, resolveHermesInstall } from "../src/index";

// The doctor imports the plugin and starts Hermes's plugin runtime, so the check runs only with the
// repository's development home, never a home that may run a real company.
const devHome = resolve(import.meta.dirname, "../../../.dev/hermes");
if (!process.env.HERMES_HOME || resolve(process.env.HERMES_HOME) !== devHome) {
  console.error(
    `plugin: refusing HERMES_HOME=${process.env.HERMES_HOME ?? "(unset)"}; run \`pnpm hermes:plugin\`, which uses ${devHome}`,
  );
  process.exit(2);
}

const plugin = resolve(import.meta.dirname, "../../../hermes-plugin");
const install = await resolveHermesInstall(process.env);
// Without TMPDIR Hermes puts temporary files in its home's scratch folder, and the development home
// lies inside this repository: a test's git folder there would find the repository above it.
const env = {
  ...hermesProcessEnv(install),
  PYTHONDONTWRITEBYTECODE: "1",
  TMPDIR: process.env.TMPDIR ?? tmpdir(),
};

const run = (title: string, command: string, args: string[]): void => {
  console.log(`plugin: ${title}`);
  const result = spawnSync(command, args, {
    env,
    stdio: "inherit",
    cwd: plugin,
  });
  if (result.status !== 0) {
    console.error(`plugin: FAIL ${title} (${result.error?.message ?? `exit ${result.status}`})`);
    process.exit(1);
  }
};

run("hermes plugins doctor", install.bin, ["plugins", "doctor", plugin, "--ci"]);
// The launcher's `--run-module` runs a module on Hermes's own interpreter with its checkout on the
// path, as Hermes loads the plugin; an installation has no venv of its own to point at.
run("tests", install.bin, ["--run-module", "unittest", "discover", "-s", "tests"]);
console.log(`plugin: ok (hermes ${install.version ?? "?"})`);
