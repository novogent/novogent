import assert from "node:assert/strict";
import { test } from "node:test";

import { deliveredReply } from "./silence";

test("a reply that is only a silence marker reads as nothing, and a closing marker line is dropped", () => {
  for (const bare of ["[SILENT]", "[ silent ]", "*NO_REPLY*", "no reply.", "​[SILENT]"])
    assert.equal(deliveredReply(bare), "", bare);
  assert.equal(deliveredReply("Paris.\n\nNO_REPLY\n"), "Paris.");
});

test("a marker inside prose, or a word that only starts like one, stays as written", () => {
  for (const prose of ["NO problem", "Reply NO_REPLY to skip.", "[SILENT", "Done.\n\nNO problem"])
    assert.equal(deliveredReply(prose), prose);
});
