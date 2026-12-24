import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
export const baselinePath = "tooling/scripts/dupes-baseline.json";

/** Scanned roots and the files that are generated, fixtures or data rather than owned logic. */
export const scanRoots = ["apps", "packages", "tooling"];
export const ignored = [
  "**/node_modules/**",
  "**/dist/**",
  "**/dev-dist/**",
  "**/.cache/**",
  "**/migrations/**",
  "**/tests/**",
  "**/*.test.*",
  "**/*.spec.*",
  "**/specs/**",
  "**/fixtures/**",
  "**/routeTree.gen.ts",
  // varlock writes each app's and package's `src/env.ts` from its `.env.schema`.
  "**/src/env.ts",
  // The better-auth CLI writes this schema (`pnpm auth:generate`).
  "**/db/src/schema/auth.ts",
  // `pnpm i18n` writes both: the translated texts and the icon search words of each language.
  "**/i18n/src/locales/**",
  "**/i18n/src/icon-words/**",
];
const minTokens = "70";
/**
 * Import declarations, removed before tokenizing: two files importing the same
 * primitives copy no logic, and no owner can absorb an import list. A Rust regex
 * without commas, because the CLI splits the option on them.
 */
const importDeclarations = String.raw`(?m)^import\b[^;]*;`;
/** AST similarity for the review report; the gate counts exact clones only, which have no false positives. */
const reviewSimilarity = "0.9";

/** The owning workspace package of a repository path: `apps/<name>`, `packages/<name>` or `tooling/<name>`. */
export function ownerOf(path) {
  return path.split("/").slice(0, 2).join("/");
}

/** `cross-owner` for a clone across two packages, `local` for one inside a package. */
export function classify(first, second) {
  return ownerOf(first) === ownerOf(second) ? "local" : "cross-owner";
}

/** What reads, changes or follows the company's data or the device, whichever app draws it. */
const dataLogic =
  /\buse(?:Query|InfiniteQuery|Mutation|Effect|SyncExternalStore)\(|\b(?:client|orpc)\.|\bawait\b|\.then\(/;

/**
 * Whether a clone is only the same layout on the web and on the phone. The two draw one screen with
 * the same component names from two libraries, and core, which both share, holds no component. A
 * fragment that also reads or changes data has an owner there (`packages/core/src/queries`).
 */
export function isSharedLayout(first, second, text) {
  const apps = new Set([ownerOf(first), ownerOf(second)]);
  return apps.has("apps/web") && apps.has("apps/native") && !dataLogic.test(text);
}

/** The clone's lines as its first file has them. */
function textOf(root, clone) {
  const from = clone.firstStart - 1;
  return readFileSync(join(root, clone.first), "utf8")
    .split("\n")
    .slice(from, from + clone.lines)
    .join("\n");
}

/** Clones grouped by kind and owner pair, largest duplicated line count first. */
export function summarize(clones) {
  const groups = new Map();
  for (const clone of clones) {
    const kind = classify(clone.first, clone.second);
    const owners = [ownerOf(clone.first), ownerOf(clone.second)].sort();
    const key = `${kind} ${owners[0]}${owners[0] === owners[1] ? "" : ` <-> ${owners[1]}`}`;
    const group = groups.get(key) ?? { key, kind, lines: 0, clones: 0 };
    group.lines += clone.lines;
    group.clones += 1;
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => b.lines - a.lines);
}

/** Fingerprint to clone count; one fragment copied into several places is one fingerprint counted per pair. */
function readFingerprints(file) {
  if (!existsSync(file)) return new Map();
  const data = JSON.parse(readFileSync(file, "utf8"));
  if (typeof data?.fingerprints !== "object" || data.fingerprints === null)
    throw new Error(`${relative(repository, file)}: expected a jscpd baseline with "fingerprints"`);
  return new Map(Object.entries(data.fingerprints).map(([key, count]) => [key, Number(count)]));
}

function writeFingerprints(file, fingerprints) {
  const sorted = Object.fromEntries([...fingerprints].sort(([a], [b]) => (a < b ? -1 : 1)));
  writeFileSync(file, `${JSON.stringify({ version: 1, fingerprints: sorted }, null, 2)}\n`);
}

/** The baseline entries still found, each capped at its current count; never adds a fingerprint or raises a count. */
export function shrunk(current, baseline) {
  const kept = new Map();
  for (const [key, count] of baseline) {
    const now = Math.min(count, current.get(key) ?? 0);
    if (now > 0) kept.set(key, now);
  }
  return kept;
}

/**
 * Compares the current exact-clone fingerprints with the baseline. A clone
 * absent from the baseline fails, and a baseline fingerprint no longer found
 * fails too, so the baseline only shrinks. `layouts` counts the new clones that
 * are only a screen's layout on both apps, which do not fail.
 */
export function compareFingerprints(current, baseline, newClones = [], layouts = 0) {
  const errors = newClones.map(
    (clone) =>
      `new clone (${clone.lines} lines): ${clone.first}:${clone.firstStart} <-> ${clone.second}:${clone.secondStart}; move the shared logic to its owner instead of copying it`,
  );
  let added = -layouts;
  let stale = 0;
  for (const [key, count] of current) added += Math.max(0, count - (baseline.get(key) ?? 0));
  for (const [key, count] of baseline) stale += Math.max(0, count - (current.get(key) ?? 0));
  if (added > newClones.length)
    errors.push(
      `${added - newClones.length} new clones without a reported location; run \`pnpm dupes\``,
    );
  if (stale)
    errors.push(
      `${stale} baselined clones no longer exist; run \`pnpm dupes:check --write-baseline\` so the baseline only shrinks`,
    );
  const total = (map) => [...map.values()].reduce((sum, count) => sum + count, 0);
  return {
    ok: errors.length === 0,
    errors,
    count: total(current),
    baseline: total(baseline),
    stale,
  };
}

/** Runs the exact-clone scan over `root`'s scanned roots with this repository's jscpd; the caller removes `output`. */
export function runJscpd(root, extra) {
  const output = mkdtempSync(join(tmpdir(), "dupes-"));
  try {
    const result = spawnSync(
      "pnpm",
      [
        "exec",
        "jscpd",
        ...scanRoots.map((dir) => join(root, dir)).filter((dir) => existsSync(dir)),
        "--format",
        "typescript,tsx",
        "--min-tokens",
        minTokens,
        "--absolute",
        "--ignore",
        ignored.join(","),
        "--ignore-pattern",
        importDeclarations,
        "--reporters",
        "json",
        "--output",
        output,
        "--silent",
        ...extra(output),
      ],
      { cwd: repository, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 },
    );
    if (result.status !== 0)
      throw new Error(
        `jscpd failed: ${(result.stderr || result.stdout).trim().split("\n").at(-1)}`,
      );
    const report = JSON.parse(readFileSync(join(output, "jscpd-report.json"), "utf8"));
    const clones = (report.duplicates ?? []).map((clone) => ({
      kind: clone.kind,
      isNew: clone.isNew === true,
      lines: clone.lines,
      first: relative(root, clone.firstFile.name),
      firstStart: clone.firstFile.start,
      second: relative(root, clone.secondFile.name),
      secondStart: clone.secondFile.start,
    }));
    return { clones, total: report.statistics?.total ?? {}, output };
  } catch (error) {
    rmSync(output, { recursive: true, force: true });
    throw error;
  }
}

/** Runs the exact-clone scan against a scratch copy of the baseline and returns the current fingerprints. */
function scanFingerprints(root) {
  const committed = join(root, baselinePath);
  const scratch = join(mkdtempSync(join(tmpdir(), "dupes-baseline-")), "baseline.json");
  if (existsSync(committed)) copyFileSync(committed, scratch);
  const run = runJscpd(root, () => ["--baseline", scratch, "--update-baseline"]);
  rmSync(run.output, { recursive: true, force: true });
  const current = readFingerprints(scratch);
  rmSync(dirname(scratch), { recursive: true, force: true });
  return { current, clones: run.clones, baseline: readFingerprints(committed) };
}

function usage() {
  return `Usage:
  pnpm dupes [--similar] [--top N] [--json]   report clones grouped as cross-owner or local by owner pair; --similar adds AST near-miss clones
  pnpm dupes:check [--json] [--write-baseline]  fail on exact clones missing from ${baselinePath}; --write-baseline drops fingerprints no longer found and never adds one
`;
}

function main(args) {
  const mode = args[0] === "check" ? "check" : "report";
  let json = false;
  let write = false;
  let similar = false;
  let top = 25;
  const rest = mode === "check" ? args.slice(1) : args;
  for (let index = 0; index < rest.length; index += 1) {
    const argument = rest[index];
    if (argument === "--json") json = true;
    else if (argument === "--write-baseline" && mode === "check") write = true;
    else if (argument === "--similar" && mode === "report") similar = true;
    else if (argument === "--top" && mode === "report") top = Number(rest[(index += 1)]);
    else if (argument === "--help") return void process.stdout.write(usage());
    else throw new Error(`Unknown option: ${argument}\n${usage()}`);
  }

  if (mode === "report") {
    const run = runJscpd(repository, () => (similar ? ["--similarity", reviewSimilarity] : []));
    rmSync(run.output, { recursive: true, force: true });
    const groups = summarize(run.clones);
    if (json)
      return void process.stdout.write(
        `${JSON.stringify({ total: run.total, groups, clones: run.clones }, null, 2)}\n`,
      );
    const byKind = Object.groupBy(groups, (group) => group.kind);
    const lines = [
      `${run.clones.length} clones, ${run.total.duplicatedLines ?? 0} duplicated lines (${(run.total.percentage ?? 0).toFixed(2)}%) in ${run.total.sources ?? 0} files.`,
    ];
    for (const kind of ["cross-owner", "local"]) {
      const list = byKind[kind] ?? [];
      lines.push(`\n${kind}: ${list.reduce((sum, group) => sum + group.lines, 0)} lines`);
      for (const group of list.slice(0, top))
        lines.push(
          `  ${String(group.lines).padStart(6)}  ${group.clones} clones  ${group.key.slice(kind.length + 1)}`,
        );
    }
    return void process.stdout.write(`${lines.join("\n")}\n`);
  }

  const { current, clones, baseline } = scanFingerprints(repository);
  if (write) {
    const kept = shrunk(current, baseline);
    writeFingerprints(join(repository, baselinePath), kept);
    return void process.stdout.write(`${baselinePath}: ${kept.size} fingerprints remain.\n`);
  }
  const found = clones.filter((clone) => clone.isNew);
  const copied = found.filter(
    (clone) => !isSharedLayout(clone.first, clone.second, textOf(repository, clone)),
  );
  const result = compareFingerprints(current, baseline, copied, found.length - copied.length);
  if (json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  else if (result.ok)
    process.stdout.write(
      `Valid: no new exact clones; ${result.baseline} baselined clones remain.\n`,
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
