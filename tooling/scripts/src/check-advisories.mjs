import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const baselinePath = "tooling/scripts/advisory-baseline.json";
const gated = new Set(["high", "critical"]);

/** One key per high or critical advisory and affected package: `GHSA-... package`. */
export function gatedAdvisories(report) {
  const advisories = new Map();
  for (const advisory of Object.values(report.advisories ?? {})) {
    if (!gated.has(advisory.severity)) continue;
    const id = advisory.github_advisory_id ?? `npm-${advisory.id}`;
    advisories.set(`${id} ${advisory.module_name}`, {
      severity: advisory.severity,
      title: advisory.title,
      patched: advisory.patched_versions,
      path: advisory.findings?.[0]?.paths?.[0] ?? "unknown path",
      url: advisory.url,
    });
  }
  return advisories;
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
 * Compares the audit report with the baseline. A high or critical advisory not
 * in the baseline fails, and so does a baseline entry the report no longer
 * contains, so the baseline only shrinks.
 */
export function checkAdvisories(report, root = repository) {
  const current = gatedAdvisories(report);
  const baseline = readBaseline(root);
  const errors = [];
  for (const [key, advisory] of current)
    if (!baseline.has(key))
      errors.push(
        `new ${advisory.severity} advisory ${key}: ${advisory.title}; patched ${advisory.patched}; via ${advisory.path}; ${advisory.url}`,
      );
  for (const key of baseline)
    if (!current.has(key))
      errors.push(
        `${key} no longer reported; remove it from ${baselinePath} so the baseline only shrinks`,
      );
  return {
    ok: errors.length === 0,
    errors,
    count: current.size,
    baseline: baseline.size,
    keys: [...current.keys()].sort(),
  };
}

function runAudit(root) {
  const result = spawnSync("pnpm", ["audit", "--json"], {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  // pnpm audit exits 1 whenever it finds any advisory; only unparseable output is a failure to audit.
  try {
    return JSON.parse(result.stdout);
  } catch {
    throw new Error(
      `pnpm audit produced no JSON report (exit ${result.status}): ${result.stderr.trim().split("\n").at(-1) ?? ""}`,
    );
  }
}

function main(args) {
  let input;
  let print = false;
  for (let index = 0; index < args.length; index++) {
    if (args[index] === "--input" && args[index + 1]) input = args[++index];
    else if (args[index] === "--print-baseline") print = true;
    else if (args[index] === "--help") {
      process.stdout.write(
        "Usage: pnpm deps:audit [--input REPORT.json] [--print-baseline]\nFails on a high or critical advisory missing from the baseline, and on a baseline entry no longer reported.\n--print-baseline writes the current keys as a baseline array; review the diff before committing it.\n",
      );
      return;
    } else throw new Error(`Unknown option: ${args[index]}`);
  }
  const report = input ? JSON.parse(readFileSync(resolve(input), "utf8")) : runAudit(repository);
  // Printing reads only the report, so redirecting into the baseline file works.
  if (print) {
    const keys = [...gatedAdvisories(report).keys()].sort();
    process.stdout.write(`${JSON.stringify(keys, null, 2)}\n`);
    return;
  }
  const result = checkAdvisories(report);
  if (result.ok)
    process.stdout.write(
      `Valid: ${result.count} high or critical advisories, all in the baseline (${result.baseline} entries).\n`,
    );
  else {
    process.stderr.write(`${result.errors.join("\n")}\n`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 2;
  }
}
