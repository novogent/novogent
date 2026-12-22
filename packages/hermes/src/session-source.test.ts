import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesApiError, type HermesApi } from "./api";
import { sessionPeer, sessionSource } from "./session-source";

test("a session names whom it is with as Hermes recorded them, and nothing it left out", async () => {
  const row: Record<string, unknown> = { id: "s1", source: "telegram" };
  const api: Pick<HermesApi, "request"> = {
    request: async (_method, _path, { schema }) => schema.parse(row),
  };
  assert.deepEqual(await sessionPeer(api, "ada", "s1"), {
    source: "telegram",
    createdSource: null,
    userId: null,
    chatId: null,
    chatType: null,
  });
  Object.assign(row, { created_source: "telegram", user_id: "42", chat_id: "42", chat_type: "dm" });
  assert.deepEqual(await sessionPeer(api, "ada", "s1"), {
    source: "telegram",
    createdSource: "telegram",
    userId: "42",
    chatId: "42",
    chatType: "dm",
  });
  assert.equal(await sessionPeer(api, "ada", "s"), null, "a part of an id is no session");
});

test("a session is known by its whole id, and one the profile does not hold is none", async () => {
  const api: Pick<HermesApi, "request"> = {
    async request(method, path, { profile, schema }) {
      assert.deepEqual([method, profile], ["GET", "ada"]);
      if (path === "/api/sessions/gone") throw new HermesApiError("Session not found", 404);
      if (path === "/api/sessions/down") throw new HermesApiError("Bad gateway", 502);
      return schema.parse({ id: "20261222_ab", source: "telegram" });
    },
  };
  assert.equal(await sessionSource(api, "ada", "20261222_ab"), "telegram");
  assert.equal(await sessionSource(api, "ada", "2026"), null);
  assert.equal(await sessionSource(api, "ada", "gone"), null);
  await assert.rejects(sessionSource(api, "ada", "down"), { status: 502 });
});
