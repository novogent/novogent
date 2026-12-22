import assert from "node:assert/strict";
import { test } from "node:test";

import { turnAuthor } from "./turn";

test("a turn joined from several messages is a person's only when they wrote all of them", () => {
  const row = (...ids: string[]) => [
    { role: "user", row_id: 1, display_metadata: { submission_id: ids[0], submission_ids: ids } },
  ];
  assert.equal(turnAuthor(row("person:u1/a", "person:u1/b"), "person:u1/a"), "u1");
  assert.equal(turnAuthor(row("person:u1/a", "person:u2/b"), "person:u1/a"), null);
});
