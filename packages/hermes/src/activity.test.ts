import assert from "node:assert/strict";
import { test } from "node:test";

import type { z } from "zod";

import { searchChats } from "./activity";

// Rows of Hermes 1.0.5's `/api/sessions/search` and of Novogent's plugin, with the title, source and
// last activity of the chat as it goes on now.
const row = (id: string, title: string | null, source: string, snippet = "") => ({
  id,
  session_id: id,
  title,
  source,
  snippet,
  role: "assistant",
  last_active: 1_800_000_000,
  session_started: 1_799_000_000,
});

test("a search finds the Bot Chat and the topics, and leaves routine runs and messaging chats out", async () => {
  const queries: Record<string, unknown>[] = [];
  const asked: unknown[] = [];
  const api = {
    request<T>(
      _method: string,
      path: string,
      request: { schema: z.ZodType<T>; query?: Record<string, unknown>; body?: unknown },
    ) {
      if (path === "/api/plugins/novogent/search/passages") {
        asked.push(request.body);
        const passage = (id: string, title: string | null, source: string, snippet: string) => ({
          id,
          title,
          source,
          snippet,
          role: "user",
          at: 1_800_000_000,
          start: `[Ada] ${snippet}`,
          submissions: ["person:u1/s1"],
        });
        return Promise.resolve(
          request.schema.parse({
            passages: [
              passage("20261217_bc", "Bot Chat", "tui", "the >>>zebra<<< again"),
              passage("20261217_bc", "Bot Chat", "tui", "an older >>>zebra<<<"),
              {
                ...passage("20261217_t1", "Launch plan", "tui", "a >>>zebra<<<"),
                role: "assistant",
              },
              passage("20261217_t2", null, "desktop", "an untitled >>>zebra<<<"),
              passage("cron_1", "Daily report", "cron", "the >>>zebra<<< count"),
            ],
          }),
        );
      }
      queries.push(request.query ?? {});
      if (path === "/api/sessions")
        return Promise.resolve(
          request.schema.parse({
            sessions: [
              { ...row("20261217_t3", "İzin planı", "tui", ""), archived: true },
              row("20261217_bc", "Bot Chat", "tui", ""),
              row("20261217_p1", "Private chat 0123456789abcdef", "tui", ""),
            ],
          }),
        );
      return Promise.resolve(
        request.schema.parse({
          results: [
            row("20261217_bc", "Bot Chat", "tui"),
            row("20261217_t1", "Launch plan", "tui"),
            row("20261217_t2", null, "desktop"),
            row("20250101_t4", "Zebra list", "tui"),
            row("tg_1", "Ayşe", "telegram"),
          ],
        }),
      );
    },
  };
  const { hits, topics } = await searchChats(api, "ada", "zebra");
  assert.deepEqual(
    hits.map((hit) => hit.topic),
    [null, null, { id: "20261217_t1", title: "Launch plan" }, { id: "20261217_t2", title: null }],
    "a chat may answer more than once",
  );
  assert.deepEqual(hits[0]?.writer, { name: "Ada", ids: ["person:u1"] });
  assert.equal(hits[2]?.writer, null);
  assert.equal(hits[0]?.at, 1_800_000_000);
  assert.deepEqual(
    topics.map(({ topic, archived }) => [topic.title, archived]),
    [
      ["İzin planı", true],
      ["Launch plan", false],
      ["Zebra list", false],
    ],
    "titles come from the recent topics and from Hermes's own title matches",
  );
  assert.equal(
    queries[0]?.sources,
    "local,cli,tui,desktop,gui",
    "Hermes searches a person's chats only",
  );

  queries.length = 0;
  const mine = await searchChats(api, "ada", "zebra", { role: "user", after: 5 });
  assert.deepEqual(mine.topics, [], "a title has no writer and no day");
  assert.equal(queries.length, 0);
  assert.deepEqual(asked.at(-1), {
    profile: "ada",
    query: "zebra",
    sources: ["local", "cli", "tui", "desktop", "gui"],
    role: "user",
    after: 5,
  });
});
