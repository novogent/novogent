import assert from "node:assert/strict";
import { test } from "node:test";

import { askFromRequest } from "./asks";
import type { RawServerRequest } from "./gateway-module";

// An approval request as Hermes 0.23.4's gateway sends it: computer_use goes through the same
// command gate as the terminal and names its action on the command line.
const approval = (command: string): RawServerRequest => ({
  id: "7",
  method: "approval",
  params: { session_id: "s1", command, description: "Allow it?", choices: ["once", "deny"] },
  respond: () => undefined,
  fail: () => undefined,
});

test("an action on the Bot's computer is a screen approval holding the action", () => {
  const ask = askFromRequest(approval("computer_use: click at (720, 877)"));
  assert.equal(ask?.kind, "approval");
  assert.deepEqual(ask?.kind === "approval" && [ask.target, ask.command], [
    "screen",
    "click at (720, 877)",
  ]);
});

test("a terminal command stays a command approval with its whole line", () => {
  const ask = askFromRequest(approval("rm -rf build"));
  assert.deepEqual(ask?.kind === "approval" && [ask.target, ask.command], [
    "command",
    "rm -rf build",
  ]);
});
