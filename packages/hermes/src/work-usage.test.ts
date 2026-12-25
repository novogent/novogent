import assert from "node:assert/strict";
import { test } from "node:test";

import type { HermesApi } from "./api";
import { ROOM_SOURCE } from "./session-source";
import { readWorkPage } from "./work-usage";

const call = {
  model: "big",
  provider: "openrouter",
  calls: 2,
  input: 80,
  output: 30,
  cache_read: 10,
  cache_write: 4,
  reasoning: 5,
  estimated: 0.4,
  actual: null,
  status: "estimated",
};

const session = {
  id: "s1",
  root: "s1",
  source: "tui",
  title: "Plan the week",
  messaging: false,
  routine: null,
  card: null,
  helper: false,
  started: 1000,
  ended: 1060.5,
  active: 1060.5,
  used: [call],
};

/** An API host that answers every request with these sessions. */
function hub(sessions: unknown[], bodies: unknown[] = []) {
  const request: HermesApi["request"] = async (_method, path, options) => {
    assert.equal(path, "/api/plugins/novogent/usage/work");
    bodies.push(options.body);
    return options.schema.parse({ sessions, more: false });
  };
  return { api: { request } };
}

test("each session is counted for the routine, card, group or conversation it was for", async () => {
  const bodies: unknown[] = [];
  const page = await readWorkPage(
    hub(
      [
        { ...session, source: "cron", routine: "weekly", helper: true, id: "s2" },
        { ...session, source: "kanban", card: "t_1" },
        { ...session, title: "Bot Chat" },
        session,
        { ...session, source: "telegram", messaging: true, title: null },
        { ...session, source: ROOM_SOURCE, title: "not a member's copy" },
      ],
      bodies,
    ),
    "ada",
    { since: 5000, offset: 0 },
  );
  assert.deepEqual(
    page.sessions.map(({ kind, workId }) => [kind, workId]),
    [
      ["routine", "weekly"],
      ["card", "t_1"],
      ["chat", "Bot Chat"],
      ["topic", "s1"],
      ["topic", "s1"],
      ["other", "s1"],
    ],
  );
  const [first] = page.sessions;
  assert.equal(first?.helper, true);
  assert.equal(first?.endedAt, 1_060_500);
  assert.equal(first?.cost, 0.4);
  assert.deepEqual(bodies, [{ profile: "ada", since: 5, offset: 0, limit: 500 }]);
});

test("a plan's calls and calls without a price are told apart, neither of them read as free", async () => {
  const free = { ...call, estimated: 0, status: "included" };
  const { sessions } = await readWorkPage(
    hub([
      { ...session, used: [free, { ...free, status: null }] },
      { ...session, used: [call, { ...free, provider: "local", status: "unknown" }] },
    ]),
    "ada",
    { since: 0, offset: 0 },
  );
  assert.deepEqual(
    sessions.map(({ included, unpriced }) => ({ included, unpriced })),
    [
      { included: true, unpriced: false },
      { included: false, unpriced: true },
    ],
  );
});
