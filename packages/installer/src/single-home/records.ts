import type { SQLOutputValue } from "node:sqlite";

import { newBotId } from "@novogent/db/binding-schema";
import { PROFILE_NAME } from "@novogent/hermes";
import { z } from "zod";

import { type Origin, uncertain } from "./identity";

type Row = Record<string, SQLOutputValue>;
const snapshot = z.record(z.string(), z.unknown());

/**
 * The Bot of a name no profile has. Its records keep an owner of their own, which the company's
 * registry holds as retired, so a later Bot of the same name never gets them.
 */
function deletedBot(origin: Origin, name: string, at: number | null): string {
  const known = origin.retired.get(name);
  if (known) {
    if (at !== null) known.since = Math.min(known.since, at);
    return known.botId;
  }
  const bot = {
    botId: newBotId(),
    since: at ?? Date.now(),
    folder: origin.entries.get(name) ?? null,
  };
  origin.retired.set(name, bot);
  return bot.botId;
}

/** Only typed reference positions change. User text, tool arguments and Hermes session IDs stay verbatim. */
export function translateRecord(table: string, row: Row, origin: Origin): Row {
  const at = row.created_at ?? row.at ?? row.updated_at;
  const record = `${table} ${String(row.id ?? row.card_id ?? row.bot_id ?? "")}`.trim();
  const refuse = (): never => uncertain("record", record);
  const text = (value: unknown) => (typeof value === "string" ? value : refuse());
  function bot(value: unknown, time: unknown = at) {
    const name = text(value);
    const when = time == null ? null : typeof time === "number" ? time : refuse();
    if (!PROFILE_NAME.test(name)) return refuse();
    const found = origin.profiles.get(name);
    if (!found) return deletedBot(origin, name, when);
    if (when !== null && when < found.since) uncertain("older", `${record} (${name})`);
    return found.botId;
  }
  function member(value: unknown): string {
    const key = text(value);
    if (key.startsWith("bot:")) return `bot:${bot(key.slice(4))}`;
    if (key.startsWith("person:")) return key;
    return refuse();
  }
  function scope(value: unknown) {
    const key = text(value);
    if (key.startsWith("team:")) return `team:${member(key.slice(5))}`;
    return key.startsWith("bot:") ? member(key) : key;
  }
  function file(value: unknown) {
    const path = text(value);
    if (!path.startsWith("bots/")) return path;
    const [, profile, ...parts] = path.split("/");
    // A folder a person made there is no Bot's.
    if (!parts.length || !PROFILE_NAME.test(profile ?? "")) return path;
    if (!origin.profiles.has(profile!) && !origin.entries.has(profile!)) return path;
    return ["bots", bot(profile), ...parts].join("/");
  }
  const next = { ...row };
  if (row.bot_id != null) {
    if (table === "budget_reading") {
      const reading = z.object({ at: z.number().int().positive() });
      for (const field of ["baseline", "latest"])
        bot(row.bot_id, reading.parse(JSON.parse(text(row[field]))).at);
    }
    next.bot_id = bot(row.bot_id);
  }
  if (row.actor_kind === "bot") next.actor_id = bot(row.actor_id);
  if (row.settled_by_kind === "bot") next.settled_by = bot(row.settled_by, row.settled_at);
  if (row.source_file != null) next.source_file = file(row.source_file);
  switch (table) {
    case "org_member":
      next.id = member(row.id);
      if (row.reports_to != null) next.reports_to = member(row.reports_to);
      break;
    case "budget_rule":
      next.id = scope(row.id);
      if (row.team != null) next.team = member(row.team);
      break;
    case "budget_event":
      next.rule_id = scope(row.rule_id);
      break;
    case "operating_policy":
      if (row.review_bot != null) next.review_bot = bot(row.review_bot);
      break;
    case "work_link":
      next.assignee = bot(row.assignee);
      next.assigned_by = bot(row.assigned_by);
      break;
    case "file_restore":
      next.file = file(row.file);
      break;
    case "memory_service":
      if (row.memory_bot != null) next.memory_bot = bot(row.memory_bot);
      break;
    case "audit_entry": {
      const id = text(row.subject_id);
      switch (row.subject) {
        case "budget":
          next.subject_id = scope(id);
          break;
        case "member":
        case "handover":
          next.subject_id = member(id);
          break;
        case "instructions":
          next.subject_id = bot(id);
          break;
        case "hermesSetting":
        case "skill": {
          const split = id.indexOf(":");
          if (split < 0 || (split === 0 && row.subject !== "skill")) refuse();
          if (split > 0) next.subject_id = bot(id.slice(0, split)) + id.slice(split);
          break;
        }
        case "memory": {
          const cut = id.indexOf("|");
          if (cut < 1) refuse();
          next.subject_id = scope(id.slice(0, cut)) + id.slice(cut);
          break;
        }
        case "project":
        case "goal":
        case "view":
        case "owner":
        case "policy":
          break;
        default:
          refuse();
      }
      for (const key of ["before", "after"]) {
        if (
          row[key] == null ||
          !["member", "handover", "policy", "goal", "skill"].includes(text(row.subject))
        )
          continue;
        const obj = snapshot.parse(JSON.parse(text(row[key])));
        if (row.subject === "member" && obj.reportsTo != null)
          obj.reportsTo = member(obj.reportsTo);
        if (row.subject === "handover") {
          obj.from = member(obj.from);
          obj.to = member(obj.to);
        }
        if (row.subject === "policy" && obj.reviewBot != null) obj.reviewBot = bot(obj.reviewBot);
        if (row.subject === "goal" && obj.sourceFile != null) obj.sourceFile = file(obj.sourceFile);
        if (row.subject === "skill" && obj.uses != null)
          obj.uses = Object.fromEntries(
            Object.entries(snapshot.parse(obj.uses)).map(([name, value]) => [bot(name), value]),
          );
        next[key] = JSON.stringify(obj);
      }
    }
  }
  return next;
}
