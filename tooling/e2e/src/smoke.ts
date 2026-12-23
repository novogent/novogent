import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline";

import { cacheDir, pruneRuns } from "./paths.ts";
import {
  divide,
  filesIn,
  keepDurations,
  prepareWorkspace,
  readDurations,
  type Report,
} from "./workspaces.ts";

// `pnpm smoke [--evidence] [spec…]`: the smoke specs on their isolated stack. `--evidence` is
// Novogent's own flag, which Playwright would refuse, so it becomes `NOVOGENT_SMOKE_EVIDENCE` for
// the workers (src/capture.ts) and every other argument goes to `playwright test`.
// The web and desktop specs are divided over workspaces that run at the same time
// (src/workspaces.ts); `NOVOGENT_SMOKE_PARTS` says how many. The other configs run as one in the
// first workspace, except the evaluation, whose real model is set up in the development home.
const PARTS = Number(process.env.NOVOGENT_SMOKE_PARTS ?? 2);
const DIVIDED = ["playwright.config.ts", "desktop.config.ts"];

const IN_DEVELOPMENT_HOME = "eval.config.ts";

const args = process.argv.slice(2).filter((arg) => arg !== "--evidence");
const env: NodeJS.ProcessEnv = { ...process.env };
delete env.NOVOGENT_SMOKE_EVIDENCE;
if (process.argv.includes("--evidence")) env.NOVOGENT_SMOKE_EVIDENCE = "1";

/** Playwright's options that take their value as the next argument. */
const VALUED = /^(-c|--config|-g|--grep|-gv|--grep-invert|--project|--max-failures|--timeout)$/;
const options: string[] = [];
const filters: string[] = [];
let config = "playwright.config.ts";
for (let at = 0; at < args.length; at += 1) {
  const arg = args[at] ?? "";
  if (VALUED.test(arg)) {
    const value = args[(at += 1)] ?? "";
    options.push(arg, value);
    if (arg === "-c" || arg === "--config") config = value;
  } else if (arg.startsWith("-")) {
    options.push(arg);
    if (arg.startsWith("--config=")) config = arg.slice("--config=".length);
  } else filters.push(arg);
}

const children = new Set<ReturnType<typeof spawn>>();
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => children.forEach((child) => child.kill(signal)));

/** Runs Playwright and resolves to its exit code; `name` marks each line of a part's output. */
function playwright(argv: string[], more: NodeJS.ProcessEnv, name?: string): Promise<number> {
  return new Promise((done) => {
    const child = spawn("playwright", ["test", ...argv], {
      stdio: name ? ["ignore", "pipe", "pipe"] : "inherit",
      env: { ...env, ...more },
    });
    children.add(child);
    for (const stream of [child.stdout, child.stderr])
      if (stream)
        createInterface({ input: stream }).on("line", (line) => console.log(`${name} ${line}`));
    child.on("error", (error) => {
      console.error(`smoke: ${error.message}`);
      done(127);
    });
    child.on("close", (code) => {
      children.delete(child);
      done(code ?? 1);
    });
  });
}

/** The spec files the arguments select. */
function selected(): string[] {
  const listed = execFileSync("playwright", ["test", ...args, "--list", "--reporter=json"], {
    env,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  return filesIn(JSON.parse(listed) as Report);
}

async function divided(): Promise<number> {
  // A line of a file names one test, which leaves nothing to divide.
  const whole = !DIVIDED.includes(config) || filters.some((filter) => /:\d+$/.test(filter));
  const files = whole ? [] : selected();
  if (!whole && files.length === 0) return playwright(args, {});
  const parts = whole ? [[]] : divide(files, PARTS, readDurations(config));
  const run = `${Date.now()}-${process.pid}`;
  mkdirSync(cacheDir, { recursive: true });
  pruneRuns(run);
  const outcomes = await Promise.all(
    parts.map(async (part, index) => {
      const workspace = `smoke-${index + 1}`;
      const id = `${run}-${index + 1}`;
      await prepareWorkspace(workspace);
      const only = whole
        ? filters
        : part.map((file) => `/${file.replace(/[.\\/]/g, String.raw`\$&`)}$`);
      const code = await playwright(
        [...options, ...only],
        { NOVOGENT_SMOKE_HERMES: workspace, E2E_RUN_ID: id },
        parts.length > 1 ? `[${index + 1}]` : undefined,
      );
      return { code, report: resolve(cacheDir, "runs", id, "report.json") };
    }),
  );
  const reports = outcomes.flatMap(({ report }) => {
    try {
      return [JSON.parse(readFileSync(report, "utf8")) as Report];
    } catch {
      return [];
    }
  });
  if (!whole && !options.some((arg) => /^(-g|--grep)/.test(arg))) keepDurations(config, reports);
  for (const { report, code } of outcomes) console.log(`smoke: exit ${code}, ${report}`);
  return Math.max(...outcomes.map(({ code }) => code));
}

process.exitCode = await (config !== IN_DEVELOPMENT_HOME && !args.includes("--list")
  ? divided()
  : playwright(args, {}));
