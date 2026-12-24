import assert from "node:assert/strict";
import { test } from "node:test";

import { askFromPrompt, askFromRequest } from "./asks";
import { normalizeEvent } from "./events";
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

test("two gateways reusing local IDs never offer the same answer handle", () => {
  const request = approval("example");
  const first = askFromRequest(request);
  const second = askFromRequest(request);
  assert.ok(first && second);
  assert.notEqual(first.id, second.id);
  const prompt = {
    kind: "approval" as const,
    promptId: "p1",
    generation: 1,
    choices: ["once", "deny"],
  };
  assert.notEqual(askFromPrompt("s1", prompt).id, askFromPrompt("s1", prompt).id);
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

test("a routine Hermes asks about is one, whichever way it comes, and shows no line of its tool", () => {
  const line = '<cronjob_manage> (schedule "Digest")';
  const request = approval(line);
  for (const kind of ["schedule", "schedule_edit"] as const) {
    const asked = askFromRequest({ ...request, params: { ...request.params, kind } });
    assert.ok(asked?.kind === "approval");
    assert.deepEqual(
      [asked.target, asked.command, asked.description],
      [kind, undefined, "Allow it?"],
    );
  }
  const event = normalizeEvent({
    type: "approval.request",
    session_id: "s1",
    payload: {
      prompt_id: "p1",
      execution_generation: 1,
      command: line,
      approval_kind: "schedule",
      choices: ["once", "deny"],
    },
  });
  assert.ok(event?.type === "prompt.open");
  const pending = askFromPrompt("s1", event);
  assert.deepEqual(pending.kind === "approval" && [pending.target, pending.command], [
    "schedule",
    undefined,
  ]);
});

test("a kind of approval Novogent does not know still reaches the person", () => {
  const request = approval("something new");
  const ask = askFromRequest({ ...request, params: { ...request.params, kind: "later" } });
  assert.deepEqual(ask?.kind === "approval" && [ask.target, ask.command], [
    "command",
    "something new",
  ]);
});
