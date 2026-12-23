// A disposable companion for the two-home smoke stack. Its parent passes a
// single-use code by IPC and can cut the socket without stopping Hermes.
import { randomBytes } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { once } from "node:events";

import { HermesHub, learning } from "@novogent/hermes";
import { companionConfig, companionKey } from "@novogent/installer/companion-config";
import { developmentHome, requireContractModel } from "@novogent/scripts/src/dev-hermes.mjs";
import { z } from "zod";

import { connectCompanion } from "../src/companion-link";

const lab = developmentHome("second");
if (!process.send || lab.port !== 5734) throw new Error("Missing two-home smoke environment");
await requireContractModel(lab.port);
const { home } = lab;
const promptDir = join(home, "novogent");
const scripts = [
  "workspace.json",
  "roles.json",
  "directory.md",
  "goals.md",
  "card-ratings.json",
  "conduct.md",
  "operating-policy.md",
  "held-sends.json",
  "authority.json",
  "memory.json",
];
if (existsSync(join(promptDir, "authority.json")) || existsSync(join(promptDir, "server.json")))
  throw new Error("The secondary fixture is in use");
if (
  readdirSync(join(home, "profiles"))
    .filter((name) => !name.startsWith("."))
    .sort()
    .join() !== "ada,bora"
)
  throw new Error("Unexpected smoke roster");
const configs = [home, join(home, "profiles", "ada"), join(home, "profiles", "bora")].map((path) =>
  join(path, "config.yaml"),
);
for (const path of configs) {
  const cron = join(dirname(path), "cron", "jobs.json");
  if (existsSync(cron) && JSON.parse(readFileSync(cron, "utf8")).jobs.length)
    throw new Error("The secondary fixture has scheduled work");
}
const saved = mkdtempSync(join(dirname(home), "smoke-"));
const prior = new Map<string, string>();
const hub = await HermesHub.fromEnv(
  { HERMES_HOME: home, HERMES_GATEWAY_LOCK_DIR: lab.locks },
  { client: { name: "novogent-contract", version: "0.0.1" }, cwd: lab.outside },
);
const lifetime = new AbortController();
process.once("disconnect", () => lifetime.abort());
const tool = z.strictObject({
  name: z.literal("escalate"),
  args: z.record(z.string(), z.unknown()),
});
const channel = z.object({
  url: z.string().regex(/^http:\/\/127\.0\.0\.1:\d+$/),
  token: z.string(),
});
async function invoke(input: z.infer<typeof tool>) {
  const { url, token } = channel.parse(
    JSON.parse(readFileSync(join(promptDir, "server.json"), "utf8")),
  );
  const reply = await fetch(url + "/plugin/tools/" + input.name, {
    method: "POST",
    redirect: "error",
    headers: { authorization: "Bearer " + token, "content-type": "application/json" },
    body: JSON.stringify({ profile: "ada", session: "smoke", args: input.args }),
    signal: lifetime.signal,
  });
  if (!reply.ok) throw new Error("Plugin rejected request");
  const parsed = z
    .object({
      ok: z.literal(true),
      result: z.object({
        id: z.string().optional(),
      }),
    })
    .parse(await reply.json());
  return parsed.result;
}
let active: Awaited<ReturnType<typeof connectCompanion>> | undefined;
let begun = false;
// A lost IPC connection can end the child before asynchronous shutdown finishes.
// Restore the parked files synchronously even on that exit path.
process.once("exit", () => {
  const endpoint = join(promptDir, "server.json");
  if (begun && existsSync(endpoint) && lstatSync(endpoint).isFile()) {
    const owner = z
      .object({ pid: z.number() })
      .safeParse(JSON.parse(readFileSync(endpoint, "utf8")));
    if (owner.success && owner.data.pid === process.pid) rmSync(endpoint);
  }
  if (begun) for (const path of scripts) rmSync(join(promptDir, path), { force: true });
  for (const [path, parked] of prior) renameSync(parked, path);
  rmSync(saved, { recursive: true });
});
try {
  for (const path of [...configs, ...scripts.map((name) => join(promptDir, name))]) {
    if (!existsSync(path)) continue;
    if (!lstatSync(path).isFile()) throw new Error("Unsafe fixture file");
    const parked = join(saved, String(prior.size));
    renameSync(path, parked);
    prior.set(path, parked);
    if (configs.includes(path)) copyFileSync(parked, path);
  }
  begun = true;
  // The billing check measures one chat call. A periodic review of earlier
  // turns would add a second call to the same Bot's usage.
  await learning.setLearningSettings(hub.api, "ada", { review: false });
  const { identity } = await hub.discover();
  process.send("ready");
  const receive = async (): Promise<unknown> => {
    const [value]: unknown[] = await once(process, "message", { signal: lifetime.signal });
    return value;
  };
  const { code, origin } = z
    .strictObject({ code: z.string(), origin: z.string().regex(/^http:\/\/127\.0\.0\.1:\d+$/) })
    .parse(await receive());
  const [company, grant] = code.split(".");
  let config = companionConfig.parse({
    address: "smoke",
    origin,
    company,
    bin: hub.install.bin,
    agentDir: hub.install.agentDir,
    credential: randomBytes(32).toString("base64url"),
  });
  const connect = (key?: string) => connectCompanion(config, hub, identity, lifetime.signal, key);
  const enroll = async (key?: string) => {
    const enrolled = await connect(companionKey.parse(key));
    enrolled.close();
    await enrolled.closed;
  };
  await enroll(grant);
  process.send("paired");
  while (!lifetime.signal.aborted) {
    const command = await receive();
    if (command === "end") break;
    const { data: renewed } = z.strictObject({ pair: z.string() }).safeParse(command);
    if (renewed) {
      config = { ...config, credential: randomBytes(32).toString("base64url") };
      await enroll(renewed.pair.split(".")[1]);
    } else if (command === "connect") {
      active = await connect();
      await Promise.race([
        active.admitted,
        active.closed.then(() => {
          throw new Error("Admission failed");
        }),
      ]);
    } else if (command === "revoked") {
      const rejected = await connect().catch(() => null);
      if (rejected) {
        rejected.close();
        throw new Error("Revoked credential accepted");
      }
    } else {
      if (command !== "drop") {
        await invoke(tool.parse(command));
        // Lose the caller's receipt after acceptance. Only the company log can identify the decision.
      }
      active?.close();
      await active?.closed;
      active = undefined;
    }
    if (process.connected) process.send("ok");
  }
} catch (error) {
  if (!lifetime.signal.aborted) {
    process.send?.({ failure: error instanceof Error ? error.name : "unknown" });
    process.exitCode = 1;
  }
} finally {
  lifetime.abort();
  await active?.closed;
  await hub.close();
  if (process.connected) process.disconnect?.();
}
