import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { switchPlugin } from "./plugin-switch";

/** A stand-in for the `hermes` command that fails with `stderr` on its first `failures` runs. */
async function command(t: TestContext, failures: number, stderr: string) {
  const home = await mkdtemp(join(tmpdir(), "novogent-switch-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const bin = join(home, "hermes");
  const calls = join(home, "calls");
  await writeFile(
    bin,
    `#!/bin/sh
echo "$@" >> "${calls}"
if [ "$(wc -l < "${calls}")" -le ${failures} ]; then echo "${stderr}" >&2; exit 1; fi
`,
    { mode: 0o755 },
  );
  return {
    hub: { install: { home, bin, agentDir: home } },
    calls: async () => (await readFile(calls, "utf8")).trim().split("\n"),
  };
}

test("a plugin is switched again when another writer changed the profile's settings", async (t) => {
  const { hub, calls } = await command(t, 2, "plugins_admission.SelectionRaced: retry.");
  await switchPlugin(hub, "clerk", "novogent", true);
  const line = "-p clerk plugins enable novogent --no-allow-tool-override";
  assert.deepEqual(await calls(), [line, line, line]);
});

test("another refusal is told at once", async (t) => {
  const { hub, calls } = await command(t, 1, "AdmissionRefused: no");
  await assert.rejects(switchPlugin(hub, "clerk", "novogent", false), /AdmissionRefused/);
  assert.deepEqual(await calls(), ["-p clerk plugins disable novogent"]);
});
