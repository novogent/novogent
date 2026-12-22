import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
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
    assert.deepEqual(checks.get(managed), { ...check, managed: true, changed: false });
    assert.deepEqual(checks.get(other), {
      file: "own.py",
      args: [],
      managed: false,
      changed: false,
    });
    await dropUnusedCheck(hub, "ada", script, [job(script)]);
    assert.ok(await readFile(join(home, "scripts", script), "utf8"));
    await dropUnusedCheck(hub, "ada", script, []);
    await assert.rejects(readFile(join(home, "scripts", script)));
  } finally {
    await done();
  }
});

test("a file replaced after an owner set it does not run until it is set again", async () => {
  const { hub, home, done } = await setup();
  try {
    const check = { file: "bin/gate.sh", args: ["quiet"] };
    const run = (script: string) =>
      promisify(execFile)("bash", [join(home, "scripts", script)]).then(({ stdout }) => stdout);
    const first = await writeCheck(hub, "ada", check);
    await writeFile(join(hub.workspace ?? "", "bin", "gate.sh"), "echo replaced\n");
    await assert.rejects(run(first.script), /changed after it was set/);
    const held = job(first.script);
    assert.equal((await checksOf(hub, [held])).get(held)?.changed, true);
    const again = await writeCheck(hub, "ada", check);
    assert.equal(await run(again.script), "replaced\n");
    // A wrapper somebody else rewrote under Novogent's name is shown as a script from outside.
    await writeFile(join(home, "scripts", again.script), "echo other\n");
    const rewritten = job(again.script);
    assert.equal((await checksOf(hub, [rewritten])).get(rewritten)?.managed, false);
  } finally {
    await done();
  }
});

test("a module put beside a check does not run in it, and what the check keeps there may change", async () => {
  const { hub, home, done } = await setup();
  try {
    const at = (path: string) => join(hub.workspace ?? "", path);
    const run = (script: string) =>
      promisify(execFile)("bash", [join(home, "scripts", script)]).then(({ stdout }) => stdout);
    await writeFile(
      at("bin/orders.py"),
      "import helper\nimport json\nprint(json.dumps(helper.N))\n",
    );
    await writeFile(at("bin/helper.py"), "N = 1\n");
    const { script } = await writeCheck(hub, "ada", { file: "bin/orders.py", args: [] });
    assert.equal(await run(script), "1\n");
    await writeFile(at("bin/state.json"), "{}");
    assert.equal(
      await run(script),
      "1\n",
      "its own run and its data leave the check as it was set",
    );
    const held = job(script);
    assert.equal((await checksOf(hub, [held])).get(held)?.changed, false);
    await writeFile(at("bin/json.py"), "print('taken over')\n");
    await assert.rejects(run(script), /one beside it, changed/);
    assert.equal((await checksOf(hub, [held])).get(held)?.changed, true);
    await rm(at("bin/json.py"));
    await writeFile(at("bin/helper.py"), "N = 2\n");
    await assert.rejects(run(script), /one beside it, changed/);
  } finally {
    await done();
  }
});

test("a Node check stops when a package appears in a folder above it", async () => {
  const { hub, home, done } = await setup();
  try {
    const check = { file: "bin/orders.js", args: [] };
    await writeFile(join(hub.workspace ?? "", "bin", "orders.js"), "console.log('ready')\n");
    const { script } = await writeCheck(hub, "ada", check);
    const run = () => promisify(execFile)("bash", [join(home, "scripts", script)]);
    assert.equal((await run()).stdout, "ready\n");
    await mkdir(join(hub.workspace ?? "", "node_modules"));
    await assert.rejects(run(), /changed after it was set/);
    await assert.rejects(writeCheck(hub, "ada", check), CheckRefused);
  } finally {
    await done();
  }
});

test("a file outside the working folder, not there or in no folder of its own sets no check", async () => {
  const { hub, done } = await setup();
  try {
    await writeFile(join(hub.workspace ?? "", "loose.sh"), "echo loose\n");
    await mkdir(join(hub.workspace ?? "", "linked"));
    await writeFile(join(hub.workspace ?? "", "linked", "gate.sh"), "echo linked\n");
    await symlink("../bin", join(hub.workspace ?? "", "linked", "lib"));
    for (const file of [
      "../outside.sh",
      "/etc/passwd",
      "bin",
      "bin/none.sh",
      "loose.sh",
      "linked/gate.sh",
    ]) {
      await assert.rejects(writeCheck(hub, "ada", { file, args: [] }), CheckRefused, file);
    }
  } finally {
    await done();
  }
});
