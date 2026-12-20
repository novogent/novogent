import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkSkills } from "./check-skills.mjs";
import { callModel, defaultModel, maxTokens } from "./model-call.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const caseLimit = 200;

const instructions = [
  "You have loaded the Novogent skill below and choose which of its references to read before starting a task.",
  "Select the minimum set the first phase of the task needs; an empty selection is valid when no row covers the work.",
  "Name a reference by its link label in the tables. Answer with JSON only.",
].join(" ");

/** The router exactly as an agent reads it: the whole body of SKILL.md. */
export function buildSystem(body) {
  return `${instructions}\n\n<skill name="novogent">\n${body.trim()}\n</skill>`;
}

export function buildPrompt(item) {
  return [
    "Task:",
    item.prompt,
    "",
    'Reply with JSON only: {"select": [names], "why": "one sentence"}',
  ].join("\n");
}

/** The reply may carry prose around the object, so scan for the first balanced object instead of trusting JSON.parse on the whole text. */
export function parseSelection(text) {
  const start = text.indexOf("{");
  if (start === -1) throw new Error("No JSON object in the reply");
  let depth = 0;
  let quoted = false;
  let escaped = false;
  for (let index = start; index < text.length; index++) {
    const character = text[index];
    if (escaped) escaped = false;
    else if (character === "\\" && quoted) escaped = true;
    else if (character === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (character === "{") depth++;
    else if (character === "}" && --depth === 0) {
      const value = JSON.parse(text.slice(start, index + 1));
      if (!Array.isArray(value?.select) || value.select.some((name) => typeof name !== "string"))
        throw new Error("Reply has no select array of reference names");
      return {
        select: [...new Set(value.select)],
        why: typeof value.why === "string" ? value.why : "",
      };
    }
  }
  throw new Error("Unterminated JSON object in the reply");
}

export function scoreCase(item, selection) {
  const chosen = new Set(selection.select);
  const named = new Set([...item.select, ...item.reject]);
  const missing = item.select.filter((name) => !chosen.has(name));
  const rejected = item.reject.filter((name) => chosen.has(name));
  return {
    pass: missing.length === 0 && rejected.length === 0,
    missing,
    rejected,
    extra: selection.select.filter((name) => !named.has(name)),
  };
}

function cacheKey(model, system, prompt) {
  return createHash("sha1").update(`${model}\n${system}\n${prompt}`).digest("hex");
}

async function pool(items, limit, worker) {
  const results = Array.from({ length: items.length });
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, async () => {
      for (let index = next++; index < items.length; index = next++)
        results[index] = await worker(items[index]);
    }),
  );
  return results;
}

export async function evaluateSkills(options) {
  const {
    root = repository,
    model = defaultModel,
    references = [],
    ids = [],
    concurrency = 4,
    cache = true,
    fetchImpl = globalThis.fetch,
    apiKey,
    replies,
    report = () => {},
  } = options;
  const structure = checkSkills(root);
  if (!structure.ok && !options.allowUnchecked)
    return {
      ok: false,
      code: 2,
      errors: [
        ...structure.errors,
        "The skill is structurally invalid; fix with `pnpm skills:check` or rerun with --allow-unchecked.",
      ],
      cases: [],
    };
  if (!structure.ok)
    report(
      `Warning: ${structure.errors.length} structural errors from pnpm skills:check are ignored; selection scores may name references that do not validate.`,
    );
  const system = buildSystem(structure.body);
  const selected = structure.cases.filter(
    (item) =>
      (references.length === 0 || references.includes(item.reference)) &&
      (ids.length === 0 || ids.includes(item.id)),
  );
  if (selected.length === 0)
    return {
      ok: false,
      code: 2,
      errors: ["No evaluation cases match the filters"],
      cases: [],
    };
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
      system,
      references: structure.references,
      model,
      cases: prepared,
    };
  // Replies supplied by another executor (a host sub-agent, a local model)
  // are scored through the same parser and rules; no request or cache is used.
  if (replies) {
    const results = prepared.map(({ item }) => {
      const supplied = replies[item.id];
      if (supplied === undefined)
        return {
          ...item,
          pass: false,
          error: "no reply supplied for this case",
          reply: "",
          chosen: [],
        };
      const reply = typeof supplied === "string" ? supplied : JSON.stringify(supplied);
      try {
        const selection = parseSelection(reply);
        return {
          ...item,
          ...scoreCase(item, selection),
          chosen: selection.select,
          why: selection.why,
          reply,
          cached: false,
        };
      } catch (error) {
        return {
          ...item,
          pass: false,
          error: error.message,
          reply,
          chosen: [],
        };
      }
    });
    const failed = results.filter((entry) => !entry.pass);
    return {
      ok: failed.length === 0,
      code: failed.length === 0 ? 0 : 1,
      errors: [],
      model,
      cases: results,
    };
  }
  const characters = prepared.reduce(
    (total, entry) => total + system.length + entry.prompt.length,
    0,
  );
  const estimate = Math.ceil(characters / 4) + prepared.length * maxTokens;
  report(
    `Evaluating ${prepared.length} cases against ${model}; roughly ${estimate} tokens including replies.`,
  );
  if (prepared.length > caseLimit && !options.yes)
    return {
      ok: false,
      code: 2,
      errors: [`Refusing ${prepared.length} cases (> ${caseLimit}) without --yes`],
      cases: [],
    };
  const directory = join(root, ".cache/skill-evals");
  if (cache) mkdirSync(directory, { recursive: true });
  const results = await pool(prepared, concurrency, async ({ item, prompt }) => {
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
        return {
          ...item,
          pass: false,
          error: error.message,
          reply: "",
          chosen: [],
        };
      }
      if (cache) writeFileSync(path, `${JSON.stringify({ model, reply })}\n`);
    }
    try {
      const selection = parseSelection(reply);
      return {
        ...item,
        ...scoreCase(item, selection),
        chosen: selection.select,
        why: selection.why,
        reply,
        cached,
      };
    } catch (error) {
      return {
        ...item,
        pass: false,
        error: error.message,
        reply,
        chosen: [],
        cached,
      };
    }
  });
  const failures = results.filter((entry) => !entry.pass);
  return {
    ok: failures.length === 0,
    code: failures.length === 0 ? 0 : 1,
    errors: [],
    model,
    cases: results,
  };
}

function summarize(results) {
  const perReference = new Map();
  for (const entry of results) {
    const counts = perReference.get(entry.reference) ?? { pass: 0, fail: 0 };
    counts[entry.pass ? "pass" : "fail"]++;
    perReference.set(entry.reference, counts);
  }
  return perReference;
}

function table(results) {
  const width = Math.max(...results.map((entry) => entry.id.length), 4);
  const lines = [`${"case".padEnd(width)}  result  selected`];
  for (const entry of results)
    lines.push(
      `${entry.id.padEnd(width)}  ${entry.pass ? "pass  " : "FAIL  "}  ${entry.chosen.join(", ") || "(none)"}${entry.extra?.length ? `  [extra: ${entry.extra.join(", ")}]` : ""}`,
    );
  return lines.join("\n");
}

function parseArguments(args) {
  const options = {
    references: [],
    ids: [],
    cache: true,
    concurrency: 4,
    model: defaultModel,
    root: repository,
  };
  const value = (index, name) => {
    const next = args[index + 1];
    if (!next || next.startsWith("--")) throw new Error(`Missing value for ${name}`);
    return next;
  };
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (argument === "--model") options.model = value(index++, argument);
    else if (argument === "--reference") options.references.push(value(index++, argument));
    else if (argument === "--case") options.ids.push(value(index++, argument));
    else if (argument === "--root") options.root = resolve(value(index++, argument));
    else if (argument === "--concurrency") {
      const count = Number(value(index++, argument));
      if (!Number.isInteger(count) || count < 1 || count > 32)
        throw new Error("--concurrency expects an integer between 1 and 32");
      options.concurrency = count;
    } else if (argument === "--dry-run") options.dryRun = true;
    else if (argument === "--export") options.exportPath = value(index++, argument);
    else if (argument === "--replies") options.repliesPath = value(index++, argument);
    else if (argument === "--json") options.json = true;
    else if (argument === "--no-cache") options.cache = false;
    else if (argument === "--allow-unchecked") options.allowUnchecked = true;
    else if (argument === "--yes") options.yes = true;
    else if (argument === "--help") options.help = true;
    else throw new Error(`Unknown option: ${argument}`);
  }
  return options;
}

const usage = `Usage: pnpm skills:eval [--model ID] [--reference NAME]... [--case ID]... [--dry-run] [--json]
                       [--concurrency N] [--no-cache] [--yes] [--allow-unchecked] [--root PATH]
Replays the selection prompts in the Novogent skill's evals/ against a model that reads only
SKILL.md, then scores select/reject compliance of the references it picks.
Selection requires a skill that passes pnpm skills:check; --allow-unchecked downgrades those
errors to a warning so unrelated structural debt cannot block the measurement.
--export FILE writes the prompts (no expected answers) for another executor; --replies FILE scores that executor's answers ({"<case id>": "<reply text>"}) without any API call.
--dry-run prints the exact prompts without calling the API. Replies cache under .cache/skill-evals.
This measures initial routing only; it does not evaluate procedures,
prove host activation, or run a real task. Live runs are paid spend against ANTHROPIC_API_KEY.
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
      "ANTHROPIC_API_KEY is not set; the maintainer sets it for a live run (paid model call), or use --dry-run, --export or --replies.\n",
    );
    process.exitCode = 2;
    return;
  }
  const result = await evaluateSkills({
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
  if (result.dryRun && options.exportPath) {
    const payload = {
      model: result.model,
      system: result.system,
      cases: result.cases.map(({ item, prompt }) => ({
        id: item.id,
        reference: item.reference,
        prompt,
      })),
    };
    writeFileSync(resolve(options.exportPath), `${JSON.stringify(payload, null, 2)}\n`);
    process.stdout.write(
      `Exported ${payload.cases.length} prompts without expected answers to ${options.exportPath}.\n`,
    );
    return;
  }
  if (result.dryRun) {
    if (options.json)
      process.stdout.write(
        `${JSON.stringify(
          {
            model: result.model,
            system: result.system,
            cases: result.cases.map(({ item, prompt }) => ({
              id: item.id,
              reference: item.reference,
              prompt,
              select: item.select,
              reject: item.reject,
            })),
          },
          null,
          2,
        )}\n`,
      );
    else {
      process.stdout.write(`Model: ${result.model}\nSystem: ${result.system}\n`);
      for (const { item, prompt } of result.cases)
        process.stdout.write(
          `\n--- ${item.id} (${item.reference})\nexpect select: ${item.select.join(", ") || "(none)"}\nexpect reject: ${item.reject.join(", ") || "(none)"}\n${prompt}\n`,
        );
      process.stdout.write(
        `\n${result.cases.length} cases prepared against ${result.references.length} references. No request was sent.\n`,
      );
    }
    return;
  }
  const passed = result.cases.filter((entry) => entry.pass).length;
  if (options.json)
    process.stdout.write(
      `${JSON.stringify(
        {
          ok: result.ok,
          model: result.model,
          passed,
          total: result.cases.length,
          cases: result.cases.map(
            ({
              reference,
              id,
              pass,
              chosen,
              select,
              reject,
              missing,
              rejected,
              extra,
              error,
              why,
            }) => ({
              reference,
              id,
              pass,
              chosen,
              select,
              reject,
              missing,
              rejected,
              extra,
              error,
              why,
            }),
          ),
        },
        null,
        2,
      )}\n`,
    );
  else {
    process.stdout.write(`${table(result.cases)}\n\n`);
    for (const [reference, counts] of [...summarize(result.cases)].sort())
      process.stdout.write(`${reference}: ${counts.pass} pass, ${counts.fail} fail\n`);
    process.stdout.write(
      `\n${passed}/${result.cases.length} cases pass (${Math.round((passed / result.cases.length) * 100)}%).\n`,
    );
    for (const entry of result.cases.filter((item) => !item.pass))
      process.stdout.write(
        `\n${entry.id}: ${entry.error ?? "selection mismatch"}\n  chose: ${entry.chosen.join(", ") || "(none)"}\n  expected select: ${entry.select.join(", ") || "(none)"}\n  expected reject: ${entry.reject.join(", ") || "(none)"}${entry.reply ? `\n  reply: ${entry.reply.slice(0, 200)}` : ""}\n`,
      );
  }
  process.exitCode = result.code;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.code ?? error.message}\n`);
    process.exitCode = 2;
  });
}
