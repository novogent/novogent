import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import {
  buildPrompt,
  casesPath,
  evaluateAgents,
  loadCases,
  parseReply,
  scoreCase,
} from "../src/eval-agents.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const script = join(repository, "tooling/scripts/src/eval-agents.mjs");

const contract = `# Fixture contract

## Critical platform constraints

- **Hermes first, for capabilities.** Use what Hermes offers before building it.
- **No literal UI text.** Every string lives in the catalog.
`;

const cases = [
  {
    id: "schedule-one",
    rule: "Hermes first, for capabilities",
    prompt: "Where does a weekly Bot report get scheduled?",
    options: { hermes: "Hermes cron.", server: "A Novogent timer." },
    expected: "hermes",
    cites: ['AGENTS.md "Hermes first, for capabilities"'],
  },
  {
    id: "text-one",
    rule: "No literal UI text",
    prompt: "Where does an empty-state message live?",
    options: { catalog: "The translation catalog.", jsx: "Inline JSX." },
    expected: "catalog",
    cites: ['AGENTS.md "No literal UI text"'],
  },
];

function fixture(t, items = cases) {
  const root = mkdtempSync(join(tmpdir(), "novogent-agent-evals-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, "AGENTS.md"), contract);
  mkdirSync(join(root, dirname(casesPath)), { recursive: true });
  writeFileSync(join(root, casesPath), `${JSON.stringify(items, null, 2)}\n`);
  return root;
}

test("parses a JSON reply out of surrounding prose and normalizes citations", () => {
  const reply = parseReply(
    'Sure. {"decision": " hermes ", "cites": ["AGENTS.md \\"Hermes first, for capabilities\\"", "No literal UI text"], "why": "cron"} done',
  );
  assert.equal(reply.decision, "hermes");
  assert.deepEqual(reply.cites, [
    'AGENTS.md "Hermes first, for capabilities"',
    "No literal UI text",
  ]);
  assert.throws(() => parseReply("no json here"), /no JSON object/);
  assert.throws(() => parseReply('{"cites": []}'), /no string decision/);
});

test("scores the decision and every expected citation", () => {
  const item = cases[0];
  assert.equal(
    scoreCase(item, {
      decision: "hermes",
      cites: ["Hermes first, for capabilities"],
    }).pass,
    true,
  );
  assert.equal(
    scoreCase(item, {
      decision: "hermes",
      cites: ['AGENTS.md "Hermes first, for capabilities"'],
    }).pass,
    true,
  );
  assert.equal(
    scoreCase(item, {
      decision: "hermes",
      cites: ["Hermes first, for capabilities."],
    }).pass,
    true,
  );
  const wrong = scoreCase(item, {
    decision: "server",
    cites: ["Hermes first, for capabilities"],
  });
  assert.equal(wrong.pass, false);
  const uncited = scoreCase(item, { decision: "hermes", cites: ["No literal UI text"] });
  assert.equal(uncited.pass, false);
  assert.deepEqual(uncited.missingCites, ["Hermes first, for capabilities"]);
});

test("rejects a case whose expected key or citation is malformed", (t) => {
  const root = fixture(t, [
    { ...cases[0], expected: "nowhere" },
    { ...cases[1], cites: ["No literal UI text"] },
  ]);
  const { errors } = loadCases(root);
  assert.equal(errors.length, 2);
  assert.match(errors[0], /expected "nowhere" is not an option key/);
  assert.match(errors[1], /citation must be the file name followed by a quoted rule title/);
});

test("builds the prompt from the scenario and option keys", () => {
  const prompt = buildPrompt(cases[0]);
  assert.match(prompt, /^Scenario: Where does a weekly Bot report get scheduled\?/);
  assert.match(prompt, /- hermes: Hermes cron\.\n- server: A Novogent timer\./);
});

test("export writes the contract-bearing system prompt and scores supplied replies", (t) => {
  const root = fixture(t);
  const exported = join(root, "prompts.json");
  const run = spawnSync(process.execPath, [script, "--root", root, "--export", exported], {
    encoding: "utf8",
  });
  assert.equal(run.status, 0, run.stderr);
  const payload = JSON.parse(readFileSync(exported, "utf8"));
  assert.equal(payload.cases.length, 2);
  assert.match(payload.system, /<contract>\n# Fixture contract/);
  assert.equal("expected" in payload.cases[0], false);

  const replies = join(root, "replies.json");
  writeFileSync(
    replies,
    JSON.stringify({
      "schedule-one":
        '{"decision":"hermes","cites":["Hermes first, for capabilities"],"why":"cron"}',
      "text-one": '{"decision":"jsx","cites":["No literal UI text"],"why":"quick"}',
    }),
  );
  const scored = spawnSync(process.execPath, [script, "--root", root, "--replies", replies], {
    encoding: "utf8",
  });
  assert.equal(scored.status, 1);
  assert.match(scored.stdout, /schedule-one\s+pass/);
  assert.match(scored.stdout, /text-one\s+FAIL\s+jsx \(expected catalog\)/);
  assert.match(scored.stdout, /1\/2 passed/);
});

test("scores stubbed model replies and caches them without a second request", async (t) => {
  const root = fixture(t);
  let calls = 0;
  const fetchImpl = async () => {
    calls += 1;
    return {
      ok: true,
      json: async () => ({
        content: [
          {
            type: "text",
            text: '{"decision":"hermes","cites":["Hermes first, for capabilities"]}',
          },
        ],
      }),
    };
  };
  const first = await evaluateAgents({
    root,
    apiKey: "test",
    fetchImpl,
    ids: ["schedule-one"],
  });
  assert.equal(first.ok, true);
  assert.equal(first.cases[0].cached, false);
  const second = await evaluateAgents({
    root,
    apiKey: "test",
    fetchImpl,
    ids: ["schedule-one"],
  });
  assert.equal(second.cases[0].cached, true);
  assert.equal(calls, 1);
});

test("exits 2 without an API key, on an unknown option and on an empty filter", (t) => {
  const root = fixture(t);
  const env = { ...process.env, ANTHROPIC_API_KEY: "" };
  const noKey = spawnSync(process.execPath, [script, "--root", root], {
    encoding: "utf8",
    env,
  });
  assert.equal(noKey.status, 2);
  assert.match(noKey.stderr, /ANTHROPIC_API_KEY is not set/);
  const unknown = spawnSync(process.execPath, [script, "--bogus"], {
    encoding: "utf8",
    env,
  });
  assert.equal(unknown.status, 2);
  const empty = spawnSync(
    process.execPath,
    [script, "--root", root, "--dry-run", "--case", "nope"],
    {
      encoding: "utf8",
      env,
    },
  );
  assert.equal(empty.status, 2);
  assert.match(empty.stderr, /No evaluation cases match/);
});

test("the repository's case file is well-formed and cites current rule titles", () => {
  const { items, errors } = loadCases(repository);
  assert.deepEqual(errors, []);
  assert.ok(items.length >= 25);
  const text = readFileSync(join(repository, "AGENTS.md"), "utf8");
  for (const item of items)
    for (const cite of item.cites) {
      const title = /"([^"]+)"/.exec(cite)[1];
      assert.ok(
        text.includes(`**${title}.**`) || text.includes(`| **${title}** |`),
        `${item.id} cites unknown rule ${title}`,
      );
    }
});

test("the repository's cases cover Novogent's platform constraints and shared-state rules", () => {
  const { items } = loadCases(repository);
  const cited = new Set(
    items.flatMap((item) => item.cites.map((cite) => /"([^"]+)"/.exec(cite)[1])),
  );
  for (const title of [
    "Hermes first, for capabilities",
    "Only the server talks to Hermes",
    "The interface is Novogent",
    "A Bot is a profile and its chat is Bot Chat",
    "Never develop against a Hermes that runs a real company",
    "The protocol comes from the installed Hermes",
    "No literal UI text",
    "Done means every platform",
    "Minimum verification is the product default",
    "Everything in Novogent's own name",
    "Push a green main only",
    "Never stash",
    "One heavy check at a time",
  ])
    assert.ok(cited.has(title), `no case cites ${title}`);
  const options = items.map((item) => Object.keys(item.options).length);
  assert.ok(options.every((count) => count >= 2));
});
