import assert from "node:assert/strict";
import { test } from "node:test";

import { HermesApiError, type HermesApi } from "./api";
import { sessionSource } from "./session-source";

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
