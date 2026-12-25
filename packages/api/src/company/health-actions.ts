import { createHash } from "node:crypto";
import { stat } from "node:fs/promises";
import { hostname } from "node:os";
import { isAbsolute } from "node:path";
import {
  accounts,
  HermesApiError,
  hermesHealth,
  hermesStatus,
  memoryModel,
  signInEnds,
  templates,
  type HermesHub,
} from "@novogent/hermes";
import { z } from "zod";

import { profileNameSchema } from "../schemas/bots";
import {
  securityAuditSchema,
  serverLogInputSchema,
  settingProblemSchema,
  type SecurityAudit,
} from "../schemas/health";
import { settingValueSchema } from "../schemas/hermes-settings";
import { serverStatusSchema, type ServerStatus } from "../schemas/settings";
import { BindingError } from "./bindings";
import { repairProblem, settingProblems, shownProblem } from "./setting-problems";

const accountPart = z.string().min(1).max(256);
/** The service and model a Bot's own turns run on, and the services that step in when it fails. */
const botAccountSchema = z.strictObject({
  service: z.string(),
  aliases: z.array(z.string()),
  name: z.string(),
  model: z.string().nullable(),
  signInExpired: z.boolean(),
  backups: z.array(z.strictObject({ service: z.string(), model: z.string() })),
});
export type BotAccount = z.infer<typeof botAccountSchema>;

/** The binding supplies the profile. A companion never reads the company server's service log. */
export const healthAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("resources") }),
  z.strictObject({ op: z.literal("server") }),
  z.strictObject({ op: z.literal("configIssues") }),
  z.strictObject({ op: z.literal("fixProblem"), id: settingProblemSchema.shape.id }),
  z.strictObject({ op: z.literal("leaveCodex") }),
  serverLogInputSchema.options[1].omit({ botId: true }).extend({ op: z.literal("serverLog") }),
  z.strictObject({ op: z.literal("securityAudit") }),
  z.strictObject({ op: z.literal("runSecurityAudit") }),
  z.strictObject({ op: z.literal("account") }),
  z.strictObject({ op: z.literal("signInEnds"), services: z.array(accountPart).max(100) }),
  z.strictObject({ op: z.literal("tryAccount"), service: accountPart, model: accountPart }),
]);
export type HealthAction = z.infer<typeof healthAction>;

const issue = settingProblemSchema.strict();
const { background, apps, memory, disk } = serverStatusSchema.shape;
const status = serverStatusSchema.strict().extend({
  background: background.strict(),
  apps: apps.unwrap().strict().nullable(),
  memory: memory.strict(),
  disk: disk.strict(),
});

export const healthResult = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("resources"),
    value: z.array(z.string().regex(/^[a-f0-9]{64}$/)).length(4),
  }),
  z.strictObject({ op: z.literal("server"), value: status }),
  z.strictObject({
    op: z.literal("configIssues"),
    value: z.strictObject({ inCodex: z.boolean(), issues: z.array(issue) }),
  }),
  z.strictObject({
    op: z.literal("fixProblem"),
    /** Null when Hermes no longer finds the problem, or no repair of it is certain. */
    value: z
      .strictObject({
        key: z.string(),
        before: settingValueSchema,
        after: settingValueSchema,
        changed: z.boolean(),
      })
      .nullable(),
  }),
  z.strictObject({
    op: z.literal("signInEnds"),
    value: z.array(
      z.strictObject({ service: z.string(), name: z.string(), endsAt: z.number().int() }),
    ),
  }),
  z.strictObject({ op: z.literal("leaveCodex"), value: z.literal(true) }),
  z.strictObject({ op: z.literal("serverLog"), value: z.array(z.string()) }),
  z.strictObject({ op: z.literal("securityAudit"), value: securityAuditSchema }),
  z.strictObject({ op: z.literal("runSecurityAudit"), value: securityAuditSchema }),
  z.strictObject({ op: z.literal("account"), value: botAccountSchema }),
  z.strictObject({
    op: z.literal("tryAccount"),
    value: z.enum(["works", "busy", "refused", "unknown"]),
  }),
]);
export type HealthResult = z.infer<typeof healthResult>;

// Drop the whole diagnostic when a value may be quoted, truncated or followed by more credentials.
const credentials = [
  templates.PRIVATE_KEY,
  /(?:api[-_ ]?key|token|password|passwd|passphrase|secret|credentials?|authorization|cookie|signature|ticket|private[-_ ]?key|session[-_ ]?id|auth|[?&](?:key|sig|code))["']?\s*[:=]/i,
  /\b(?:bearer|basic|digest)\s+\S|--(?:password|token|secret|api-key)\s+|:\/\/[^\s/]+@/i,
  /\b(?:sk-|gh[pousr]_|github_pat_|xox[baprs]-|AKIA|AIza|eyJ)[\w.-]{8,}/,
];
const diagnostic = (text: string) =>
  credentials.some((pattern) => pattern.test(text)) ? "[redacted]" : text;

export function diagnosticLines(lines: string[]) {
  // A tail can start or end inside a key block.
  if (lines.some((line) => templates.PRIVATE_KEY.test(line))) return ["[redacted]"];
  return lines.map(diagnostic);
}

function auditReport(audit: SecurityAudit): SecurityAudit {
  if (audit.state === "failed") return { ...audit, output: diagnosticLines(audit.output) };
  if (audit.state !== "done") return audit;
  return {
    ...audit,
    findings: audit.findings.map((item) => ({
      severity: item.severity,
      package: diagnostic(item.package),
      version: diagnostic(item.version),
      id: diagnostic(item.id),
      source: diagnostic(item.source),
      summary: item.summary === null ? null : diagnostic(item.summary),
      fixedIn: item.fixedIn.map(diagnostic),
    })),
  };
}

const health = (status: string | null | undefined): ServerStatus["storage"] =>
  status === "ok" ? "ok" : status ? "degraded" : "unknown";

function toServerStatus(found: hermesStatus.HermesStatus): ServerStatus {
  const platforms = found.components?.platforms;
  return {
    hermesVersion: diagnostic(found.version),
    healthy: found.overall === "ok",
    background: { running: found.gateway_running },
    storage: health(found.components?.storage?.status),
    apps:
      platforms && (platforms.configured ?? 0) > 0
        ? { configured: platforms.configured ?? 0, connected: platforms.connected ?? 0 }
        : null,
    memory: {
      pressure: found.memory?.pressure ?? "unknown",
      freeMb: found.memory?.system_available_mb ?? null,
      totalMb: found.memory?.system_total_mb ?? null,
    },
    disk: {
      pressure: found.disk?.pressure ?? "unknown",
      freeMb: found.disk?.free_mb ?? null,
      totalMb: found.disk?.total_mb ?? null,
    },
    dataFolder: found.hermes_home == null ? null : diagnostic(found.hermes_home),
  };
}

/** Compare physical resources without handing another host the executable or data paths. */
export async function maintenanceResources(install: HermesHub["install"]) {
  const { bin, agentDir, home, lockDir } = install;
  return Promise.all(
    [bin, agentDir, home, lockDir].map(async (path) => {
      if (!path || !isAbsolute(path)) throw new BindingError("unreachable");
      const info = await stat(path, { bigint: true });
      if (!info.ino) throw new BindingError("unreachable");
      return createHash("sha256")
        .update(JSON.stringify([hostname(), String(info.dev), String(info.ino)]))
        .digest("hex");
    }),
  );
}

/** The answers with which a service says that this account or model will not do. */
const REFUSALS = new Set([401, 402, 403, 404, 409]);
/** Room for a model that thinks first: some services refuse a call whose thinking does not fit. */
const TRY_TOKENS = 512;

/** One tiny call on the account; no backup takes over, so its answer is the account's own. */
async function tryAccount(hub: HermesHub, service: string, model: string) {
  try {
    await memoryModel.chat(
      hub.api,
      { service, model },
      {
        messages: [{ role: "user", content: "Answer with the word yes." }],
        max_tokens: TRY_TOKENS,
      },
    );
    return "works" as const;
  } catch (error) {
    if (!(error instanceof HermesApiError)) return "unknown" as const;
    if (error.status === 429) return "busy" as const;
    return REFUSALS.has(error.status) ? ("refused" as const) : ("unknown" as const);
  }
}

async function applyHealth(
  hub: HermesHub,
  profile: string,
  action: HealthAction,
): Promise<HealthResult> {
  const { op } = action;
  switch (op) {
    case "resources":
      return { op, value: await maintenanceResources(hub.install) };
    case "server":
      return { op, value: toServerStatus(await hermesStatus.readStatus(hub)) };
    case "configIssues": {
      const [issues, inCodex] = await Promise.all([
        settingProblems(hub, profile, diagnostic),
        hermesHealth.runsInCodex(hub, profile),
      ]);
      return { op, value: { inCodex, issues: issues.map(shownProblem) } };
    }
    case "fixProblem": {
      const change = await repairProblem(hub, profile, action.id, diagnostic);
      return {
        op,
        value: change && {
          ...change,
          // A section's defaults are no single value.
          after: settingValueSchema.safeParse(change.after).data ?? null,
          before: settingValueSchema.parse(change.before),
        },
      };
    }
    case "leaveCodex":
      await hermesHealth.leaveCodex(hub, profile);
      return { op, value: true };
    case "serverLog": {
      const lines = await hermesHealth.readLog(hub, {
        log: action.source,
        profile,
        ...(action.level === "all" ? {} : { level: action.level }),
        ...(action.search ? { search: action.search } : {}),
      });
      return { op, value: diagnosticLines(lines) };
    }
    case "securityAudit":
    case "runSecurityAudit": {
      let audit = await hermesHealth.readSecurityAudit(hub);
      if (op === "runSecurityAudit" && audit.state !== "running") {
        await hermesHealth.startSecurityAudit(hub);
        audit = await hermesHealth.readSecurityAudit(hub);
      }
      return { op, value: auditReport(audit) };
    }
    case "account":
      return { op, value: await accounts.botAccount(hub, profile) };
    case "signInEnds":
      return { op, value: await signInEnds.readSignInEnds(hub, action.services) };
    case "tryAccount":
      return { op, value: await tryAccount(hub, action.service, action.model) };
  }
}

export async function executeHealth(
  hub: HermesHub,
  profile: string,
  action: HealthAction,
): Promise<HealthResult> {
  const parsed = healthAction.safeParse(action);
  if (!parsed.success || !profileNameSchema.safeParse(profile).success)
    throw new BindingError("mismatch");
  const { op } = parsed.data;
  if (
    (op === "resources" ||
      op === "server" ||
      op === "securityAudit" ||
      op === "runSecurityAudit") &&
    profile !== "default"
  )
    throw new BindingError("mismatch");
  try {
    return healthResult.parse(await applyHealth(hub, profile, parsed.data));
  } catch {
    // A dashboard error may include a log line or part of the unfiltered settings.
    throw new BindingError("unreachable");
  }
}
