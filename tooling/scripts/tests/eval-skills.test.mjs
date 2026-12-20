import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  buildPrompt,
  buildSystem,
  evaluateSkills,
  parseSelection,
  scoreCase,
} from "../src/eval-skills.mjs";
import { checkSkills } from "../src/check-skills.mjs";
import { maxTokens } from "../src/model-call.mjs";

import { SKILL, skillFixture } from "./helpers/skill-fixture.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const script = join(repository, "tooling/scripts/src/eval-skills.mjs");

function fixture(t) {
  const { root, change } = skillFixture(t);
  const run = (args, env = {}) =>
    spawnSync(process.execPath, [script, "--root", root, ...args], {
      encoding: "utf8",
      timeout: 20000,
      env: { ...process.env, ANTHROPIC_API_KEY: "", ...env },
    });
  return { root, change, run };
}

const positive = {
  reference: "values",
  id: "values-positive",
  prompt: "Investigate the real scoped caller.",
  select: ["values"],
  reject: ["delivery"],
};

test("parses a well-formed JSON reply", () => {
  const selection = parseSelection('{"select": ["values"], "why": "Owner."}');
  assert.deepEqual(selection.select, ["values"]);
  assert.equal(selection.why, "Owner.");
});

test("parses the first JSON object out of surrounding prose and nested braces", () => {
  const selection = parseSelection(
    'Here is my answer:\n```json\n{"select": ["values"], "why": "A brace { inside a string", "meta": {"n": 1}}\n```\nDone.',
  );
  assert.deepEqual(selection.select, ["values"]);
  assert.match(selection.why, /brace \{ inside/);
});

test("treats a malformed reply as an error rather than an empty selection", () => {
  assert.throws(() => parseSelection("I would load values."), /No JSON object/);
  assert.throws(() => parseSelection('{"why": "no list"}'), /select array/);
  assert.throws(() => parseSelection('{"select": ["values"'), /Unterminated/);
});

test("scores selection compliance, missing picks, rejected picks and extras", () => {
  assert.deepEqual(scoreCase(positive, { select: ["values"] }), {
    pass: true,
    missing: [],
    rejected: [],
    extra: [],
  });
  assert.deepEqual(scoreCase(positive, { select: [] }).missing, ["values"]);
  assert.equal(scoreCase(positive, { select: [] }).pass, false);
  const hit = scoreCase(positive, { select: ["values", "delivery"] });
  assert.deepEqual(hit.rejected, ["delivery"]);
  assert.equal(hit.pass, false);
  const extra = scoreCase(positive, { select: ["values", "review"] });
  assert.equal(extra.pass, true);
  assert.deepEqual(extra.extra, ["review"]);
});

test("builds the system prompt from the router alone and the prompt from the task alone", (t) => {
  const { root } = fixture(t);
  const structure = checkSkills(root);
  assert.equal(structure.ok, true, structure.errors.join("\n"));
  const system = buildSystem(structure.body);
  assert.match(system, /\| Reviewing delivery \| \[delivery\]\(references\/delivery\.md\) \|/);
  assert.equal(system.includes("Fixture procedures."), false);
  assert.equal(system.includes("## Procedure"), false);
  const prompt = buildPrompt(structure.cases[0]);
  assert.match(prompt, /Investigate the real scoped caller\./);
  assert.match(prompt, /Reply with JSON only/);
  assert.equal(prompt.includes("Identify the caller"), false);
});

test("dry run prints prompts for the filtered cases without calling the API", (t) => {
  const { run } = fixture(t);
  const result = run(["--dry-run", "--reference", "values", "--json"]);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout);
  assert.equal(data.cases.length, 3);
  assert.ok(data.cases.every((item) => item.reference === "values"));
  assert.match(data.system, /minimum set the first phase/);
  const single = run(["--dry-run", "--case", "delivery-negative"]);
  assert.equal(single.status, 0, single.stderr);
  assert.match(single.stdout, /delivery-negative \(delivery\)/);
  assert.match(single.stdout, /1 cases prepared against 2 references\. No request was sent\./);
});

test("exits 2 with an instruction when no API key is configured", (t) => {
  const { run } = fixture(t);
  const result = run(["--reference", "values"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /ANTHROPIC_API_KEY is not set/);
  assert.match(result.stderr, /paid model call/);
  assert.equal(result.stdout, "");
});

test("blocks a structurally invalid skill unless --allow-unchecked is given", (t) => {
  const { change, run } = fixture(t);
  change(`${SKILL}/references/values.md`, (text) =>
    text.replace("values/example.md", "values/missing.md"),
  );
  const strict = run(["--dry-run", "--reference", "delivery"]);
  assert.equal(strict.status, 2);
  assert.match(strict.stderr, /values\/missing\.md/);
  assert.match(strict.stderr, /pnpm skills:check/);
  const relaxed = run(["--dry-run", "--reference", "delivery", "--allow-unchecked"]);
  assert.equal(relaxed.status, 0, relaxed.stderr);
  assert.match(relaxed.stdout, /structural errors from pnpm skills:check are ignored/);
});

test("exits 2 on an unknown option and on a filter that matches no case", (t) => {
  const { run } = fixture(t);
  assert.equal(run(["--write"]).status, 2);
  const empty = run(["--dry-run", "--case", "missing-case"]);
  assert.equal(empty.status, 2);
  assert.match(empty.stderr, /No evaluation cases match/);
});

test("scores stubbed model replies and caches them without a second request", async (t) => {
  const { root } = fixture(t);
  let requests = 0;
  const fetchImpl = async (url, init) => {
    requests++;
    assert.equal(url, "https://api.anthropic.com/v1/messages");
    assert.equal(init.headers["x-api-key"], "test-key");
    assert.equal(init.headers["anthropic-version"], "2023-06-01");
    const body = JSON.parse(init.body);
    // Current models reject non-default sampling values, so none is sent.
    assert.equal("temperature" in body, false);
    assert.equal(body.model, "claude-sonnet-5-5");
    assert.equal(body.max_tokens, maxTokens);
    assert.match(body.system, /<skill name="novogent">/);
    const select = body.messages[0].content.includes("README typo") ? [] : ["values"];
    return {
      ok: true,
      json: async () => ({
        content: [{ type: "text", text: JSON.stringify({ select, why: "stub" }) }],
      }),
    };
  };
  const options = {
    root,
    references: ["values"],
    apiKey: "test-key",
    fetchImpl,
  };
  const first = await evaluateSkills(options);
  assert.equal(first.ok, true, JSON.stringify(first.cases, null, 2));
  assert.equal(first.cases.length, 3);
  assert.equal(requests, 3);
  const second = await evaluateSkills(options);
  assert.equal(second.ok, true);
  assert.equal(requests, 3);
  assert.ok(second.cases.every((entry) => entry.cached));
  const uncached = await evaluateSkills({ ...options, cache: false });
  assert.equal(requests, 6);
  assert.equal(uncached.ok, true);
});

test("reports a failing selection and a transport error as case failures", async (t) => {
  const { root } = fixture(t);
  const wrong = await evaluateSkills({
    root,
    references: ["values"],
    ids: ["values-negative"],
    cache: false,
    apiKey: "test-key",
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        content: [{ type: "text", text: '{"select": ["values"], "why": "wrong"}' }],
      }),
    }),
  });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 1);
  assert.deepEqual(wrong.cases[0].rejected, ["values"]);
  const broken = await evaluateSkills({
    root,
    references: ["values"],
    ids: ["values-positive"],
    cache: false,
    apiKey: "test-key",
    fetchImpl: async () => ({
      ok: false,
      status: 429,
      text: async () => "rate limited",
    }),
  });
  assert.equal(broken.code, 1);
  assert.match(broken.cases[0].error, /Messages API 429/);
});

test("refuses an oversized run without --yes and keeps the cost estimate visible", async (t) => {
  const { root, change } = fixture(t);
  const many = Array.from({ length: 201 }, (unused, index) => ({
    id: `bulk-${index}`,
    prompt: "Investigate the real scoped caller.",
    select: ["values"],
    reject: [],
    expected: ["Identify the caller and the failed state."],
  }));
  change(`${SKILL}/evals/values.json`, (text) => JSON.stringify([...many, ...JSON.parse(text)]));
  const lines = [];
  const result = await evaluateSkills({
    root,
    references: ["values"],
    apiKey: "test-key",
    fetchImpl: async () => assert.fail("must not call the API over the case limit"),
    report: (line) => lines.push(line),
  });
  assert.equal(result.code, 2);
  assert.match(result.errors.join("\n"), /Refusing 204 cases \(> 200\) without --yes/);
  assert.match(lines.join("\n"), /roughly \d+ tokens including replies/);
});

test("exports prompts without expected answers and scores supplied replies", (t) => {
  const { root, run } = fixture(t);
  const exported = join(root, "prompts.json");
  const result = run(["--export", exported, "--reference", "values"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Exported 3 prompts without expected answers/);
  const data = JSON.parse(readFileSync(exported, "utf8"));
  assert.deepEqual(Object.keys(data.cases[0]).sort(), ["id", "prompt", "reference"]);
  assert.match(data.system, /minimum set the first phase/);

  const replies = join(root, "replies.json");
  writeFileSync(
    replies,
    JSON.stringify({
      "values-positive": '{"select":["values"],"why":"scoped caller"}',
      "values-negative": { select: ["values"], why: "typo" },
    }),
  );
  const scored = run([
    "--replies",
    replies,
    "--reference",
    "values",
    "--json",
    "--model",
    "sonnet-subagent",
  ]);
  assert.equal(scored.status, 1, scored.stderr);
  const report = JSON.parse(scored.stdout);
  assert.equal(report.model, "sonnet-subagent");
  assert.equal(report.passed, 1);
  assert.equal(report.total, 3);
  const byId = Object.fromEntries(report.cases.map((entry) => [entry.id, entry]));
  assert.equal(byId["values-positive"].pass, true);
  assert.equal(byId["values-negative"].pass, false);
  assert.match(byId["values-failure"].error, /no reply supplied/);

  const missing = run(["--replies", join(root, "nope.json")]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /Cannot read --replies file/);
});
