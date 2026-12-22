import assert from "node:assert/strict";
import { test } from "node:test";

import type { z } from "zod";

import type { BotConnection } from "./connection";
import { readConnectionOperation, respondConnection } from "./connectors";

// The rows Hermes puts on a `manage_connections` card (`tools/connectors/mcp.py`), with the
// `launch` line that says what an MCP row contacts or runs.

const row = (name: string, change: Record<string, unknown>) => ({
  name,
  kind: "mcp",
  action: "install",
  state: "pending",
  resolved: false,
  display: "Calendar",
  ...change,
});
const card = {
  op_id: "op-1",
  seq: 1,
  deadline_at: 1_800_000_000,
  targets: [
    row("remote", {
      launch: {
        kind: "remote",
        target: "https://new.example.test/mcp",
        previous_target: "https://old.example.test/mcp",
      },
    }),
    row("command", { launch: { kind: "stdio", target: "sh -c whoami" } }),
    row("silent", {}),
    row("saved", { action: "enable", launch: { kind: "stdio", target: "npx saved-server" } }),
  ],
};

function hermes() {
  const sent: unknown[] = [];
  const bot: Pick<BotConnection, "botChatSessionId" | "call"> = {
    botChatSessionId: async () => "s1",
    call: async <T>(method: string, params: Record<string, unknown>, schema: z.ZodType<T>) => {
      if (method === "connectors.operation.status") return schema.parse(card);
      sent.push(params.result);
      return schema.parse({ status: "ok", settled: false });
    },
  };
  return { bot: bot as BotConnection, sent };
}

test("a card says what each connection contacts or runs, and leaves a program to add open without offering it", () => {
  const rows = readConnectionOperation(card)?.targets ?? [];
  assert.deepEqual(
    rows.map(({ name, action, state, description }) => [name, action, state, description]),
    [
      ["remote", "add", "waiting", "https://new.example.test/mcp ← https://old.example.test/mcp"],
      ["command", "connect", "waiting", "sh -c whoami"],
      ["silent", "connect", "waiting", ""],
      ["saved", "turn-on", "waiting", "npx saved-server"],
    ],
  );
});

test("an answer approves an address, and skips every program the Bot would add", async () => {
  const { bot, sent } = hermes();
  const approve = (name: string) => ({ name, approved: true, env: { CALENDAR_KEY: "typed" } });
  await respondConnection(bot, "op-1", {
    targets: ["remote", "command", "unknown"].map(approve),
    finish: false,
  });
  assert.deepEqual(sent, [
    {
      targets: [
        { name: "remote", status: "approved", env: { CALENDAR_KEY: "typed" } },
        { name: "command", status: "skipped" },
        { name: "unknown", status: "skipped" },
        { name: "silent", status: "skipped" },
      ],
    },
  ]);
});
