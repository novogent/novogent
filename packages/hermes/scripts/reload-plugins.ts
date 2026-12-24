// Has a running development gateway load Novogent's plugin again for every Bot that has it. The
// gateway outlives a smoke run, so without this the next run would test the plugin as it was when
// the gateway started. One that runs an older Hermes than the installed one is stopped instead, as
// Hermes asks of its clients: its workers run the new code and it refuses what they send. The server
// starts the next one. Run by the smoke stack (tooling/e2e/src/stack/stack.ts), under its lock.
// Usage: tsx scripts/reload-plugins.ts [primary|second|smoke-<n>]

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { z } from "zod";

import { developmentHome, isSmokeWorkspace } from "@novogent/scripts/src/dev-hermes.mjs";

import { reloadPlugins } from "../src/control";
import { hermesProcessEnv, resolveHermesInstall } from "../src/install";

const variant = process.argv[2] ?? "primary";

const verdictSchema = z.object({
  client_code_sha: z.string().nullish(),
  endpoint: z.object({ code_sha: z.string().nullish() }).nullish(),
});
const ownerSchema = z.object({ pid: z.number().int().positive(), hermes_home: z.string() });

const running = (pid: number): boolean => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

/** Stops a smoke workspace's gateway when it runs another Hermes than the installed one. */
async function stopOlderGateway(home: string, locks: string): Promise<void> {
  const install = await resolveHermesInstall({
    ...process.env,
    HERMES_HOME: home,
    HERMES_GATEWAY_LOCK_DIR: locks,
  });
  const answer = execFileSync(install.bin, ["gateway", "ensure", "--json", "--timeout", "60"], {
    env: hermesProcessEnv(install),
    timeout: 90_000,
    encoding: "utf8",
  });
  const { client_code_sha: installed, endpoint } = verdictSchema.parse(JSON.parse(answer));
  if (!installed || !endpoint?.code_sha || installed === endpoint.code_sha) return;
  if (!isSmokeWorkspace(variant)) {
    console.warn(
      `The ${variant} gateway runs an older Hermes: board cards fail until it restarts.`,
    );
    return;
  }
  const state = JSON.parse(readFileSync(join(home, "gateway_state.json"), "utf8"));
  const owner = ownerSchema.parse(state);
  if (realpathSync(owner.hermes_home) !== realpathSync(home))
    throw new Error("The gateway's record names another Hermes home");
  process.kill(owner.pid, "SIGTERM");
  for (let tries = 0; running(owner.pid); tries += 1) {
    if (tries === 120) throw new Error("The gateway of the older Hermes did not stop");
    await wait(500);
  }
  console.log("stopped a gateway that ran an older Hermes");
}

const { home, locks } = developmentHome(variant);
const bots = readdirSync(join(home, "profiles")).filter((name) =>
  existsSync(join(home, "profiles", name, "plugins", "novogent")),
);
await stopOlderGateway(home, locks);
const failed: string[] = [];
for (const profile of ["default", ...bots]) {
  const outcome = await reloadPlugins({ home }, profile);
  console.log(`${profile}: ${outcome}`);
  if (outcome === "failed") failed.push(profile);
}
if (failed.length > 0) {
  console.error(`The gateway kept the plugins it had for: ${failed.join(", ")}`);
  process.exit(1);
}
