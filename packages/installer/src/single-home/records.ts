import type { SQLOutputValue } from "node:sqlite";

import { z } from "zod";

import { type Origin, uncertain } from "./identity";

type Row = Record<string, SQLOutputValue>;
const snapshot = z.record(z.string(), z.unknown());

const text = (value: unknown) => (typeof value === "string" ? value : uncertain());

/** Only typed reference positions change. User text, tool arguments and Hermes session IDs stay verbatim. */
export function translateRecord(table: string, row: Row, origin: Origin): Row {
  const at = row.created_at ?? row.at ?? row.updated_at;
  function bot(value: unknown, time: unknown = at) {
    const found = origin.profiles.get(text(value));
    if (!found || (time != null && (typeof time !== "number" || time < found.since))) uncertain();
    return found.botId;
  }
  function member(value: unknown): string {
    const key = text(value);
    if (key.startsWith("bot:")) return `bot:${bot(key.slice(4))}`;
    if (key.startsWith("person:")) return key;
    return uncertain();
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
    if (!parts.length) uncertain();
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
          if (split < 0 || (split === 0 && row.subject !== "skill")) uncertain();
          if (split > 0) next.subject_id = bot(id.slice(0, split)) + id.slice(split);
          break;
        }
        case "memory": {
          const cut = id.indexOf("|");
          if (cut < 1) uncertain();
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
          uncertain();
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
