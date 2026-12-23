#!/usr/bin/env node
/**
 * `pnpm run ci`: the full local gate (AGENTS.md "Push a green main only").
 * Runs every repository check in order, stops at the first failure, prints
 * each step with its duration and a final summary. A commit whose every step
 * passed on a tree without tracked changes gets a green marker under
 * `.cache/ci/`, which the git guard requires before it lets a push through.
 *
 * The root script runs this under `heavy-lock`; children inherit the lock in
 * `HEAVY_LOCK_HELD`, so their own `heavy-lock` calls run directly instead of
 * waiting for the gate that holds the lock.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { holding, holds } from "./heavy-lock.mjs";
import { readManifests } from "./workspace.mjs";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const heavyLock = join(dirname(fileURLToPath(import.meta.url)), "heavy-lock.mjs");
/** Set on the gate `heavy-lock` relaunches, so a lock it failed to mark stops the gate instead of relaunching it again. */
const RELAUNCHED = "NOVOGENT_CI_RELAUNCHED";

/** The gate, in order. A `script` step runs a root `package.json` script; a `command` step runs a binary or file. */
export const steps = [
  { id: "lint", title: "oxlint", command: ["pnpm", "exec", "oxlint"], bins: ["oxlint"] },
  {
    id: "format",
    title: "oxfmt --check",
    command: ["pnpm", "exec", "oxfmt", "--check"],
    bins: ["oxfmt"],
  },
  { id: "agents", title: "agent contract", script: "agents:check" },
  { id: "skills", title: "skills and decisions", script: "skills:check" },
  { id: "work", title: "work records", script: "work:check" },
  { id: "emoji", title: "emoji", script: "emoji:check" },
  { id: "attribution", title: "no attribution to a person", script: "attribution:check" },
  { id: "deps", title: "dependency catalog", script: "deps:check" },
  { id: "app-kit", title: "app template kit", script: "app-kit:check" },
  { id: "native", title: "native version of the phone app", script: "native:check" },
  { id: "migrations", title: "migrations reach the schema", script: "db:check" },
  { id: "ctx", title: "knowledge index and memory", script: "ctx:check" },
  { id: "validate", title: "architecture validators", script: "validate" },
  { id: "dupes", title: "exact clones", script: "dupes:check" },
  { id: "deadcode", title: "unused code", script: "deadcode:check" },
  {
    id: "turbo",
    title: "check-types, test and build",
    command: ["pnpm", "exec", "turbo", "run", "check-types", "test", "build"],
    bins: ["turbo"],
  },
];

const FILE = /^(?:\.\/)?[\w@.-]+(?:\/[\w@.$-]+)+\.(?:mjs|cjs|js|mts|ts|tsx|json)$/;

/**
 * Why a step cannot run as declared: a missing root script, a file its
 * command names, a filtered package or script, or a binary. Empty when it can.
 */
export function missingTargets(step, root = repository) {
  const missing = [];
  const manifests = readManifests(root);
  const scriptsOf = (manifest) => manifest?.scripts ?? {};
  const rootScripts = scriptsOf(manifests[0]?.manifest);
  const packages = new Map(
    manifests.slice(1).map(({ path, manifest }) => [manifest.name, { path, manifest }]),
  );
  const files = (text, base) => {
    for (const token of text.split(/\s+/))
      if (FILE.test(token) && !existsSync(join(base, token)))
        missing.push(`${join(base, token).slice(root.length + 1)} (named by \`${text}\`)`);
  };
  for (const file of step.files ?? []) if (!existsSync(join(root, file))) missing.push(file);
  for (const name of step.bins ?? [])
    if (!existsSync(join(root, "node_modules/.bin", name)))
      missing.push(`binary ${name} (not installed under node_modules/.bin)`);
  if (step.script) {
    const text = rootScripts[step.script];
    if (text === undefined) missing.push(`root script ${step.script}`);
    else {
      files(text, root);
      // `pnpm --filter <package> <script> …` delegates to that package's manifest.
      const filtered = /pnpm (?:--filter|-F) (\S+) (?:run )?(\S+)/.exec(text);
      if (filtered) {
        const [, name, script] = filtered;
        const target = packages.get(name);
        if (!target) missing.push(`workspace package ${name} (named by \`${text}\`)`);
        else if (scriptsOf(target.manifest)[script] === undefined)
          missing.push(`script ${script} in ${name}`);
        else files(scriptsOf(target.manifest)[script], join(root, dirname(target.path)));
      }
    }
  }
  return missing;
}

export const commandOf = (step) => step.command ?? ["pnpm", "run", step.script];

/** The steps a run executes: all, from one step onward, or a named subset in gate order. */
export function selectSteps({ from, only } = {}, all = steps) {
  const ids = all.map((step) => step.id);
  const unknown = [from, ...(only ?? [])].filter((id) => id !== undefined && !ids.includes(id));
  if (unknown.length)
    throw new Error(`Unknown step: ${unknown.join(", ")} (known: ${ids.join(", ")})`);
  if (from !== undefined && only !== undefined) throw new Error("Use --from or --only, not both");
  if (from !== undefined) return all.slice(ids.indexOf(from));
  if (only !== undefined) return all.filter((step) => only.includes(step.id));
  return all;
}

const git = (root, args) => {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return result.status === 0 ? result.stdout : null;
};

/** HEAD and the tracked paths that differ from it; untracked files do not count. */
export function treeState(root = repository) {
  const head = git(root, ["rev-parse", "--verify", "--quiet", "HEAD"])?.trim() || null;
  const status = git(root, ["status", "--porcelain=v1", "--untracked-files=no"]);
  const dirty = status === null ? null : status.split("\n").filter(Boolean);
  return { head, dirty };
}

export const ciDirectory = (root) => join(root, ".cache", "ci");
export const markerPath = (root, commit) => join(ciDirectory(root), `${commit}.json`);
const progressPath = (root, commit) => join(ciDirectory(root), `${commit}.progress.json`);

function readPassed(root, commit) {
  try {
    const progress = JSON.parse(readFileSync(progressPath(root, commit), "utf8"));
    return new Set(progress?.commit === commit ? progress.passed : []);
  } catch {
    return new Set();
  }
}

/**
 * Record this run's results for `commit` and write the green marker once
 * every gate step has passed on it, in this run or an earlier rerun of the
 * same clean commit. Returns the marker path or the steps still owed.
 */
export function recordResults(root, commit, results, all = steps) {
  const passed = readPassed(root, commit);
  for (const { id, status } of results) {
    if (status === "passed") passed.add(id);
    else if (status === "failed") passed.delete(id);
  }
  mkdirSync(ciDirectory(root), { recursive: true });
  writeFileSync(
    progressPath(root, commit),
    `${JSON.stringify({ commit, passed: [...passed].sort() }, null, 2)}\n`,
  );
  const owed = all.map((step) => step.id).filter((id) => !passed.has(id));
  if (owed.length) return { green: false, owed };
  const marker = markerPath(root, commit);
  writeFileSync(
    marker,
    `${JSON.stringify({ commit, status: "green", finishedAt: new Date().toISOString(), steps: all.map((step) => step.id) }, null, 2)}\n`,
  );
  rmSync(progressPath(root, commit), { force: true });
  return { green: true, marker };
}

const seconds = (ms) => `${(ms / 1000).toFixed(1)} s`;

function run(command, root) {
  return new Promise((done) => {
    const child = spawn(command[0], command.slice(1), {
      cwd: root,
      stdio: "inherit",
      env: holding(process.env),
    });
    const forward = (signal) => child.kill(signal);
    process.on("SIGINT", forward);
    process.on("SIGTERM", forward);
    child.on("error", (error) => {
      process.stderr.write(`ci: ${error.message}\n`);
      done(127);
    });
    child.on("exit", (code, signal) => {
      process.off("SIGINT", forward);
      process.off("SIGTERM", forward);
      done(code ?? (signal ? 1 : 0));
    });
  });
}

/** Run the selected steps of the gate `all` in order, stopping at the first failure. */
export async function runGate({
  root = repository,
  all = steps,
  selected = all,
  write = (line) => process.stdout.write(`${line}\n`),
  execute = run,
} = {}) {
  const before = treeState(root);
  const results = selected.map((step) => ({ id: step.id, title: step.title, status: "not run" }));
  const started = performance.now();
  for (const [index, step] of selected.entries()) {
    const result = results[index];
    const command = commandOf(step);
    write(
      `\n==> [${index + 1}/${selected.length}] ${step.id}: ${step.title} (${command.join(" ")})`,
    );
    const missing = missingTargets(step, root);
    const stepStart = performance.now();
    if (missing.length) {
      result.status = "failed";
      result.detail = `missing ${missing.join("; ")}`;
      write(`ci: step ${step.id} cannot run: missing ${missing.join("; ")}`);
    } else {
      const code = await execute(command, root);
      result.status = code === 0 ? "passed" : "failed";
      if (code !== 0) result.detail = `exit ${code}`;
    }
    result.ms = performance.now() - stepStart;
    write(
      `<== ${step.id} ${result.status === "passed" ? "PASS" : "FAIL"} in ${seconds(result.ms)}${result.detail ? ` (${result.detail})` : ""}`,
    );
    if (result.status === "failed") break;
  }
  const after = treeState(root);
  const ok = results.every((result) => result.status === "passed");
  let marker;
  if (!before.head) marker = "No green marker: the repository has no HEAD commit.";
  else if (before.head !== after.head)
    marker = `No green marker: HEAD moved from ${before.head.slice(0, 12)} to ${after.head?.slice(0, 12)} during the run.`;
  else if (before.dirty === null || after.dirty === null)
    marker = "No green marker: git status failed, so the tested tree is unknown.";
  else if (before.dirty.length || after.dirty.length) {
    const dirty = [...new Set([...before.dirty, ...after.dirty])];
    marker = `No green marker: ${dirty.length} tracked path(s) differ from HEAD (${dirty
      .slice(0, 5)
      .map((line) => line.slice(3))
      .join(
        ", ",
      )}${dirty.length > 5 ? ", ..." : ""}), so this run did not test ${before.head.slice(0, 12)} itself. Commit or remove the changes, then rerun.`;
  } else {
    const recorded = recordResults(root, before.head, results, all);
    marker = recorded.green
      ? `Green: ${before.head.slice(0, 12)} passed every step; recorded in ${recorded.marker.slice(root.length + 1)}, so the git guard lets this commit be pushed.`
      : `No green marker yet: ${recorded.owed.join(", ")} ha${recorded.owed.length === 1 ? "s" : "ve"} not passed on ${before.head.slice(0, 12)}; rerun with --from <step> or --only <steps>.`;
  }
  const width = Math.max(...results.map((result) => result.id.length));
  write("\nSummary:");
  for (const result of results)
    write(
      `  ${result.id.padEnd(width)}  ${result.status.padEnd(7)}  ${result.ms === undefined ? "" : seconds(result.ms)}${result.detail ? `  ${result.detail}` : ""}`,
    );
  write(
    `Total ${seconds(performance.now() - started)}. ${ok ? "All selected steps passed." : "The gate failed."}`,
  );
  write(marker);
  return { ok, results, marker };
}

const usage = `Usage: pnpm run ci [--from <step> | --only <step,...>] [--list]
Runs the full local gate in order and stops at the first failure.
--from <step> reruns from one step to the end; --only <step,...> reruns named steps.
A commit gets a green marker in .cache/ci/ once every step has passed on it with no tracked changes;
the git guard refuses to push a commit without one.
`;

function parseArguments(args) {
  const options = {};
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    const value = () => {
      const next = args[index + 1];
      if (!next || next.startsWith("--")) throw new Error(`Missing value for ${argument}`);
      index += 1;
      return next;
    };
    if (argument === "--from") options.from = value();
    else if (argument === "--only")
      options.only = value()
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean);
    else if (argument === "--list") options.list = true;
    else if (argument === "--help") options.help = true;
    else throw new Error(`Unknown option: ${argument}`);
  }
  return options;
}

async function main(args) {
  const options = parseArguments(args);
  if (options.help) return void process.stdout.write(usage);
  const selected = selectSteps(options);
  if (options.list) {
    for (const step of steps)
      process.stdout.write(`${step.id.padEnd(9)} ${commandOf(step).join(" ")}  (${step.title})\n`);
    return;
  }
  // Children skip their own lock only because this gate holds it, so take it first.
  if (!holds(process.env)) {
    if (process.env[RELAUNCHED] === "1") {
      process.stderr.write("ci: heavy-lock started the gate without marking its lock as held\n");
      process.exitCode = 2;
      return;
    }
    const child = spawnSync(
      process.execPath,
      [heavyLock, process.execPath, fileURLToPath(import.meta.url), ...args],
      { stdio: "inherit", env: { ...process.env, [RELAUNCHED]: "1" } },
    );
    process.exitCode = child.status ?? 1;
    return;
  }
  const { ok } = await runGate({ selected });
  process.exitCode = ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.message}\n${usage}`);
    process.exitCode = 2;
  });
}
