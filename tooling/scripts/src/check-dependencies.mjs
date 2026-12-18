import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { readManifests, readWorkspace } from "./workspace.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const baselinePath = "tooling/scripts/dependency-baseline.json";
// Peer ranges are compatibility contracts (`>=3.0.0`), not version choices, so they stay outside the catalog.
const fields = ["dependencies", "devDependencies", "optionalDependencies"];

function readBaseline(root) {
  const file = join(root, baselinePath);
  if (!existsSync(file)) return new Set();
  const entries = JSON.parse(readFileSync(file, "utf8"));
  if (!Array.isArray(entries) || entries.some((e) => typeof e !== "string"))
    throw new Error(`${baselinePath}: expected a JSON array of strings`);
  return new Set(entries);
}

export function checkDependencies(root = repository) {
  const { patterns, catalog, catalogs } = readWorkspace(root);
  const baseline = readBaseline(root);
  const errors = [];
  const seen = new Set();
  // Keys in baseline format for every unlisted violation, so a reviewer can copy them verbatim.
  const candidates = [];
  let dependencies = 0;
  let exceptions = 0;
  const manifests = readManifests(root, patterns);
  for (const { path: file, manifest } of manifests) {
    for (const field of fields) {
      for (const [name, spec] of Object.entries(manifest[field] ?? {})) {
        dependencies += 1;
        if (typeof spec !== "string") {
          errors.push(`${file}: ${field}.${name} is not a string`);
          continue;
        }
        if (spec.startsWith("workspace:")) continue;
        if (spec.startsWith("catalog:")) {
          const catalogName = spec.slice("catalog:".length);
          const table = catalogName ? catalogs[catalogName] : catalog;
          if (!table)
            errors.push(
              `${file}: ${field}.${name} uses ${spec}, but pnpm-workspace.yaml defines no catalog named "${catalogName}"`,
            );
          else if (!(name in table))
            errors.push(
              `${file}: ${field}.${name} uses ${spec}, but that catalog does not list ${name}`,
            );
          continue;
        }
        const key = `${file} ${field} ${name} ${spec}`;
        if (baseline.has(key)) {
          seen.add(key);
          exceptions += 1;
          continue;
        }
        candidates.push(key);
        const pinned =
          name in catalog ? ` (the default catalog pins ${name} at ${catalog[name]})` : "";
        errors.push(
          `${file}: ${field}.${name} is "${spec}" instead of "catalog:"${pinned}; add or reuse the catalog entry in pnpm-workspace.yaml (AGENTS.md "Buy before build, in this order")`,
        );
      }
    }
  }
  for (const key of baseline)
    if (!seen.has(key))
      errors.push(`${baselinePath}: stale entry "${key}" no longer matches a manifest; remove it`);
  return {
    ok: errors.length === 0,
    summary: { manifests: manifests.length, dependencies, exceptions },
    errors,
    candidates,
  };
}

function main(args) {
  let json = false;
  let root = repository;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === "--json") json = true;
    else if (argument === "--root" && args[index + 1]) {
      root = resolve(args[(index += 1)]);
    } else if (argument === "--help" && args.length === 1) {
      process.stdout.write(
        `Usage: pnpm deps:check [--json] [--root PATH]\nRefuses a workspace dependency (root manifest included) whose version is not "catalog:" or "workspace:", unless ${baselinePath} lists that exact entry.\n`,
      );
      return;
    } else throw new Error(`Unknown or incomplete option: ${argument}`);
  }
  const result = checkDependencies(root);
  if (json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else if (result.ok)
    process.stdout.write(
      `Valid: ${result.summary.dependencies} dependencies across ${result.summary.manifests} manifests use the catalog, ${result.summary.exceptions} baseline exceptions remain.\n`,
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
