import assert from "node:assert/strict";
import { test } from "node:test";

import type { z } from "zod";

import type { BotConnection } from "./connection";
import {
  connectHosted,
  hostedAccounts,
  hostedApps,
  hostedSignIn,
  hostedTools,
} from "./hosted-apps";

const refusal = (code: number, reason?: string) =>
  Object.assign(new Error("refused"), { code, ...(reason ? { data: { reason } } : {}) });

const account = (id: string, change: Record<string, unknown> = {}) => ({
  connection_id: id,
  connector: "gmail",
  status: "active",
  label: "team@example.test",
  alias: null,
  active: true,
  disabled: false,
  created_at: "2026-10-01T09:00:00Z",
  updated_at: "2026-10-01T09:00:00Z",
  ...change,
});

/** A Bot whose Hermes answers each method with a value, or refuses with an error. */
function hermes(answers: Record<string, unknown>) {
  const sent: { method: string; params: Record<string, unknown> }[] = [];
  const bot: Pick<BotConnection, "profile" | "call"> = {
    profile: "ada",
    call: async <T>(method: string, params: Record<string, unknown>, schema: z.ZodType<T>) => {
      sent.push({ method, params });
      const answer = answers[method];
      if (answer instanceof Error) throw answer;
      return schema.parse(answer);
    },
  };
  return { bot: bot as BotConnection, sent };
}

const operation = (state: string, url: string | null) => ({
  op_id: "op-1",
  targets: [{ name: "gmail", state, connect_url: url, connection_id: "c1" }],
});

test("the apps come from Hermes, without an account a newer sign-in replaced", async () => {
  const gmail = {
    slug: "gmail",
    name: "Gmail",
    description: "Read and send email",
    category: "Mail",
  };
  const { bot } = hermes({
    "connectors.catalog": { connectors: [gmail] },
    "connectors.accounts": {
      accounts: [
        account("c1", { alias: "work" }),
        account("c2", { status: "expired" }),
        account("old", { disabled: true }),
      ],
    },
  });
  const read = await hostedApps(bot);
  assert.deepEqual(read?.apps, [gmail]);
  assert.deepEqual(
    read?.accounts.map(({ id, state, name }) => [id, state, name]),
    [
      ["c1", "active", "work"],
      ["c2", "ended", null],
    ],
  );
  const off = hermes({
    "connectors.catalog": refusal(4031, "CONNECTORS_UNAVAILABLE"),
    "connectors.accounts": { accounts: [] },
  });
  assert.equal(await hostedApps(off.bot), null);
});

test("the state of the accounts is read without their addresses, and apart from no answer", async () => {
  const { bot, sent } = hermes({
    "connectors.accounts": { accounts: [account("c1"), account("c2", { status: "expired" })] },
  });
  assert.deepEqual(await hostedAccounts(bot), [
    { id: "c1", app: "gmail", state: "active" },
    { id: "c2", app: "gmail", state: "ended" },
  ]);
  assert.deepEqual(
    sent.map(({ method }) => method),
    ["connectors.accounts"],
  );
  const none = hermes({ "connectors.accounts": refusal(-32601) });
  assert.equal(await hostedAccounts(none.bot), null);
  const down = hermes({ "connectors.accounts": refusal(5034, "ACCOUNTS_UNAVAILABLE") });
  await assert.rejects(hostedAccounts(down.bot));
});

test("a sign-in opens only an https address, and signing in again names the account", async () => {
  const { bot, sent } = hermes({
    "connectors.connect": operation("initiated", "https://connect.example.test/x"),
  });
  assert.deepEqual(await connectHosted(bot, { app: "gmail", accountId: "c1" }), {
    state: "waiting",
    operationId: "op-1",
    accountId: "c1",
    url: "https://connect.example.test/x",
  });
  assert.deepEqual(sent[0]?.params, {
    owner: { type: "account" },
    connectors: ["gmail"],
    reconnect: true,
    connection_id: "c1",
    profile: "ada",
  });
  const plain = hermes({
    "connectors.connect": operation("initiated", "http://connect.example.test/x"),
  });
  const answer = await connectHosted(plain.bot, { app: "gmail" });
  assert.equal(answer.state === "waiting" && answer.url, null);
});

test("a sign-in Hermes let go is judged by its account, and is unknown while that still waits", async () => {
  const ended = async (accounts: unknown[]) =>
    (
      await hostedSignIn(
        hermes({
          "connectors.operation.status": refusal(4004, "UNKNOWN_OPERATION"),
          "connectors.accounts": { accounts },
        }).bot,
        { app: "gmail", operationId: "op-1", accountId: "c1" },
      )
    ).state;
  assert.equal(await ended([account("c1")]), "connected");
  assert.equal(await ended([account("c1", { status: "failed" })]), "failed");
  assert.equal(await ended([account("c1", { status: "pending" })]), "unknown");
  assert.equal(await ended([account("other")]), "unknown");
});

test("a tool Hermes could not classify is kept apart from the ones that only read", async () => {
  const tool = (name: string, facet: string, deprecated = false) => ({
    name,
    description: "",
    facet,
    deprecated,
  });
  const { bot } = hermes({
    "connectors.tools": {
      tools: [
        tool("Find mail", "read"),
        tool("Send mail", "write"),
        tool("Delete mail", "destructive"),
        tool("Run", "unclassified"),
        tool("Old", "read", true),
      ],
    },
  });
  assert.deepEqual(
    (await hostedTools(bot, "gmail")).map(({ does }) => does),
    ["read", "change", "delete", "unclassified"],
  );
});
