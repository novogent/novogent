import { chmodSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";

import { z } from "zod";

import { compareVersions, MIN_NODE } from "../detect/system";
import type { Layout } from "../layout";
import { run, which } from "../run";
import type { NodeChoice } from "../state";
import { Stop, type Ui } from "../ui";

// The server runs on the Node Hermes's own package manager keeps (`hermes pm`), which Hermes pins,
// checks and updates; Novogent never downloads a Node of its own (AGENTS.md "Hermes first, for
// capabilities"). A Node already on the computer serves only where Hermes has none.

const isWindows = process.platform === "win32";
export const nodeIn = (folder: string) => join(folder, isWindows ? "node.exe" : "node");
const npmIn = (folder: string) => join(folder, isWindows ? "npm.cmd" : "npm");

const pmEnvSchema = z.object({ PATH: z.string().optional() });

/** The folder holding Hermes's Node and npm, as `hermes pm env node` reports it; null without one. */
export async function hermesNodeFolder(hermesBin: string): Promise<string | null> {
  const result = await run(hermesBin, ["pm", "env", "node"], { timeoutMs: 60_000 });
  if (!result.ok) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(result.stdout);
  } catch {
    return null;
  }
  const env = pmEnvSchema.safeParse(parsed);
  const folder = env.success ? env.data.PATH?.split(delimiter).find(Boolean) : undefined;
  return folder && existsSync(nodeIn(folder)) && existsSync(npmIn(folder)) ? folder : null;
}

/** `node --version` without its `v`, or null when it does not run. */
async function versionOf(node: string): Promise<string | null> {
  const result = await run(node, ["--version"], { timeoutMs: 15_000 });
  return result.ok ? result.stdout.trim().replace(/^v/, "") : null;
}

const recent = (version: string | null): version is string =>
  version !== null && compareVersions(version, MIN_NODE) >= 0;

/**
 * A Node of `MIN_NODE` or newer with npm beside it already on this computer: the one running this
 * command (never the desktop app's own, which cannot run as Node), else the first on `PATH`.
 */
async function systemNode(): Promise<NodeChoice | null> {
  const candidates = [process.versions.electron ? null : process.execPath, which("node")];
  for (const node of candidates) {
    if (!node) continue;
    const folder = dirname(node);
    if (!existsSync(npmIn(folder))) continue;
    const version = await versionOf(node);
    if (recent(version)) return { source: "system", folder, version };
  }
  return null;
}

async function hermesNode(hermesBin: string): Promise<NodeChoice | null> {
  const folder = await hermesNodeFolder(hermesBin);
  if (!folder) return null;
  const version = await versionOf(nodeIn(folder));
  return recent(version) ? { source: "hermes", folder, version } : null;
}

/** Text a POSIX shell reads back as exactly `value`. */
const shellQuoted = (value: string) => `'${value.replaceAll("'", `'\\''`)}'`;
/** Text PowerShell reads back as exactly `value` inside single quotes. */
const psQuoted = (value: string) => `'${value.replaceAll("'", "''")}'`;

/**
 * The launcher the services start (`layout.node`). For Hermes's Node it asks Hermes where its Node
 * is at every start, so a Hermes update that moves Node moves the server with it, and falls back
 * to the folder found at install; for a Node of the computer it runs that one.
 */
export function launcherScript(choice: NodeChoice, hermesBin: string): string {
  if (isWindows) {
    const lines = ["@echo off", "setlocal", `set "folder=${choice.folder}"`];
    if (choice.source === "hermes")
      lines.push(
        `for /f "usebackq delims=" %%p in (\`powershell -NoProfile -Command "try { ((& ${psQuoted(hermesBin)} pm env node | Out-String | ConvertFrom-Json).PATH -split ';')[0] } catch {}"\`) do if exist "%%p\\node.exe" set "folder=%%p"`,
      );
    lines.push('"%folder%\\node.exe" %*', "");
    return lines.join("\r\n");
  }
  const lines = ["#!/bin/sh", `folder=${shellQuoted(choice.folder)}`];
  if (choice.source === "hermes")
    lines.push(
      `found=$(${shellQuoted(hermesBin)} pm env node 2>/dev/null | sed -n 's/^ *"PATH": *"\\([^":]*\\).*$/\\1/p')`,
      '[ -n "$found" ] && [ -x "$found/node" ] && folder=$found',
    );
  lines.push('exec "$folder/node" "$@"', "");
  return lines.join("\n");
}

export function writeLauncher(layout: Layout, choice: NodeChoice, hermesBin: string): void {
  mkdirSync(dirname(layout.node), { recursive: true, mode: 0o700 });
  writeFileSync(layout.node, launcherScript(choice, hermesBin), { mode: 0o755 });
  chmodSync(layout.node, 0o755);
}

/** The Node a server would run on now, Hermes's before the computer's own; nothing is written. */
export const findNode = async (hermesBin: string): Promise<NodeChoice | null> =>
  (await hermesNode(hermesBin)) ?? (await systemNode());

/**
 * Settles the Node the server runs on: Hermes's, else one already on this computer, else the one
 * Hermes's package manager installs (`hermes pm install node`). Writes the launcher for it.
 */
export async function settleNode(ui: Ui, layout: Layout, hermesBin: string): Promise<NodeChoice> {
  const { t } = ui;
  let choice = await ui.task(
    t("node.looking"),
    () => findNode(hermesBin),
    (found) => (found ? describeNode(ui, found) : t("node.looking")),
  );
  if (!choice) {
    const installed = await ui.task(t("node.installing"), () =>
      run(hermesBin, ["pm", "install", "node"], { timeoutMs: 900_000 }),
    );
    if (!installed.ok) ui.warn(t("node.installFailed", { code: installed.code ?? -1 }));
    choice = await hermesNode(hermesBin);
    if (choice) ui.ok(describeNode(ui, choice));
  }
  if (!choice) throw new Stop(t("node.missing", { min: MIN_NODE }));
  writeLauncher(layout, choice, hermesBin);
  return choice;
}

export const describeNode = (ui: Ui, choice: NodeChoice) =>
  choice.source === "hermes"
    ? ui.t("node.hermes", { version: choice.version })
    : ui.t("node.system", { version: choice.version, path: nodeIn(choice.folder) });

/** npm from the settled Node's folder, which npm's own `#!/usr/bin/env node` needs on `PATH`. */
export function npmCommand(choice: Pick<NodeChoice, "folder">, args: readonly string[]) {
  const env = { ...process.env, PATH: [choice.folder, process.env.PATH].join(delimiter) };
  // Node does not start a `.cmd` file on its own on Windows.
  return isWindows
    ? { command: "cmd.exe", args: ["/d", "/s", "/c", npmIn(choice.folder), ...args], env }
    : { command: npmIn(choice.folder), args: [...args], env };
}
