import { randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

import { newOwnerCode } from "@novogent/auth/owner-code";
import { languages } from "@novogent/i18n/languages";

import { z } from "zod";

import type { Layout } from "./layout";

/** How people reach the installation from elsewhere; every kind keeps `http://localhost:<port>`. */
export const accessSchema = z.discriminatedUnion("kind", [
  /** Only this computer. */
  z.object({ kind: z.literal("local") }),
  /** Every device on the local network, at this machine's address. */
  z.object({ kind: z.literal("lan"), address: z.url() }),
  /** A Cloudflare tunnel this installation created after a browser sign-in. */
  z.object({
    kind: z.literal("cloudflare"),
    url: z.url(),
    tunnelId: z.string().min(1),
    tunnelName: z.string().min(1),
  }),
  /** A tunnel made in Cloudflare's dashboard, run with its token. */
  z.object({ kind: z.literal("cloudflare-token"), url: z.url() }),
  /** Tailscale: the machine's own name on the company's private network, served over HTTPS. */
  z.object({ kind: z.literal("tailscale"), url: z.url() }),
  /** The company's own domain on a reverse proxy it runs (Caddy, nginx, a panel). */
  z.object({ kind: z.literal("proxy"), url: z.url() }),
]);
export type Access = z.infer<typeof accessSchema>;

export const hermesChoiceSchema = z.object({
  /** `existing`: a Hermes home already on the machine; `separate`: Novogent's own home. */
  mode: z.enum(["existing", "separate"]),
  bin: z.string().min(1),
  agentDir: z.string().min(1),
  /** HERMES_HOME; null keeps Hermes's default home. */
  home: z.string().nullable(),
  lockDir: z.string().nullable(),
  version: z.string().nullable(),
});
export type HermesChoice = z.infer<typeof hermesChoiceSchema>;

export const nodeChoiceSchema = z.object({
  /** `hermes`: the Node Hermes's package manager keeps; `system`: one already on this computer. */
  source: z.enum(["hermes", "system"]),
  /** The folder that held `node` and `npm` when the installer last looked. */
  folder: z.string().min(1),
  version: z.string().min(1),
});
export type NodeChoice = z.infer<typeof nodeChoiceSchema>;

export const installStateSchema = z.object({
  schema: z.literal(1),
  version: z.string(),
  language: z.enum(languages),
  port: z.number().int().min(1).max(65535),
  workspace: z.string().min(1),
  hermes: hermesChoiceSchema,
  node: nodeChoiceSchema,
  access: accessSchema,
  service: z.enum(["systemd", "launchd", "schtasks", "none"]),
  /** Hermes's own gateway runs as its own service (`hermes gateway install`). */
  gatewayService: z.boolean(),
  /** The desktop app installed or last updated it and keeps doing so; else the command, or itself. */
  maintainer: z.literal("app").optional(),
  installedAt: z.string(),
  updatedAt: z.string(),
});
export type InstallState = z.infer<typeof installStateSchema>;

export function readState(layout: Layout): InstallState | null {
  if (!existsSync(layout.state)) return null;
  return installStateSchema.parse(JSON.parse(readFileSync(layout.state, "utf8")));
}

/**
 * The installation in `layout` while a version of Novogent is installed there. Uninstalling keeps
 * the state with the company's data so the next onboard finds it, so the state alone is not one.
 */
export function readInstallation(layout: Layout): InstallState | null {
  return existsSync(layout.current) ? readState(layout) : null;
}

/**
 * Creates the installation's private folders, or closes the ones an earlier version left open: no
 * other account of this computer reads its database, keys or log.
 */
export function securePrivate(layout: Layout): void {
  const data = dirname(layout.database);
  for (const folder of [layout.home, data, layout.logs]) {
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    keepPrivate(folder, 0o700);
  }
  for (const suffix of ["", "-wal", "-shm"]) keepPrivate(`${layout.database}${suffix}`, 0o600);
  for (const name of readdirSync(layout.logs)) keepPrivate(join(layout.logs, name), 0o600);
}

function keepPrivate(path: string, mode: number) {
  if (process.platform === "win32") return;
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (!info || info.isSymbolicLink() || (info.mode & 0o777) === mode) return;
  try {
    chmodSync(path, mode);
  } catch (error) {
    // A container's volume can belong to another user, who then decides who opens it.
    if (!(error instanceof Error && "code" in error && error.code === "EPERM")) throw error;
  }
}

/** Writes beside the target and renames, so a crash never leaves half a file. */
export function writeAtomic(file: string, text: string, mode: number): void {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, text, { mode });
  renameSync(temp, file);
  chmodSync(file, mode);
}

export function writeState(layout: Layout, state: InstallState): void {
  writeAtomic(layout.state, `${JSON.stringify(installStateSchema.parse(state), null, 2)}\n`, 0o600);
}

// The env file is plain `KEY=value` lines, the shape systemd, Docker and varlock all read.
const ENV_KEY = /^[A-Z][A-Z0-9_]*$/;

export function parseEnv(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const at = line.indexOf("=");
    if (at < 1) continue;
    const key = line.slice(0, at).trim();
    let value = line.slice(at + 1).trim();
    if (value.length >= 2 && value[0] === value.at(-1) && (value[0] === '"' || value[0] === "'"))
      value = value.slice(1, -1);
    if (ENV_KEY.test(key)) values[key] = value;
  }
  return values;
}

export function renderEnv(values: Record<string, string | undefined>, header: string): string {
  const lines = [`# ${header}`];
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined || value === "") continue;
    if (!ENV_KEY.test(key)) throw new Error(`Not an environment variable name: ${key}`);
    if (/[\r\n]/.test(value)) throw new Error(`${key} holds a line break`);
    lines.push(`${key}=${value}`);
  }
  return `${lines.join("\n")}\n`;
}

export function readEnvFile(file: string): Record<string, string> {
  return existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
}

export function writeEnvFile(
  file: string,
  values: Record<string, string | undefined>,
  header = "Written by `novogent`; `novogent connect` and `novogent onboard` rewrite it.",
): void {
  writeAtomic(file, renderEnv(values, header), 0o600);
}

/** The installation's owner code, when this installation made one. */
export function readOwnerCode(file: string): string | null {
  return existsSync(file) ? readFileSync(file, "utf8").trim() || null : null;
}

/**
 * The code the first account's sign-up needs (`NOVOGENT_OWNER_CODE`): read from its file, or made
 * once and kept owner-only. It stops mattering once the first account exists.
 */
export function ensureOwnerCode(file: string): string {
  const kept = readOwnerCode(file);
  if (kept) return kept;
  const code = newOwnerCode();
  writeAtomic(file, `${code}\n`, 0o600);
  return code;
}

/** The auth secret: read from its file, or made once (64 hex characters) and kept owner-only. */
export function ensureSecret(file: string): string {
  if (existsSync(file)) {
    const kept = readFileSync(file, "utf8").trim();
    if (kept.length >= 32) return kept;
  }
  const secret = randomBytes(32).toString("hex");
  writeAtomic(file, `${secret}\n`, 0o600);
  return secret;
}
