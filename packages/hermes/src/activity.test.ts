import assert from "node:assert/strict";
import { test } from "node:test";

import type { z } from "zod";

import { searchChats } from "./activity";

// `/api/sessions/search` rows as Hermes 1.0.5 answers them: one per conversation, the tip's title,
// source and last activity filled in from the stored session.
const row = (id: string, title: string | null, source: string, snippet: string) => ({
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
  const api = {
    request<T>(
      _method: string,
      path: string,
      request: { schema: z.ZodType<T>; query?: Record<string, unknown> },
    ) {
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
            row("20261217_bc", "Bot Chat", "tui", "the >>>zebra<<< again"),
            row("20261217_t1", "Launch plan", "tui", "a >>>zebra<<< for launch"),
            row("20261217_t2", null, "desktop", "an untitled >>>zebra<<<"),
            { ...row("20250101_t4", "Zebra list", "tui", "its first words"), role: null },
            row("cron_1", "Daily report", "cron", "the >>>zebra<<< count"),
            row("tg_1", "Ayşe", "telegram", "a >>>zebra<<< on the phone"),
          ],
        }),
      );
    },
  };
  const { hits, topics } = await searchChats(api, "ada", "zebra");
  assert.deepEqual(
    hits.map((hit) => hit.topic),
    [null, { id: "20261217_t1", title: "Launch plan" }, { id: "20261217_t2", title: null }],
  );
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
});
