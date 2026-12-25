import { createHash } from "node:crypto";

import type { botAction } from "@novogent/db/schema/actions";
import type { REPAIR_CAUSES } from "@novogent/db/schema/waiting";
import type { routines as hermesRoutines } from "@novogent/hermes";

import type { BotAccount } from "../company/health-actions";
import { failureFix, type FailureFix } from "../schemas/turn-failure";

export type AccountCause = Exclude<(typeof REPAIR_CAUSES)[number], "down" | "ending">;
type Failure = hermesRoutines.CronRun["failure"];

const ACCOUNT_CAUSE: Partial<Record<FailureFix, AccountCause>> = {
  credit: "credit",
  changeKey: "key",
  signIn: "signIn",
  model: "model",
};

/** What Hermes writes when a job has no account to run on, before it asks any service. */
const NOTHING_CONNECTED = /provider credential missing/i;

/** What a failed run says about its AI account; `limit` passes by itself, null is another cause. */
export function accountCause(failure: Failure, reason: string): AccountCause | "limit" | null {
  const fix = failureFix(failure ?? undefined);
  if (fix === "limit") return "limit";
  if (fix) return ACCOUNT_CAUSE[fix] ?? null;
  return NOTHING_CONNECTED.test(reason) ? "none" : null;
}

/**
 * The account a failed run was on, as the Bot's model list names it: the routine's own (`pinned`),
 * the Bot's, or a backup of the Bot. A run may name it another way, and every model server is
 * `custom` there. Null when the run was on none of these, so nothing is held for it.
 */
export function failedService(
  said: string | undefined,
  pinned: string | null,
  account: Pick<BotAccount, "service" | "aliases" | "backups"> | null,
): string | null {
  const own = pinned ?? account?.service ?? null;
  if (own === null || !said) return own;
  const names = own === account?.service ? [own, ...account.aliases] : [own];
  if (names.includes(said)) return own;
  if (said === "custom" && names.some((name) => name.startsWith("custom:"))) return own;
  const backup = pinned === null && account?.backups.some(({ service }) => service === said);
  return backup ? said : null;
}

/** What two failures share when they have one cause: Hermes's code, else its words without numbers. */
export function failureCause(failure: Failure, reason: string): string {
  if (failure && failure.code !== "unknown") return `${failure.layer}:${failure.code}`;
  return reason
    .toLowerCase()
    .replace(/\b(?=\w*\d)\w+\b/g, "#")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 200);
}

/** Hermes's own way to put a connection's name into the names of its tools. */
const inToolName = (name: string) => name.replace(/[^A-Za-z0-9_]/g, "_");

/** What the names of a connection's tools start with, unless Hermes shortened one. */
export const toolPrefixOf = (connection: string) => `mcp__${inToolName(connection)}__`;

const TOOL_NAME_MAX = 64;

/** The name Hermes calls a connection's tool by; a longer one ends in a hash of the whole name. */
export function toolNameOf(connection: string, tool: string): string {
  const name = `${toolPrefixOf(connection)}${inToolName(tool)}`;
  if (name.length <= TOOL_NAME_MAX) return name;
  const end = `_${createHash("sha256").update(name).digest("hex").slice(0, 8)}`;
  return name.slice(0, TOOL_NAME_MAX - end.length) + end;
}

/** The web, as a source beside the Bot's connections. */
export const WEB = "";

/** What Hermes's names for the tools of everyday apps start with; the app and its tool follow. */
export const APP_TOOLS = "connectors__";
const APP = "app:";

/** An everyday app as a source, apart from a connection of the same name. */
export const appSource = (app: string) => `${APP}${app.toLowerCase()}`;

/** The app a source is, else null. */
export const appOf = (source: string): string | null =>
  source.startsWith(APP) ? source.slice(APP.length) : null;

/**
 * What a tool reads: the connection it belongs to among `names`, an app as {@link appSource} names
 * it, {@link WEB} for a look at the web, else null.
 */
export function sourceOf(tool: string, names: readonly string[]): string | null {
  if (/^(?:web_|browser_)/.test(tool)) return WEB;
  const app = tool.startsWith(APP_TOOLS)
    ? /^(.+?)__/.exec(tool.slice(APP_TOOLS.length))?.[1]
    : null;
  if (app) return appSource(app);
  if (!tool.startsWith("mcp__")) return null;
  const known = names
    .filter((name) => tool.startsWith(`mcp__${inToolName(name)}__`))
    .sort((a, b) => b.length - a.length)[0];
  return known ?? /^mcp__(.+?)__/.exec(tool)?.[1] ?? null;
}

type Call = Pick<typeof botAction.$inferSelect, "tool" | "outcome">;

/** The sources the calls (oldest first) reached in the end, and those whose last call failed. */
export function readSources(calls: readonly Call[], names: readonly string[]) {
  const last = new Map<string, boolean>();
  for (const { tool, outcome } of calls) {
    const source = sourceOf(tool, names);
    if (source !== null) last.set(source, outcome === "ok");
  }
  const which = (reached: boolean) =>
    [...last].filter(([, ok]) => ok === reached).map(([name]) => name);
  return { reached: which(true), failed: which(false) };
}

/** The source an instruction names: one of the Bot's connections, or a page on the web. */
export function namedSource(instruction: string, names: readonly string[]): string | null {
  const words = ` ${instruction.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  const named = names.find((name) =>
    words.includes(` ${name.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `),
  );
  return named ?? (/https?:\/\//i.test(instruction) ? WEB : null);
}
