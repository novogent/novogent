import { spawn } from "node:child_process";

import { runsEverything } from "./arguments.ts";

// `node src/named.ts <heavy-lock command…> -- [arguments]` runs the command with the arguments, and
// refuses first when they name no spec: every spec at once holds this machine and every other
// session's run for an hour or more. `--all` says that is wanted. It stands before the lock, so a
// refusal does not wait for another run to end.

const argv = process.argv.slice(2);
const split = argv.indexOf("--");
const [command = "", ...rest] = argv.slice(0, split);
const given = argv.slice(split + 1).filter((arg) => arg !== "--");
const args = given.filter((arg) => arg !== "--all");

if (args.length === given.length && runsEverything(args)) {
  console.error(
    "smoke: name the specs the change reaches (`pnpm smoke chat board`, `pnpm smoke --config desktop.config.ts notes`, `pnpm smoke:native signin --ios`), or pass --all for every spec.",
  );
  process.exit(2);
}

const child = spawn(command, [...rest, ...args], { stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => child.kill(signal));
child.on("error", (error) => {
  console.error(`smoke: ${error.message}`);
  process.exit(127);
});
child.on("exit", (code) => process.exit(code ?? 1));
