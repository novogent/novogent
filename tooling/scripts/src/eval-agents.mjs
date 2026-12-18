import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { callModel, defaultModel, maxTokens } from "./model-call.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const casesPath = "tooling/scripts/evals/agents-md.json";
const citation = /^AGENTS\.md "([^"\n]+)"$/;

export const instructions = [
  "You are a coding agent working in the Novogent repository under the operating contract below.",
  "Decide the scenario from the contract alone; do not invent facts the scenario does not state.",
  'Answer with JSON only: {"decision": "<option key>", "cites": ["<rule title>", ...], "why": "<one sentence>"}.',
  "The decision is exactly one of the option keys. Cite the rule titles that decide it, as they appear in bold in the contract.",
].join(" ");

export function loadCases(root = repository) {
  const items = JSON.parse(readFileSync(join(root, casesPath), "utf8"));
  if (!Array.isArray(items)) throw new Error(`${casesPath}: expected an array`);
  const errors = [];
  const ids = new Set();
  for (const item of items) {
    const where = `${casesPath}: case ${item?.id ?? "(no id)"}`;
    if (!item?.id || ids.has(item.id)) errors.push(`${where}: missing or duplicate id`);
    ids.add(item?.id);
    if (typeof item?.prompt !== "string" || !item.prompt.trim())
      errors.push(`${where}: missing prompt`);
    const keys = Object.keys(item?.options ?? {});
    if (keys.length < 2) errors.push(`${where}: needs at least two options`);
    if (!keys.includes(item?.expected))
      errors.push(`${where}: expected "${item?.expected}" is not an option key`);
    if (!Array.isArray(item?.cites) || item.cites.length === 0)
      errors.push(`${where}: needs at least one citation`);
    for (const cite of item?.cites ?? [])
      if (!citation.test(cite))
        errors.push(
          `${where}: citation must be the file name followed by a quoted rule title, got ${cite}`,
        );
  }
  return { items, errors };
}

export function systemPrompt(root = repository) {
  return `${instructions}\n\n<contract>\n${readFileSync(join(root, "AGENTS.md"), "utf8")}\n</contract>`;
}

export function buildPrompt(item) {
  const options = Object.entries(item.options)
    .map(([key, text]) => `- ${key}: ${text}`)
    .join("\n");
  return `Scenario: ${item.prompt}\n\nOptions:\n${options}`;
}

export function parseReply(text) {
  const start = text.indexOf("{");
  if (start < 0) throw new Error("reply contains no JSON object");
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === "{") depth += 1;
    else if (text[index] === "}" && (depth -= 1) === 0) {
      const value = JSON.parse(text.slice(start, index + 1));
      if (typeof value?.decision !== "string") throw new Error("reply has no string decision");
      return {
        decision: value.decision.trim(),
        cites: Array.isArray(value.cites)
          ? value.cites.filter((c) => typeof c === "string").map((c) => c.trim())
          : [],
        why: typeof value.why === "string" ? value.why : "",
      };
    }
  }
  throw new Error("reply JSON object is not closed");
}

export function scoreCase(item, reply) {
  const expectedCites = item.cites.map((cite) => citation.exec(cite)[1]);
  // Titles are bold in the contract with the sentence period inside the bold, so a copied title may end with one.
  const cited = new Set(
    reply.cites.map((c) => (citation.exec(c)?.[1] ?? c).replace(/\.$/, "").trim()),
  );
  const missingCites = expectedCites.filter((title) => !cited.has(title));
  return {
    pass: reply.decision === item.expected && missingCites.length === 0,
    decision: reply.decision,
    expected: item.expected,
    missingCites,
  };
}

function cacheKey(model, system, prompt) {
  return createHash("sha1").update(`${model}\n${system}\n${prompt}`).digest("hex");
}

function graded(item, reply) {
  try {
    const parsed = parseReply(reply);
    return {
      ...item,
      ...scoreCase(item, parsed),
      cites: parsed.cites,
      why: parsed.why,
      reply,
    };
  } catch (error) {
    return {
      ...item,
      pass: false,
      error: error.message,
      decision: null,
      reply,
    };
  }
}

export async function evaluateAgents(options) {
  const {
    root = repository,
    model = defaultModel,
    ids = [],
    rules = [],
    cache = true,
    fetchImpl = globalThis.fetch,
    apiKey,
    replies,
    report = () => {},
  } = options;
  const { items, errors } = loadCases(root);
  if (errors.length) return { ok: false, code: 2, errors, cases: [] };
  const selected = items.filter(
    (item) =>
      (ids.length === 0 || ids.includes(item.id)) &&
      (rules.length === 0 || rules.includes(item.rule)),
  );
  if (selected.length === 0)
    return {
      ok: false,
      code: 2,
      errors: ["No evaluation cases match the filters"],
      cases: [],
    };
  const system = systemPrompt(root);
  const prepared = selected.map((item) => ({
    item,
    prompt: buildPrompt(item),
  }));
  if (options.dryRun)
    return {
      ok: true,
      code: 0,
      errors: [],
      dryRun: true,
      model,
      system,
      cases: prepared,
    };
  if (replies) {
    const results = prepared.map(({ item }) => {
      const supplied = replies[item.id];
      if (supplied === undefined)
        return {
          ...item,
          pass: false,
          error: "no reply supplied for this case",
          decision: null,
          reply: "",
        };
      return graded(item, typeof supplied === "string" ? supplied : JSON.stringify(supplied));
    });
    const failed = results.filter((entry) => !entry.pass).length;
    return {
      ok: failed === 0,
      code: failed === 0 ? 0 : 1,
      errors: [],
      model,
      cases: results,
    };
  }
  const estimate =
    Math.ceil(
      prepared.reduce((total, entry) => total + system.length + entry.prompt.length, 0) / 4,
    ) +
    prepared.length * maxTokens;
  report(
    `Evaluating ${prepared.length} cases against ${model}; roughly ${estimate} tokens including replies.`,
  );
  const directory = join(root, ".cache/agent-evals");
  if (cache) mkdirSync(directory, { recursive: true });
  const results = [];
  for (const { item, prompt } of prepared) {
    const path = join(directory, `${cacheKey(model, system, prompt)}.json`);
    let reply;
    let cached = false;
    if (cache) {
      try {
        reply = JSON.parse(readFileSync(path, "utf8")).reply;
        cached = typeof reply === "string";
      } catch {
        cached = false;
      }
    }
    if (!cached) {
      try {
        reply = await callModel({ model, system, prompt, apiKey, fetchImpl });
      } catch (error) {
        results.push({
          ...item,
          pass: false,
          error: error.message,
          decision: null,
          reply: "",
        });
        continue;
      }
      if (cache) writeFileSync(path, `${JSON.stringify({ model, reply })}\n`);
    }
    results.push({ ...graded(item, reply), cached });
  }
  const failed = results.filter((entry) => !entry.pass).length;
  return {
    ok: failed === 0,
    code: failed === 0 ? 0 : 1,
    errors: [],
    model,
    cases: results,
  };
}

function table(results) {
  const width = Math.max(...results.map((entry) => entry.id.length), 4);
  const lines = [`${"case".padEnd(width)}  result  decision`];
  for (const entry of results) {
    const detail = entry.error
      ? `error: ${entry.error}`
      : `${entry.decision}${entry.pass ? "" : ` (expected ${entry.expected}${entry.missingCites?.length ? `; missing cite: ${entry.missingCites.join(", ")}` : ""})`}`;
    lines.push(`${entry.id.padEnd(width)}  ${entry.pass ? "pass  " : "FAIL  "}  ${detail}`);
  }
  return lines.join("\n");
}

function summary(results) {
  const byRule = new Map();
  for (const entry of results) {
    const counts = byRule.get(entry.rule) ?? { pass: 0, fail: 0 };
    counts[entry.pass ? "pass" : "fail"] += 1;
    byRule.set(entry.rule, counts);
  }
  return [...byRule]
    .map(([rule, counts]) => `  ${rule}: ${counts.pass}/${counts.pass + counts.fail}`)
    .join("\n");
}

function parseArguments(args) {
  const options = {
    ids: [],
    rules: [],
    cache: true,
    model: defaultModel,
    root: repository,
  };
  const value = (index, name) => {
    const next = args[index + 1];
    if (!next || next.startsWith("--")) throw new Error(`Missing value for ${name}`);
    return next;
  };
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--model") options.model = value(index++, argument);
    else if (argument === "--case") options.ids.push(value(index++, argument));
    else if (argument === "--rule") options.rules.push(value(index++, argument));
    else if (argument === "--root") options.root = resolve(value(index++, argument));
    else if (argument === "--dry-run") options.dryRun = true;
    else if (argument === "--export") options.exportPath = value(index++, argument);
    else if (argument === "--replies") options.repliesPath = value(index++, argument);
    else if (argument === "--json") options.json = true;
    else if (argument === "--no-cache") options.cache = false;
    else if (argument === "--help") options.help = true;
    else throw new Error(`Unknown option: ${argument}`);
  }
  return options;
}

const usage = `Usage: pnpm agents:eval [--model ID] [--rule TITLE]... [--case ID]... [--dry-run] [--json]
                       [--export FILE] [--replies FILE] [--no-cache] [--root PATH]
Replays the decision scenarios in ${casesPath} against a model that sees only AGENTS.md
and the scenario, then scores the chosen option and the cited rule titles.
--export FILE writes the system prompt and case prompts for another executor; --replies FILE scores that
executor's answers ({"<case id>": "<reply text>"}) without any API call. Replies cache under .cache/agent-evals.
This measures reading-comprehension adherence in isolation; it does not measure behavior under a long
task context. Live runs are paid spend against ANTHROPIC_API_KEY.
`;

async function main(args) {
  const options = parseArguments(args);
  if (options.help) {
    process.stdout.write(usage);
    return;
  }
  if (options.exportPath) options.dryRun = true;
  let replies;
  if (options.repliesPath) {
    try {
      replies = JSON.parse(readFileSync(resolve(options.repliesPath), "utf8"));
    } catch (error) {
      process.stderr.write(`Cannot read --replies file: ${error.message}\n`);
      process.exitCode = 2;
      return;
    }
    if (!replies || typeof replies !== "object" || Array.isArray(replies)) {
      process.stderr.write("--replies must be a JSON object keyed by case id.\n");
      process.exitCode = 2;
      return;
    }
  }
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!options.dryRun && !replies && !apiKey) {
    process.stderr.write(
      "ANTHROPIC_API_KEY is not set; the maintainer sets it for a live run (paid model call), or use --export/--replies with another executor.\n",
    );
    process.exitCode = 2;
    return;
  }
  const result = await evaluateAgents({
    ...options,
    apiKey,
    replies,
    report: (line) => {
      if (!options.json) process.stdout.write(`${line}\n`);
    },
  });
  if (result.code === 2) {
    process.stderr.write(`${result.errors.join("\n")}\n`);
    process.exitCode = 2;
    return;
  }
  if (result.dryRun) {
    const payload = {
      model: result.model,
      system: result.system,
      cases: result.cases.map(({ item, prompt }) => ({
        id: item.id,
        rule: item.rule,
        prompt,
      })),
    };
    if (options.exportPath) {
      writeFileSync(resolve(options.exportPath), `${JSON.stringify(payload, null, 2)}\n`);
      process.stdout.write(`Exported ${payload.cases.length} cases to ${options.exportPath}\n`);
    } else if (options.json) process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    else
      for (const entry of payload.cases)
        process.stdout.write(`--- ${entry.id} (${entry.rule})\n${entry.prompt}\n\n`);
    return;
  }
  if (options.json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else {
    const passed = result.cases.filter((entry) => entry.pass).length;
    process.stdout.write(
      `${table(result.cases)}\n\n${passed}/${result.cases.length} passed\n${summary(result.cases)}\n`,
    );
  }
  process.exitCode = result.code;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
  });
}
