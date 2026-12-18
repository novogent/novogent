import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  buildCatalog,
  buildPrompt,
  evaluateSkills,
  parseSelection,
  scoreCase,
} from "../src/eval-skills.mjs";
import { checkSkills } from "../src/check-skills.mjs";
import { maxTokens } from "../src/model-call.mjs";

import { putDecisions } from "./helpers/decision-fixture.mjs";
const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const script = join(repository, "tooling/scripts/src/eval-skills.mjs");

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "novogent-skill-evals-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  function put(path, content) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  putDecisions(put);
  for (const name of ["brainstorming", "commit-work"])
    put(
      `.agents/skills/${name}/SKILL.md`,
      `---\nname: ${name}\ndescription: "A bounded companion procedure."\n---\n# Companion\n`,
    );
  function addSkill(name, decision, status) {
    put(
      `.agents/skills/${name}/SKILL.md`,
      `---\nname: ${name}\ndescription: "Use when reviewing ${name} behavior."\n---\n\n# Review behavior\n\n## Scope\n\nRead the current caller.\n\n## Procedure\n\n1. Inspect the owner.\n\n## References\n\nFor a caller example, read [the example](references/example.md).\n\n## Failure handling\n\nKeep failed verification open.\n\n## Completion\n\nObserve the caller result.\n\n## Decisions\n\n- [ADR-${decision.slice(0, 3)}](decisions/${decision}.md). ${status}.\n`,
    );
    put(
      `.agents/skills/${name}/references/example.md`,
      "# Caller example\n\nInspect the source caller and its failed result.\n",
    );
    put(
      `.agents/skills/${name}/evals/cases.json`,
      JSON.stringify([
        {
          id: `${name}-positive`,
          prompt: "Investigate the real scoped caller.",
          select: [name],
          reject: [],
          expected: ["Identify the caller and the failed state."],
        },
        {
          id: `${name}-negative`,
          prompt: "Only fix a README typo.",
          select: [],
          reject: [name],
          expected: ["Keep scope limited to the typo."],
        },
        {
          id: `${name}-failure`,
          prompt: "A retry lost its response. Plan recovery.",
          select: [name],
          reject: [],
          expected: ["Read the outcome before replay."],
        },
      ]),
    );
  }
  addSkill("ng-values", "001-values", "Accepted");
  addSkill("ng-delivery", "002-delivery", "Proposed");
  const run = (args, env = {}) =>
    spawnSync(process.execPath, [script, "--root", root, ...args], {
      encoding: "utf8",
      timeout: 20000,
      env: { ...process.env, ANTHROPIC_API_KEY: "", ...env },
    });
  return { root, run };
}

const positive = {
  skill: "ng-values",
  id: "ng-values-positive",
  prompt: "Investigate the real scoped caller.",
  select: ["ng-values"],
  reject: ["ng-delivery"],
};

test("parses a well-formed JSON reply", () => {
  const selection = parseSelection('{"select": ["ng-values"], "why": "Owner skill."}');
  assert.deepEqual(selection.select, ["ng-values"]);
  assert.equal(selection.why, "Owner skill.");
});

test("parses the first JSON object out of surrounding prose and nested braces", () => {
  const selection = parseSelection(
    'Here is my answer:\n```json\n{"select": ["ng-values"], "why": "A brace { inside a string", "meta": {"n": 1}}\n```\nDone.',
  );
  assert.deepEqual(selection.select, ["ng-values"]);
  assert.match(selection.why, /brace \{ inside/);
});

test("treats a malformed reply as an error rather than an empty selection", () => {
  assert.throws(() => parseSelection("I would load ng-values."), /No JSON object/);
  assert.throws(() => parseSelection('{"why": "no list"}'), /select array/);
  assert.throws(() => parseSelection('{"select": ["ng-values"'), /Unterminated/);
});

test("scores selection compliance, missing picks, rejected picks and extras", () => {
  assert.deepEqual(scoreCase(positive, { select: ["ng-values"] }), {
    pass: true,
    missing: [],
    rejected: [],
    extra: [],
  });
  assert.deepEqual(scoreCase(positive, { select: [] }).missing, ["ng-values"]);
  assert.equal(scoreCase(positive, { select: [] }).pass, false);
  const hit = scoreCase(positive, { select: ["ng-values", "ng-delivery"] });
  assert.deepEqual(hit.rejected, ["ng-delivery"]);
  assert.equal(hit.pass, false);
  const extra = scoreCase(positive, { select: ["ng-values", "commit-work"] });
  assert.equal(extra.pass, true);
  assert.deepEqual(extra.extra, ["commit-work"]);
});

test("builds prompts from descriptions only, including the companion skills", (t) => {
  const { root } = fixture(t);
  const structure = checkSkills(root);
  assert.equal(structure.ok, true, structure.errors.join("\n"));
  const catalog = buildCatalog(root, structure);
  assert.deepEqual(catalog.map((entry) => entry.name).sort(), [
    "brainstorming",
    "commit-work",
    "ng-delivery",
    "ng-values",
  ]);
  const prompt = buildPrompt(catalog, structure.cases[0]);
  assert.match(prompt, /1\. ng-delivery — Use when reviewing ng-delivery behavior\./);
  assert.match(prompt, /Reply with JSON only/);
  assert.equal(prompt.includes("## Procedure"), false);
  assert.equal(prompt.includes("Identify the caller"), false);
});

test("dry run prints prompts for the filtered cases without calling the API", (t) => {
  const { run } = fixture(t);
  const result = run(["--dry-run", "--skill", "ng-values", "--json"]);
  assert.equal(result.status, 0, result.stderr);
  const data = JSON.parse(result.stdout);
  assert.equal(data.cases.length, 3);
  assert.ok(data.cases.every((item) => item.skill === "ng-values"));
  assert.match(data.system, /minimum required set/);
  const single = run(["--dry-run", "--case", "ng-delivery-negative"]);
  assert.equal(single.status, 0, single.stderr);
  assert.match(single.stdout, /ng-delivery-negative \(ng-delivery\)/);
  assert.match(single.stdout, /1 cases prepared from 4 descriptions\. No request was sent\./);
});

test("exits 2 with an instruction when no API key is configured", (t) => {
  const { run } = fixture(t);
  const result = run(["--skill", "ng-values"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /ANTHROPIC_API_KEY is not set/);
  assert.match(result.stderr, /paid model call/);
  assert.equal(result.stdout, "");
});

test("blocks a structurally invalid collection unless --allow-unchecked is given", (t) => {
  const { root, run } = fixture(t);
  writeFileSync(
    join(root, ".agents/skills/ng-values/SKILL.md"),
    readFileSync(join(root, ".agents/skills/ng-values/SKILL.md"), "utf8").replace(
      "references/example.md",
      "references/missing.md",
    ),
  );
  const strict = run(["--dry-run", "--skill", "ng-delivery"]);
  assert.equal(strict.status, 2);
  assert.match(strict.stderr, /references\/missing\.md/);
  assert.match(strict.stderr, /pnpm skills:check/);
  const relaxed = run(["--dry-run", "--skill", "ng-delivery", "--allow-unchecked"]);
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
    assert.match(body.system, /Novogent skills/);
    const select = body.messages[0].content.includes("README typo") ? [] : ["ng-values"];
    return {
      ok: true,
      json: async () => ({
        content: [{ type: "text", text: JSON.stringify({ select, why: "stub" }) }],
      }),
    };
  };
  const options = {
    root,
    skills: ["ng-values"],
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
    skills: ["ng-values"],
    ids: ["ng-values-negative"],
    cache: false,
    apiKey: "test-key",
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        content: [{ type: "text", text: '{"select": ["ng-values"], "why": "wrong"}' }],
      }),
    }),
  });
  assert.equal(wrong.ok, false);
  assert.equal(wrong.code, 1);
  assert.deepEqual(wrong.cases[0].rejected, ["ng-values"]);
  const broken = await evaluateSkills({
    root,
    skills: ["ng-values"],
    ids: ["ng-values-positive"],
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
  const { root } = fixture(t);
  const many = Array.from({ length: 201 }, (unused, index) => ({
    id: `bulk-${index}`,
    prompt: "Investigate the real scoped caller.",
    select: ["ng-values"],
    reject: [],
    expected: ["Identify the caller and the failed state."],
  }));
  writeFileSync(
    join(root, ".agents/skills/ng-values/evals/cases.json"),
    JSON.stringify([
      ...many,
      ...JSON.parse(readFileSync(join(root, ".agents/skills/ng-values/evals/cases.json"), "utf8")),
    ]),
  );
  const lines = [];
  const result = await evaluateSkills({
    root,
    skills: ["ng-values"],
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
  const result = run(["--export", exported, "--skill", "ng-values"]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Exported 3 prompts without expected answers/);
  const data = JSON.parse(readFileSync(exported, "utf8"));
  assert.deepEqual(Object.keys(data.cases[0]).sort(), ["id", "prompt", "skill"]);
  assert.match(data.system, /minimum required set/);

  const replies = join(root, "replies.json");
  writeFileSync(
    replies,
    JSON.stringify({
      "ng-values-positive": '{"select":["ng-values"],"why":"scoped caller"}',
      "ng-values-negative": { select: ["ng-values"], why: "typo" },
    }),
  );
  const scored = run([
    "--replies",
    replies,
    "--skill",
    "ng-values",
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
  assert.equal(byId["ng-values-positive"].pass, true);
  assert.equal(byId["ng-values-negative"].pass, false);
  assert.match(byId["ng-values-failure"].error, /no reply supplied/);

  const missing = run(["--replies", join(root, "nope.json")]);
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /Cannot read --replies file/);
});
