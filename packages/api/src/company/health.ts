import type { Actor } from "@novogent/db/audit";

import type { ConfigIssues } from "../schemas/health";
import { runHealthAction } from "./ability-dispatch";
import { recordSettingRepair } from "./audit";
import { activeBinding, BindingError } from "./bindings";
import type { HealthAction } from "./health-actions";
import { botIdOf, verifyTargets } from "./identity";
import { selectedHome, type CompanySource } from "./installations";

async function defaultBot(source: CompanySource, home: string) {
  const target = await selectedHome(source, home);
  return target.kind === "remote" ? target.bot.botId : botIdOf(target.hub, "default");
}

export async function serverStatus(source: CompanySource, home = "primary", signal?: AbortSignal) {
  const id = await defaultBot(source, home);
  const reply = await runHealthAction(source, id, { op: "server" }, signal);
  if (reply.op !== "server") throw new BindingError("mismatch");
  return reply.value;
}

export async function securityAudit(
  source: CompanySource,
  op: "securityAudit" | "runSecurityAudit",
  home = "primary",
  signal?: AbortSignal,
) {
  const id = await defaultBot(source, home);
  const reply = await runHealthAction(source, id, { op }, signal);
  if (reply.op !== "securityAudit" && reply.op !== "runSecurityAudit")
    throw new BindingError("mismatch");
  return reply.value;
}

export async function botLog(
  source: CompanySource,
  botId: string,
  log: Omit<Extract<HealthAction, { op: "serverLog" }>, "op">,
  signal?: AbortSignal,
) {
  const reply = await runHealthAction(source, botId, { op: "serverLog", ...log }, signal);
  if (reply.op !== "serverLog") throw new BindingError("mismatch");
  return { lines: reply.value };
}

async function currentBots(source: CompanySource, home: string) {
  const target = await selectedHome(source, home);
  if (target.kind === "local") return verifyTargets(target.hub);
  const roster = await source.installations?.remoteRoster(home);
  if (!roster || roster.home !== target.home) throw new BindingError("changed");
  return roster.bots;
}

/** Attribute each problem on the company server, using only live bindings from this home. */
export async function settingsProblems(
  source: CompanySource,
  home = "primary",
  signal?: AbortSignal,
): Promise<ConfigIssues> {
  const bots = await currentBots(source, home);
  const reports = await Promise.all(
    bots.map(async ({ botId }) => {
      const reply = await runHealthAction(source, botId, { op: "configIssues" }, signal);
      if (reply.op !== "configIssues") throw new BindingError("mismatch");
      return { botId, ...reply.value };
    }),
  );
  return {
    inCodex: reports.flatMap(({ botId, inCodex }) => (inCodex ? [botId] : [])),
    issues: reports.flatMap(({ botId, issues }) => issues.map((issue) => ({ botId, ...issue }))),
  };
}

/** Does the one certain repair of a problem and records it, so the change log can take it back. */
export async function fixProblem(
  source: CompanySource,
  actor: Actor,
  { botId, id }: { botId: string; id: string },
  signal?: AbortSignal,
): Promise<{ entry: string | null; left: ConfigIssues }> {
  const binding = await activeBinding(source.db, botId);
  const reply = await runHealthAction(source, botId, { op: "fixProblem", id }, signal);
  if (reply.op !== "fixProblem") throw new BindingError("mismatch");
  const entry = reply.value && (await recordSettingRepair(source.db, actor, botId, reply.value));
  const home = binding.primary ? "primary" : binding.installationId;
  return { entry, left: await settingsProblems(source, home, signal) };
}

export async function leaveCodex(source: CompanySource, botId: string, signal?: AbortSignal) {
  const binding = await activeBinding(source.db, botId);
  await runHealthAction(source, botId, { op: "leaveCodex" }, signal);
  return settingsProblems(source, binding.primary ? "primary" : binding.installationId, signal);
}
