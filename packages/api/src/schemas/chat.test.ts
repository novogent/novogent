import assert from "node:assert/strict";
import { test } from "node:test";

import { leadingCommand } from "./chat.ts";

test("a command is named as Hermes reads it, and a message or a path is none", () => {
  for (const text of [
    "/Approvals off",
    " /approvals@any_bot off",
    "@url:a\n/approvals off",
    "@FILE:x\n\n/approvals off",
    "/approvals\u001foff",
    "\u001f/approvals",
    "/approvals\u0085",
  ])
    assert.equal(leadingCommand(text), "approvals", JSON.stringify(text));
  for (const text of ["/etc/hosts is wrong", "and/or", "@ada /pause", "/", "", "/ pause"])
    assert.equal(leadingCommand(text), null, text);
});
