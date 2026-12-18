import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const baselinePath = "tooling/scripts/deadcode-baseline.json";

/** Categories that must stay empty: each finding is a removable file or a manifest error. */
export const zeroCategories = [
  "files",
  "dependencies",
  "devDependencies",
  "unlisted",
  "unresolved",
  "binaries",
  "catalog",
];

/** Categories held to a baseline that only shrinks: unused exports and their duplicates. */
export const baselineCategories = [
  "exports",
  "types",
  "nsExports",
  "nsTypes",
  "enumMembers",
  "duplicates",
];

const gated = new Set([...zeroCategories, ...baselineCategories]);

/** One key per finding: `category path name`; a file finding uses the path as its name, a duplicate joins its names with `|`. */
export function findingKeys(report) {
  const keys = new Set();
  for (const issue of report.issues ?? [])
    for (const [category, entries] of Object.entries(issue))
      if (gated.has(category) && Array.isArray(entries))
        for (const entry of entries) {
          // A duplicate is a group of names exporting the same binding.
          const name = Array.isArray(entry)
            ? entry.map((member) => member.name).join("|")
            : typeof entry?.name === "string"
              ? entry.name
              : "";
          keys.add(`${category} ${issue.file} ${name}`);
        }
  return keys;
}

function readBaseline(root) {
  const file = join(root, baselinePath);
  if (!existsSync(file)) return new Set();
  const entries = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(entries) || entries.some((e) => typeof e !== "string"))
    throw new Error(`${baselinePath}: expected a JSON array of strings`);
  return new Set(entries);
}

/**
 * Compares a knip report with the baseline. A finding in a zero category
 * always fails; any other finding fails unless the baseline lists it, and a
 * baseline entry the report no longer contains fails too, so the baseline
 * only shrinks.
 */
export function checkDeadcode(report, root = repository) {
  const current = findingKeys(report);
  const baseline = readBaseline(root);
  const zero = new Set(zeroCategories);
  const errors = [];
  for (const key of [...current].sort()) {
    const category = key.slice(0, key.indexOf(" "));
    if (zero.has(category))
      errors.push(
        `${key}: ${category} must stay empty; remove it or declare it (AGENTS.md "Prove non-use before removal")`,
      );
    else if (!baseline.has(key))
      errors.push(`${key}: new unused ${category} entry; remove it, use it, or stop exporting it`);
  }
  for (const key of [...baseline].sort())
    if (!current.has(key))
      errors.push(
        `${key}: no longer reported; run \`pnpm deadcode:check --write-baseline\` so the baseline only shrinks`,
      );
  return {
    ok: errors.length === 0,
    errors,
    count: current.size,
    baseline: baseline.size,
    remaining: [...current].filter((key) => baseline.has(key)).sort(),
  };
}

/** A list of keys the way oxfmt prints it: on one line while it fits 100 columns, else one per line. */
export function baselineText(keys) {
  const line = `[${keys.map((key) => JSON.stringify(key)).join(", ")}]`;
  return `${line.length <= 100 ? line : JSON.stringify(keys, null, 2)}\n`;
}

/** Rewrite the baseline to the entries still reported; never adds one. */
export function shrinkBaseline(report, root = repository) {
  const current = findingKeys(report);
  const kept = [...readBaseline(root)].filter((key) => current.has(key)).sort();
  writeFileSync(join(root, baselinePath), baselineText(kept));
  return kept.length;
}

function runKnip(root) {
  const result = spawnSync("pnpm", ["exec", "knip", "--reporter", "json", "--no-exit-code"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  if (result.status !== 0)
    throw new Error(`knip failed: ${result.stderr.trim().split("\n").at(-1)}`);
  return JSON.parse(result.stdout);
}

function main(args) {
  let json = false;
  let write = false;
  for (const argument of args) {
    if (argument === "--json") json = true;
    else if (argument === "--write-baseline") write = true;
    else if (argument === "--help") {
      process.stdout.write(
        `Usage: pnpm deadcode:check [--json] [--write-baseline]\nFails on unused files, unlisted or unused dependencies, and on unused exports or types not listed in ${baselinePath}. --write-baseline drops entries knip no longer reports; it never adds one.\n`,
      );
      return;
    } else throw new Error(`Unknown option: ${argument}`);
  }
  const report = runKnip(repository);
  if (write) {
    const kept = shrinkBaseline(report);
    process.stdout.write(`${baselinePath}: ${kept} entries remain.\n`);
    return;
  }
  const result = checkDeadcode(report);
  if (json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else if (result.ok)
    process.stdout.write(
      `Valid: no unused files or dependencies; ${result.baseline} baselined unused exports and types remain.\n`,
    );
  else process.stderr.write(`${result.errors.join("\n")}\n`);
  if (!result.ok) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
