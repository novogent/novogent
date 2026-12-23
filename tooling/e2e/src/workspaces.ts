import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { promisify } from "node:util";

import { developmentPaths, isSmokeWorkspace } from "@novogent/scripts/src/dev-hermes.mjs";

import { cacheDir, repository } from "./paths.ts";

// `pnpm smoke` divides its specs over workspaces that run at the same time. Each is a development
// company of its own on the installed Hermes (`setup-hermes.mjs --company smoke-<n>`): its own home
// with ada and bora, its own fake model and its own stack, so no spec meets another part's Bots.

const setup = resolve(repository, "scripts/dev/setup-hermes.mjs");
/** Kept per config: a web and a desktop spec can have the same file name. */
const durationsFile = (config: string) => join(cacheDir, `durations-${config}.json`);
/** What a spec file nobody has measured yet counts as. */
const UNKNOWN_S = 90;

const numberOf = (workspace: string) => Number(workspace.slice("smoke-".length));

/** Hermes's webhook listener has one fixed port per home, so two workspaces cannot share it. */
export const hookPort = (variant: string): { NOVOGENT_HOOK_PORT?: string } =>
  isSmokeWorkspace(variant) ? { NOVOGENT_HOOK_PORT: String(5760 + numberOf(variant)) } : {};

/** Makes the workspace's Hermes home, or brings it up to date when the setup script has changed. */
export async function prepareWorkspace(workspace: string): Promise<void> {
  const done = join(dirname(developmentPaths(repository, workspace).home), "setup");
  const version = createHash("sha256").update(readFileSync(setup)).digest("hex");
  if (existsSync(done) && readFileSync(done, "utf8") === version) return;
  await promisify(execFile)(process.execPath, [setup, "--company", workspace], {
    cwd: repository,
    env: { ...process.env, FAKE_MODEL_PORT: String(5750 + numberOf(workspace)) },
    timeout: 600_000,
  });
  writeFileSync(done, version);
}

type Durations = Record<string, number>;

export function readDurations(config: string): Durations {
  try {
    return JSON.parse(readFileSync(durationsFile(config), "utf8")) as Durations;
  } catch {
    return {};
  }
}

/** Divides the files so that the parts take about as long: the longest first, to the emptiest part. */
export function divide(files: readonly string[], parts: number, durations: Durations): string[][] {
  const cost = (file: string) => durations[file] ?? UNKNOWN_S;
  const lanes = Array.from({ length: Math.min(parts, files.length) }, () => ({
    files: [] as string[],
    total: 0,
  }));
  for (const file of files.toSorted((a, b) => cost(b) - cost(a))) {
    const lane = lanes.reduce((least, each) => (each.total < least.total ? each : least));
    lane.files.push(file);
    lane.total += cost(file);
  }
  return lanes.map((lane) => lane.files);
}

interface Suite {
  suites?: Suite[];
  specs?: {
    file: string;
    tests: { projectName: string; results: { status: string; duration: number }[] }[];
  }[];
}
export interface Report {
  suites: Suite[];
}

const specsIn = (suites: readonly Suite[]): NonNullable<Suite["specs"]> =>
  suites.flatMap((suite) => [...(suite.specs ?? []), ...specsIn(suite.suites ?? [])]);

/** The spec files a report names, without the sign-up every part runs first. */
export const filesIn = (report: Report): string[] => [
  ...new Set(
    specsIn(report.suites)
      .filter((spec) => spec.tests.some((test) => test.projectName !== "first-visit"))
      .map((spec) => spec.file),
  ),
];

/** Keeps how long each file took when all its tests passed; a failed test can skip the rest. */
export function keepDurations(config: string, reports: readonly Report[]): void {
  const next = readDurations(config);
  for (const report of reports) {
    const taken: Durations = {};
    const failed = new Set<string>();
    for (const spec of specsIn(report.suites))
      for (const test of spec.tests) {
        if (test.projectName === "first-visit") continue;
        if (!test.results.length || test.results.some((result) => result.status !== "passed"))
          failed.add(spec.file);
        for (const { duration } of test.results)
          taken[spec.file] = (taken[spec.file] ?? 0) + duration / 1000;
      }
    for (const [file, seconds] of Object.entries(taken))
      if (!failed.has(file)) next[file] = Math.round(seconds);
  }
  writeFileSync(durationsFile(config), JSON.stringify(next, null, 2));
}
