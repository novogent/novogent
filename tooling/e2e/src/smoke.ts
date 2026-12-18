import { spawn } from "node:child_process";

// `pnpm smoke [--evidence] [spec…]`: the smoke specs on their isolated stack. `--evidence` is
// Novogent's own flag, which Playwright would refuse, so it becomes `NOVOGENT_SMOKE_EVIDENCE` for
// the workers (src/capture.ts) and every other argument goes to `playwright test`.
const args = process.argv.slice(2);
const env = { ...process.env };
delete env.NOVOGENT_SMOKE_EVIDENCE;
if (args.includes("--evidence")) env.NOVOGENT_SMOKE_EVIDENCE = "1";

const child = spawn("playwright", ["test", ...args.filter((arg) => arg !== "--evidence")], {
  stdio: "inherit",
  env,
});
for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => child.kill(signal));
child.on("error", (error) => {
  console.error(`smoke: ${error.message}`);
  process.exitCode = 127;
});
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
