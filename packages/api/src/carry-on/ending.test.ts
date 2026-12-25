import assert from "node:assert/strict";
import { test } from "node:test";

import { toHistoryItem } from "../live/mapping";
import type { HistoryItem } from "../schemas/chat";
import { endingOf } from "./ending";
import { mayReachOutside } from "./reach";

const at = 1_000;
const step = (tool: string): HistoryItem => ({ kind: "step", id: "s1", tool, at, ok: true });
const closed = (content: string, display_metadata?: unknown) => {
  const row = { role: "assistant", row_id: 9, content, timestamp: at };
  const item = toHistoryItem({ ...row, display_kind: "failed_turn", display_metadata }, 0);
  assert.ok(item);
  return item;
};

test("a turn a restart cut off is told from one that failed or finished", () => {
  const restart = closed(
    "Gateway restarting: this turn was interrupted and will not be run again.",
  );
  const cut = endingOf([step("send_message"), restart]);
  assert.ok(cut.kind === "cut");
  assert.equal(cut.restarted, true);
  assert.equal(cut.step?.tool, "send_message");
  const lost = endingOf([step("read_file"), closed("This turn did not complete.")]);
  assert.ok(lost.kind === "cut");
  assert.deepEqual([lost.restarted, lost.step], [false, null]);
  assert.equal(endingOf([closed("It failed.", { error: "No credit" })]).kind, "ended");
  assert.equal(endingOf([step("read_file")]).kind, "open");
});

test("a step that sends, or that nobody can read, may have reached somebody; one that looks has not", () => {
  const outside = (tool: string, args?: Record<string, string>) => mayReachOutside({ tool, args });
  assert.ok(outside("gmail_send_email"));
  assert.ok(outside("createIssue"));
  assert.ok(outside("terminal", { command: "curl -X POST https://example.test" }));
  assert.ok(outside("terminal", { command: "echo long…" }));
  assert.ok(outside("frobnicate"));
  assert.ok(!outside("terminal", { command: "ls -la" }));
  assert.ok(!outside("read_file"));
  assert.ok(!outside("memory_share"));
  assert.ok(!outside("gmail_search_messages"));
});
