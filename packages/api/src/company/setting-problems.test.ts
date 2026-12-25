import assert from "node:assert/strict";
import { test } from "node:test";

import type { HermesHub } from "@novogent/hermes";

import { applySetting } from "./setting-actions";
import { repairProblem, settingProblems } from "./setting-problems";

type Issue = { severity: string; message: string; hint: string };

/** A Hermes that answers for one Bot whose config is `config`, and merges what is written into it. */
function fakeHub(config: Record<string, unknown>, issues: Issue[], yaml = "") {
  const written: unknown[] = [];
  const answers: Record<string, () => unknown> = {
    "/api/config": () => config,
    "/api/config/defaults": () => ({ timezone: "", database: { journal_mode: "wal" } }),
    "/api/config/issues": () => ({ issues }),
    "/api/config/raw": () => ({ yaml }),
  };
  const request = async (
    method: string,
    path: string,
    options: {
      body?: { config: Record<string, unknown> };
      schema: { parse: (v: unknown) => unknown };
    },
  ) => {
    if (method === "PUT") {
      written.push(options.body);
      Object.assign(config, options.body?.config);
      return options.schema.parse({ ok: true });
    }
    const answer = answers[path];
    if (!answer) throw new Error(`no answer for ${path}`);
    return options.schema.parse(answer());
  };
  return { hub: { api: { request } } as unknown as HermesHub, written };
}

const plain = (text: string) => text;
const zone: Issue = {
  severity: "warning",
  message: "timezone 'Europe/Nowhere' is not a valid IANA zone name",
  hint: "Use an IANA zone name",
};

test("a wrong value is named with its setting and has a certain repair", async () => {
  const { hub } = fakeHub({ timezone: "Europe/Nowhere", database: { journal_mode: "fast" } }, [
    zone,
    {
      severity: "warning",
      message:
        "database.journal_mode must be one of (delete, wal), got 'fast'; using default 'wal'",
      hint: "Set database.journal_mode to 'wal' or 'delete'.",
    },
  ]);
  const found = await settingProblems(hub, "ada", plain);
  assert.deepEqual(
    found.map(({ kind, key, now, next, fixable }) => ({ kind, key, now, next, fixable })),
    [
      { kind: "timezone", key: "timezone", now: "Europe/Nowhere", next: "", fixable: true },
      { kind: "value", key: "database.journal_mode", now: "fast", next: "wal", fixable: true },
    ],
  );
});

test("a list kept as text is repaired to the list it holds, but not where a guard decides", async () => {
  const quoted = (key: string): Issue => ({
    severity: "error",
    message: `${key} is the quoted string '["a", "b"]' — Hermes expects a YAML list here and every reader ignores the string`,
    hint: "Write it as a list",
  });
  const open = fakeHub({ toolsets: '["a", "b"]' }, [quoted("toolsets")]);
  const [problem] = await settingProblems(open.hub, "ada", plain);
  assert.ok(problem?.fixable);
  assert.deepEqual(await repairProblem(open.hub, "ada", problem.id, plain), {
    key: "toolsets",
    before: '["a", "b"]',
    after: ["a", "b"],
    changed: true,
  });

  const guarded = fakeHub({ command_allowlist: '["a", "b"]' }, [quoted("command_allowlist")]);
  const [held] = await settingProblems(guarded.hub, "ada", plain);
  assert.equal(held?.fixable, false);
  assert.equal(await repairProblem(guarded.hub, "ada", held?.id ?? "", plain), null);
  assert.deepEqual(guarded.written, []);
});

test("two values that differ are shown and have no repair, and a secret one is not shown", async () => {
  const misplaced = (key: string): Issue => ({
    severity: "warning",
    message: `Root-level key '${key}' looks misplaced — should it be under 'model:' or inside a 'custom_providers' entry?`,
    hint: `Move '${key}' under the appropriate section`,
  });
  const { hub } = fakeHub(
    { api_mode: "chat", api_key: "not-a-real-key" },
    [misplaced("api_mode"), misplaced("api_key")],
    "model:\n  api_mode: responses\n",
  );
  const [differs, secret] = await settingProblems(hub, "ada", plain);
  assert.deepEqual([differs?.now, differs?.next, differs?.fixable], ["chat", "responses", false]);
  assert.deepEqual([secret?.now, secret?.next, secret?.fixable], [null, null, false]);
});

test("words Hermes has not used before stay a problem without a repair here", async () => {
  const { hub } = fakeHub({}, [{ severity: "error", message: "Something new", hint: "" }]);
  const [problem] = await settingProblems(hub, "ada", plain);
  assert.deepEqual([problem?.kind, problem?.key, problem?.fixable], ["other", null, false]);
});

test("a person's undo puts the faulty value back unchecked, and a Bot's does not", async () => {
  const config = { timezone: "" };
  const { hub, written } = fakeHub(config, []);
  const back = { op: "set", key: "timezone", value: "Europe/Nowhere", restores: true } as const;
  assert.equal((await applySetting(hub, "ada", { ...back, actor: "bot" })).op, "refused");
  assert.deepEqual(written, []);
  assert.equal((await applySetting(hub, "ada", { ...back, actor: "person" })).op, "set");
  assert.equal(config.timezone, "Europe/Nowhere");
});
