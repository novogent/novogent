import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";

import { answerPendingWrite, PendingWriteBusy, PendingWriteRefused } from "./learning";

const ID = "0a1b2c3d";

/** A Bot with one memory write waiting; its turn goes on for `busyFor` answers. */
async function waiting(t: TestContext, busyFor: number, takes = true) {
  const home = await mkdtemp(join(tmpdir(), "novogent-learning-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const folder = join(home, "profiles", "ada", "pending", "memory");
  await mkdir(folder, { recursive: true });
  const file = join(folder, `${ID}.json`);
  const record = { id: ID, action: "add", summary: "", origin: "foreground", created_at: 1 };
  await writeFile(file, JSON.stringify({ ...record, payload: { content: "Tuesday" } }));
  const asked: string[] = [];
  const bot = {
    profile: "ada",
    async dispatchCommand(name: string, arg: string) {
      asked.push(`${name} ${arg}`);
      if (asked.length <= busyFor) return { type: "exec", output: "Yanıt sürüyor." };
      if (takes) await rm(file);
      return { type: "exec", output: takes ? "Approved." : "Failed: no entry matched." };
    },
    queueState: async () => ({ running: asked.length < busyFor, queued: [], started: [] }),
  };
  return { install: { home }, bot, asked };
}

test("a write answered while a reply ends is saved once the turn is over", async (t) => {
  const { install, bot, asked } = await waiting(t, 2);
  await answerPendingWrite(install, bot, "memory", ID, true, 0);
  assert.deepEqual(asked, Array(3).fill(`memory approve ${ID}`));
});

test("a turn that goes on is told apart from a write Hermes refused", async (t) => {
  const long = await waiting(t, 100);
  await assert.rejects(
    answerPendingWrite(long.install, long.bot, "memory", ID, true, 0),
    PendingWriteBusy,
  );
  const moved = await waiting(t, 0, false);
  await assert.rejects(
    answerPendingWrite(moved.install, moved.bot, "memory", ID, true, 0),
    (error) => error instanceof PendingWriteRefused && /no entry matched/.test(error.message),
  );
});
