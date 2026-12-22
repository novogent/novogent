import type { BotWeek } from "@novogent/api/schemas/bots";

import { addDays, dayKey, dayStart } from "../reader-clock.ts";

/** Kinds of work a person would name, for the "Most used" chips (`botPage.kinds.<kind>`). */
export const TOOL_KINDS = [
  "web",
  "browser",
  "commands",
  "files",
  "code",
  "helpers",
  "memory",
  "skills",
  "plans",
  "images",
  "voice",
  "messages",
  "routines",
  "pastChats",
  "board",
] as const;
export type ToolKind = (typeof TOOL_KINDS)[number];

const KIND_RULES: readonly [RegExp, ToolKind][] = [
  [/^(web_|x_search)/, "web"],
  [/^browser_/, "browser"],
  [/^(terminal|process|shell)/, "commands"],
  [/^(read_file|write_file|patch|search_files|file_)/, "files"],
  [/^execute_code/, "code"],
  [/^(delegate_task|subagent)/, "helpers"],
  [/^memory/, "memory"],
  [/^skill/, "skills"],
  [/^todo/, "plans"],
  [/^(vision_|video_|image_)/, "images"],
  [/^(text_to_speech|speech_|transcri)/, "voice"],
  [/^(send_message|message_agent|discord|telegram|slack|whatsapp)/, "messages"],
  [/^cronjob/, "routines"],
  [/^session_search/, "pastChats"],
  [/^kanban/, "board"],
];

/** The kind of work a Hermes tool does, or null for tools a person would not count (questions). */
export function toolKind(tool: string): ToolKind | null {
  return KIND_RULES.find(([rule]) => rule.test(tool))?.[1] ?? null;
}

export interface WeekDay {
  /** The date on the reader's clock, "2026-11-28". */
  key: string;
  /** Noon of that day, to name it by. */
  at: number;
  messages: number;
}

export interface WeekSummary {
  /** The last seven days, oldest first, ending today. */
  days: WeekDay[];
  messages: number;
  /** Spent this calendar month; `estimated` when Hermes has only its own sums. Null when nothing. */
  month: { amount: number; estimated: boolean } | null;
  /** The three kinds of work the Bot did most this week. */
  kinds: { kind: ToolKind; count: number }[];
}

/**
 * The week at a glance, or null when the person and the Bot did nothing in it. Its days are the
 * reader's; the month is `costZone`'s, the server's, by whose dates Hermes counts costs.
 */
export function summarizeWeek(
  raw: BotWeek,
  now: number = Date.now(),
  costZone?: string,
): WeekSummary | null {
  const today = dayKey(now);
  const days: WeekDay[] = [];
  for (let back = 6; back >= 0; back -= 1) {
    const key = addDays(today, -back);
    days.push({ key, at: dayStart(key, undefined, 12), messages: 0 });
  }
  const index = new Map(days.map((day) => [day.key, day]));
  for (const at of raw.messages) {
    const day = index.get(dayKey(new Date(at).getTime()));
    if (day) day.messages += 1;
  }
  const messages = days.reduce((sum, day) => sum + day.messages, 0);

  const counts = new Map<ToolKind, number>();
  for (const tool of raw.tools) {
    const kind = toolKind(tool.name);
    if (kind && tool.count > 0) counts.set(kind, (counts.get(kind) ?? 0) + tool.count);
  }
  const kinds = [...counts]
    .map(([kind, count]) => ({ kind, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);
  if (!messages && !kinds.length) return null;

  const monthStart = `${dayKey(now, costZone).slice(0, 7)}-01`;
  let actual = 0;
  let estimated = 0;
  for (const row of raw.costs) {
    if (row.day < monthStart) continue;
    actual += row.actual;
    estimated += row.estimated;
  }
  // A bill the service reported beats Hermes's own estimate.
  const amount = actual > 0 ? actual : estimated;
  const month = amount >= 0.005 ? { amount, estimated: actual <= 0 } : null;

  return { days, messages, month, kinds };
}

/** The busiest day of the week, the latest of equals. */
export function busiestDay(days: readonly WeekDay[]): WeekDay | undefined {
  return days.reduce<WeekDay | undefined>(
    (best, day) => (!best || day.messages >= best.messages ? day : best),
    undefined,
  );
}
