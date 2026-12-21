import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

import type { z } from "zod";

import type { HermesHub } from "./hub";
import { CheckRefused, checksOf, dropUnusedCheck, writeCheck } from "./routine-check";
import type { CronJob } from "./routines";

/** A hub over a temporary working folder and one profile home. */
async function setup() {
  const root = await mkdtemp(join(tmpdir(), "novogent-check-"));
  const workspace = join(root, "work");
  const home = join(root, "home");
  await mkdir(join(workspace, "bin"), { recursive: true });
  await mkdir(home);
  await writeFile(join(workspace, "bin", "gate.sh"), `echo "$1"\necho '{"wakeAgent": false}'\n`);
  await writeFile(join(root, "outside.sh"), "echo no\n");
  const hub = {
    workspace,
    api: {
      request: <T>(_method: string, _path: string, request: { schema: z.ZodType<T> }) =>
        Promise.resolve(request.schema.parse({ profiles: [{ name: "ada", path: home }] })),
    },
  } as unknown as HermesHub;
  return { hub, home, done: () => rm(root, { recursive: true, force: true }) };
}

const job = (script: string): CronJob => ({ id: "j1", profile: "ada", script });

test("a check becomes a script in the Bot's home that runs the file, and reads back as it was set", async () => {
  const { hub, home, done } = await setup();
  try {
    const check = { file: "bin/gate.sh", args: ["it's here"] };
    const { script, workdir } = await writeCheck(hub, "ada", check);
    assert.match(script, /^novogent-check-[0-9a-f]{16}\.sh$/);
    assert.equal(workdir.endsWith("work"), true);
    const { stdout } = await promisify(execFile)("bash", [join(home, "scripts", script)]);
    assert.equal(stdout, `it's here\n{"wakeAgent": false}\n`);
    const managed = job(script);
    const other = { ...job("own.py"), profile: "bora" };
    const checks = await checksOf(hub, [managed, other]);
    assert.deepEqual(checks.get(managed), { ...check, managed: true });
    assert.deepEqual(checks.get(other), {
      file: "own.py",
      args: [],
      managed: false,
    });
    await dropUnusedCheck(hub, "ada", script, [job(script)]);
    assert.ok(await readFile(join(home, "scripts", script), "utf8"));
    await dropUnusedCheck(hub, "ada", script, []);
    await assert.rejects(readFile(join(home, "scripts", script)));
  } finally {
    await done();
  }
});

test("a file outside the working folder, or one that is not there, sets no check", async () => {
  const { hub, done } = await setup();
  try {
    for (const file of ["../outside.sh", "/etc/passwd", "bin", "bin/none.sh"]) {
      await assert.rejects(writeCheck(hub, "ada", { file, args: [] }), CheckRefused, file);
    }
  } finally {
    await done();
  }
});
