import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { isKeptApart, keepApart } from "./apart";
import type { HermesHub } from "./hub";

const plain = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

function merge(into: Record<string, unknown>, from: Record<string, unknown>) {
  for (const [key, value] of Object.entries(from)) {
    const held = into[key];
    if (plain(value) && plain(held)) merge(held, value);
    else into[key] = structuredClone(value);
  }
}

/** A home with one Bot's notes, its config, and a `hermes` that answers `refresh-prompts` or fails. */
async function fixture(t: TestContext) {
  const home = await mkdtemp(join(tmpdir(), "novogent-apart-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const memories = join(home, "profiles", "ada", "memories");
  await mkdir(memories, { recursive: true });
  await writeFile(join(memories, "MEMORY.md"), "Ece is looking for another job.");
  const bin = join(home, "hermes");
  const answers = async (works: boolean) => {
    await writeFile(
      bin,
      works ? `#!/bin/sh\necho '{"epoch":1,"sessions":1}'\n` : "#!/bin/sh\nexit 1\n",
    );
    await chmod(bin, 0o755);
  };
  const config: Record<string, unknown> = { memory: { provider: "novogent" } };
  const api = {
    request: async (method: string, _path: string, input: { body?: unknown; schema: any }) => {
      if (method === "GET") return input.schema.parse(config);
      if (plain(input.body) && plain(input.body.config)) merge(config, input.body.config);
      return input.schema.parse({ ok: true });
    },
  };
  // Only the config routes and the install are used.
  const hub = { api, install: { home, bin } } as unknown as HermesHub;
  return { hub, memories, config, answers };
}

test("a Bot kept apart has its notes out of Hermes's reach and none of them lost", async (t) => {
  const { hub, memories, config, answers } = await fixture(t);
  await answers(true);
  assert.equal(await isKeptApart(hub.api, "ada"), false);
  await keepApart(hub, "ada");
  assert.equal(await isKeptApart(hub.api, "ada"), true);
  assert.deepEqual(config.memory, {
    provider: "novogent",
    memory_enabled: false,
    user_profile_enabled: false,
  });
  assert.deepEqual(await readdir(memories), ["set-aside"]);
  const [day] = await readdir(join(memories, "set-aside"));
  assert.match(
    await readFile(join(memories, "set-aside", day!, "MEMORY.md"), "utf8"),
    /another job/,
  );
});

test("a chat that could still hold the notes leaves the Bot not kept apart until it is asked again", async (t) => {
  const { hub, answers } = await fixture(t);
  await answers(false);
  await assert.rejects(keepApart(hub, "ada"));
  assert.equal(await isKeptApart(hub.api, "ada"), false);
  await answers(true);
  await keepApart(hub, "ada");
  assert.equal(await isKeptApart(hub.api, "ada"), true);
});
