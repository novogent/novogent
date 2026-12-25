import assert from "node:assert/strict";
import { test } from "node:test";

import type { z } from "zod";

import type { HermesApi } from "./api";
import { HermesRoutines, STEP_LIMIT_REQUEST } from "./routines";

/** A Hermes whose job had one finished run, with the messages of its session. */
const hermes = (messages: { role: string; content: string }[]) =>
  new HermesRoutines({
    request: <T>(_method: string, path: string, { schema }: { schema: z.ZodType<T> }) =>
      Promise.resolve(
        schema.parse(
          path.endsWith("/messages")
            ? { messages }
            : {
                runs: [
                  {
                    id: "run-1",
                    source: "cron",
                    started_at: 1,
                    ended_at: 2,
                    end_reason: "cron_complete",
                    execution_outcome: { status: "completed" },
                  },
                ],
              },
        ),
      ),
  } as unknown as HermesApi);

const job = { id: "j1", profile: "ada" };

test("a run Hermes asked for a summary at its step limit is cut, and its summary is how far it came", async () => {
  const [run] = await hermes([
    { role: "user", content: "Compare the ten offers." },
    { role: "tool", content: "Offer 3" },
    { role: "user", content: STEP_LIMIT_REQUEST },
    { role: "assistant", content: "I compared three of ten." },
  ]).recentRuns(job, 1);
  assert.deepEqual([run?.cut, run?.output], [true, "I compared three of ten."]);
});

test("a run that only quotes that sentence finished", async () => {
  const [run] = await hermes([
    { role: "user", content: `Look for this sentence: ${STEP_LIMIT_REQUEST}` },
    { role: "assistant", content: STEP_LIMIT_REQUEST },
  ]).recentRuns(job, 1);
  assert.equal(run?.cut, false);
});
