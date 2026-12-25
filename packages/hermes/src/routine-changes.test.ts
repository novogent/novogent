import assert from "node:assert/strict";
import { appendFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import type { z } from "zod";

import type { HermesHub } from "./hub";
import { writeChanges } from "./routine-changes";
import { checksOf, dropUnusedCheck } from "./routine-check";

test("the script that waits for changes is no check of its own until somebody rewrites it", async () => {
  const root = await mkdtemp(join(tmpdir(), "novogent-changes-"));
  try {
    const home = join(root, "home");
    const scripts = join(home, "scripts");
    await mkdir(home);
    const hub = {
      workspace: join(root, 'the "work" folder'),
      api: {
        request: <T>(_method: string, _path: string, request: { schema: z.ZodType<T> }) =>
          Promise.resolve(request.schema.parse({ profiles: [{ name: "ada", path: home }] })),
      },
    } as unknown as HermesHub;

    const { script } = await writeChanges(hub, "ada");
    assert.notEqual((await writeChanges(hub, "ada")).script, script, "each routine has its own");
    assert.match(
      await readFile(join(scripts, script), "utf8"),
      /FOLDER = ".*the \\"work\\" folder"/,
    );
    const job = { id: "j1", profile: "ada", script };
    assert.equal((await checksOf(hub, [job])).size, 0);

    await appendFile(join(scripts, script), "print('mine')\n");
    assert.equal((await checksOf(hub, [job])).get(job)?.managed, false);

    await writeFile(join(scripts, script.replace(".py", ".json")), "{}");
    await dropUnusedCheck(hub, "ada", script, []);
    const left = await readdir(scripts);
    assert.deepEqual(
      left.filter((name) => name.startsWith(script.slice(0, -3))),
      [],
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
