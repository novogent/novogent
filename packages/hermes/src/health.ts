import { parse as parseYaml } from "yaml";
import { z } from "zod";

import { HermesApiError } from "./api";
import type { HermesHub } from "./hub";
import { assertProfileName } from "./profile-name";

// What tells the owner why the server misbehaves, all read from Hermes: its logs (`/api/logs`), the
// problems it finds in a Bot's settings (`/api/config/issues`) and its supply-chain audit
// (`hermes security audit`, run by `POST /api/ops/security-audit`).

/**
 * The logs Hermes keeps about a server's work: each turn, the errors alone, the gateway, the
 * connections' output and Hermes's updates. The update log is the whole server's whichever Bot is
 * asked.
 */
export const HERMES_LOGS = ["agent", "errors", "gateway", "mcp", "update"] as const;
export type HermesLog = (typeof HERMES_LOGS)[number];

/** The lowest level a log line is shown at; Hermes's own order, from INFO to ERROR. */
export type LogLevel = "info" | "warning" | "error";

/** The newest lines a log read shows; Hermes reads at most 500. */
const LOG_LINES = 300;

const logSchema = z.object({ lines: z.array(z.string()) });

/**
 * The newest lines of one of a Bot's logs, oldest first: at `level` or above and holding `search`
 * (case ignored) when given. A traceback's lines follow the line they belong to.
 */
export async function readLog(
  hub: HermesHub,
  read: { log: HermesLog; profile: string; level?: LogLevel; search?: string },
): Promise<string[]> {
  const { lines } = await hub.api.request("GET", "/api/logs", {
    query: {
      file: read.log,
      lines: LOG_LINES,
      profile: read.profile,
      ...(read.level ? { level: read.level.toUpperCase() } : {}),
      ...(read.search ? { search: read.search } : {}),
    },
    schema: logSchema,
  });
  return lines.map((line) => line.replace(/\r?\n$/, ""));
}

const issuesSchema = z.object({
  issues: z.array(
    z.object({
      severity: z.enum(["error", "warning"]),
      message: z.string(),
      hint: z.string().nullish(),
    }),
  ),
});

/** A problem Hermes finds in a Bot's settings file, in Hermes's words, with its hint to fix it. */
export interface ConfigIssue {
  severity: "error" | "warning";
  message: string;
  hint: string | null;
}

/** What Hermes finds wrong in the Bot's settings file; Hermes ignores such a part at start. */
export async function readConfigIssues(hub: HermesHub, profile: string): Promise<ConfigIssue[]> {
  const { issues } = await hub.api.request("GET", "/api/config/issues", {
    query: { profile },
    schema: issuesSchema,
  });
  return issues.map((issue) => ({
    severity: issue.severity,
    message: issue.message,
    hint: issue.hint?.trim() || null,
  }));
}

const rawConfigSchema = z.object({ yaml: z.string() });
const modelRuntimeSchema = z.object({ model: z.object({ openai_runtime: z.string() }) });
const modelSectionSchema = z.object({ model: z.record(z.string(), z.unknown()) });
const CODEX_RUNTIME = "codex_app_server";

/** The Bot's settings file as data; null when it does not read, which Hermes reports itself. */
async function settingsFile(hub: HermesHub, profile: string): Promise<unknown> {
  assertProfileName(profile);
  const file = await hub.api
    .request("GET", "/api/config/raw", { query: { profile }, schema: rawConfigSchema })
    .catch((error: unknown) => {
      // Hermes keeps these settings somewhere else than in a file.
      if (error instanceof HermesApiError && error.status === 409) return { yaml: "" };
      throw error;
    });
  try {
    return parseYaml(file.yaml);
  } catch {
    return null;
  }
}

/**
 * One value of the Bot's model section, read from the file itself: `GET /api/config` keeps only the
 * model of that section. Null when it has none.
 */
export async function modelSetting(
  hub: HermesHub,
  profile: string,
  key: string,
): Promise<string | number | boolean | null> {
  const model = modelSectionSchema.safeParse(await settingsFile(hub, profile)).data?.model;
  return z.union([z.string(), z.number(), z.boolean()]).safeParse(model?.[key]).data ?? null;
}

/**
 * Whether the Bot's settings hand its turns on OpenAI models to Codex's app server
 * (`model.openai_runtime`), where the model gets none of a plugin's tools and no text a plugin adds
 * to a turn.
 */
export async function runsInCodex(hub: HermesHub, profile: string): Promise<boolean> {
  const found = modelRuntimeSchema.safeParse(await settingsFile(hub, profile));
  return found.success && found.data.model.openai_runtime.trim().toLowerCase() === CODEX_RUNTIME;
}

/** Gives the Bot's turns on OpenAI models back to Hermes, from its next reply on. */
export async function leaveCodex(hub: HermesHub, profile: string): Promise<void> {
  // A model section that is a bare name holds no runtime, and this write would replace it.
  if (!(await runsInCodex(hub, profile))) return;
  await hub.api.request("PUT", "/api/config", {
    profile,
    body: { config: { model: { openai_runtime: "auto" } } },
    schema: z.object({ ok: z.literal(true) }),
  });
}

/** How serious a known vulnerability is, as the vulnerability database grades it. */
export type AuditSeverity = "critical" | "high" | "moderate" | "low" | "unknown";

/** A known vulnerability in one of the packages Hermes runs on. */
export interface AuditFinding {
  severity: AuditSeverity;
  package: string;
  version: string;
  /** The vulnerability's id in the database, such as `GHSA-…` or `PYSEC-…`. */
  id: string;
  /** Where the package comes from: Hermes's own environment, a plugin or a connection. */
  source: string;
  summary: string | null;
  fixedIn: string[];
}

/** The last audit: none yet, running, its findings, or Hermes's own words when it failed. */
export type SecurityAudit =
  | { state: "never" }
  | { state: "running"; at: number | null }
  | { state: "done"; at: number | null; components: number; findings: AuditFinding[] }
  | { state: "failed"; at: number | null; output: string[] };

const AUDIT_ACTION = "security-audit";

/**
 * Starts Hermes's audit of the packages it runs on, its plugins and the main Bot's connections:
 * their names and versions go to OSV.dev, the public vulnerability database, and nothing else
 * leaves.
 */
export async function startSecurityAudit(hub: HermesHub): Promise<void> {
  await hub.api.request("POST", `/api/ops/${AUDIT_ACTION}`, { schema: z.unknown() });
}

const actionSchema = z.object({
  running: z.boolean().nullish(),
  exit_code: z.number().nullish(),
  lines: z.array(z.string()).nullish(),
});

/** The last audit Hermes ran, read from its action log. */
export async function readSecurityAudit(hub: HermesHub): Promise<SecurityAudit> {
  const status = await hub.api.request("GET", `/api/actions/${AUDIT_ACTION}/status`, {
    query: { lines: 2000 },
    schema: actionSchema,
  });
  return auditOf(status.lines ?? [], status.running === true, status.exit_code ?? null);
}

const STARTED = /^=== security-audit started (\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})\b.*===$/;
const NONE_FOUND = /^No known vulnerabilities found across (\d+) component/;
const NOTHING_TO_CHECK = /^No components discovered/;
const FOUND = /^Found (\d+) known vulnerability finding\(s\) across (\d+) component/;
const SOURCE = /^\[(.+)\]$/;
const FINDING = /^ {2}([A-Z]+)\s+(\S+)==(\S+)\s+(\S+)$/;
const FIXED_IN = /^ {11}fixed in: (.+)$/;
const SUMMARY = /^ {11}(\S.*)$/;

const SEVERITIES: Record<string, AuditSeverity> = {
  CRITICAL: "critical",
  HIGH: "high",
  MODERATE: "moderate",
  MEDIUM: "moderate",
  LOW: "low",
};

/**
 * The audit in an action log's lines: the last run, the one after the last start line. Hermes
 * prints its findings for people, so a run whose words do not read as its known shape is shown as
 * it printed them rather than half read.
 */
export function auditOf(log: string[], running: boolean, exitCode: number | null): SecurityAudit {
  const lines = log.map((line) => line.replace(/\r?\n$/, ""));
  const start = lines.findLastIndex((line) => STARTED.test(line));
  if (start < 0) return running ? { state: "running", at: null } : { state: "never" };
  const [, day, time] = STARTED.exec(lines[start] ?? "") ?? [];
  // Hermes stamps the run in the local time of its machine, which is this server's.
  const at = day && time ? new Date(`${day}T${time}`).getTime() : null;
  if (running) return { state: "running", at };
  const section = lines.slice(start + 1).filter((line) => line.trim() !== "");
  const failed = { state: "failed", at, output: section } as const;
  if (exitCode !== null && exitCode > 1) return failed;
  const [first = "", ...rest] = section;
  const none = NONE_FOUND.exec(first);
  if (none) return { state: "done", at, components: Number(none[1]), findings: [] };
  if (NOTHING_TO_CHECK.test(first)) return { state: "done", at, components: 0, findings: [] };
  const found = FOUND.exec(first);
  if (!found) return failed;
  const findings: AuditFinding[] = [];
  let source: string | null = null;
  for (const line of rest) {
    const finding = FINDING.exec(line);
    const last = findings.at(-1);
    if (SOURCE.test(line)) source = SOURCE.exec(line)?.[1] ?? null;
    else if (finding && source)
      findings.push({
        severity: SEVERITIES[finding[1] ?? ""] ?? "unknown",
        package: finding[2] ?? "",
        version: finding[3] ?? "",
        id: finding[4] ?? "",
        source,
        summary: null,
        fixedIn: [],
      });
    else if (last && FIXED_IN.test(line))
      last.fixedIn = (FIXED_IN.exec(line)?.[1] ?? "").split(",").map((each) => each.trim());
    else if (last && SUMMARY.test(line) && last.summary === null)
      last.summary = SUMMARY.exec(line)?.[1] ?? null;
    else return failed;
  }
  return findings.length === Number(found[1])
    ? { state: "done", at, components: Number(found[2]), findings }
    : failed;
}
