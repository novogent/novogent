import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

import { ANSWERS, heldCalls } from "./routine-trials";
import { TRIAL_MARK } from "./routines";

const SEND = `${ANSWERS.send} The person sees it.`;
const asked = (id: string, name: string, args: unknown) => ({
  role: "assistant",
  content: "",
  tool_calls: [{ id, function: { name, arguments: JSON.stringify(args) } }],
});
const answered = (id: string, content: unknown) => ({
  role: "tool",
  content: JSON.stringify(content),
  tool_call_id: id,
  tool_calls: null,
});

test("a trial's held calls are read with their arguments, each once, also from a batch", () => {
  const mail = { to: "a@b.example", body: "Hello" };
  const held = heldCalls([
    asked("1", "web_search", { query: "x" }),
    answered("1", { results: [] }),
    asked("2", "GMAIL_SEND", mail),
    answered("2", { error: SEND }),
    asked("3", "GMAIL_SEND", mail),
    answered("3", { error: SEND }),
    asked("4", "tool_call", {
      calls: [
        { name: "connectors__crm__get", arguments: { id: 1 } },
        { name: "connectors__crm__update", arguments: { id: 1 } },
      ],
    }),
    answered("4", {
      results: [
        { index: 0, name: "connectors__crm__get", response: {} },
        { index: 1, name: "connectors__crm__update", error: { message: ANSWERS.change } },
      ],
    }),
    asked("5", "terminal", { command: "ls" }),
    answered("5", { error: ANSWERS.untried }),
  ]);
  assert.deepEqual(held, [
    { kind: "send", tool: "GMAIL_SEND", args: mail },
    { kind: "change", tool: "connectors__crm__update", args: { id: 1 } },
    { kind: "untried", tool: "terminal", args: { command: "ls" } },
  ]);
});

test("a call another gate refused, or that failed, is not counted as held", () => {
  assert.deepEqual(
    heldCalls([
      asked("1", "write_file", { path: "a.md" }),
      answered("1", { error: "Another person set this." }),
    ]),
    [],
  );
});

test("the plugin marks a trial and answers its calls with the words read here", async () => {
  const plugin = await readFile(
    new URL("../../../hermes-plugin/trial.py", import.meta.url),
    "utf8",
  );
  for (const words of [TRIAL_MARK, ...Object.values(ANSWERS)]) assert.ok(plugin.includes(words));
});
