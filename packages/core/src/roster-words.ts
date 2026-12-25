import type { Bot } from "@novogent/api/schemas/bots";
import type { RosterActivity, RosterWork } from "@novogent/api/schemas/roster";

import { toolKind, type ToolKind } from "./bots/week.ts";
import { foldText } from "./chat/find.ts";
import { untilTime } from "./chat/times.ts";
import { dateFormat } from "./reader-clock.ts";
import { relativeTime, type AskNeed, type RosterSubtitle } from "./roster.ts";

/** The strings a roster is written with, all in the `roster` and `bots` groups. */
export type RosterKey =
  | "bots.mainBot"
  | `roster.app.${"telegram" | "whatsapp"}`
  | "roster.detail"
  | `roster.doing.${ToolKind}`
  | `roster.line.${"carriesOn" | "empty" | "failed" | "helpers" | "thinking" | "unreachable" | "working" | "writing"}`
  | `roster.machine.${"never" | "primary" | "seen" | "unnamed"}`
  | `roster.machine.${NonNullable<Bot["machine"]>["state"]}`
  | `roster.need.${AskNeed["kind"]}`
  | `roster.time.${"hours" | "minutes" | "now" | "yesterday"}`
  | `roster.work.${"chat" | "chatOn" | "group" | "groupNamed" | "routine" | "routineNamed" | "task" | "taskNamed" | "topic" | "topicNamed" | "topicWaits" | "topicWaitsNamed"}`;

/** Looks a roster string up in the person's language, filling its `{{values}}`. */
export type RosterTranslate = (key: RosterKey, values?: Record<string, string | number>) => string;

export type RosterWords = ReturnType<typeof rosterWords>;

/** The roster's words in one language: times, live lines and what a Bot needs. */
export function rosterWords(t: RosterTranslate, language: string) {
  const weekday = dateFormat(language, { weekday: "long" });
  const day = dateFormat(language, { day: "numeric", month: "short" });
  const dayYear = dateFormat(language, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  const time = (at: number, now: number): string => {
    const when = relativeTime(at, now);
    switch (when.unit) {
      case "now":
        return t("roster.time.now");
      case "minutes":
        return t("roster.time.minutes", { count: when.count });
      case "hours":
        return t("roster.time.hours", { count: when.count });
      case "yesterday":
        return t("roster.time.yesterday");
      case "weekday":
        return weekday.format(when.at);
      case "date":
        return (when.withYear ? dayYear : day).format(when.at);
    }
  };

  const need = (asked: AskNeed): string => {
    const what = t(`roster.need.${asked.kind}`);
    return asked.detail ? t("roster.detail", { need: what, detail: asked.detail }) : what;
  };

  const activity = (doing: RosterActivity): string => {
    switch (doing.kind) {
      case "thinking":
        return t("roster.line.thinking");
      case "writing":
        return t("roster.line.writing");
      case "helpers":
        return t("roster.line.helpers", { count: doing.count });
      case "step": {
        const kind = toolKind(doing.tool);
        if (kind) return t(`roster.doing.${kind}`);
        return doing.label ?? t("roster.line.working");
      }
    }
  };

  /** A piece of work outside the Bot Chat; a group's name comes from the caller, who knows the groups. */
  const work = (doing: RosterWork, groupName?: string | null): string => {
    switch (doing.kind) {
      case "routine":
        return doing.title
          ? t("roster.work.routineNamed", { title: doing.title })
          : t("roster.work.routine");
      case "task":
        return doing.title
          ? t("roster.work.taskNamed", { title: doing.title })
          : t("roster.work.task");
      case "group":
        return groupName
          ? t("roster.work.groupNamed", { title: groupName })
          : t("roster.work.group");
      case "chat":
        if (doing.topic !== undefined) {
          const key = doing.waiting ? "topicWaits" : "topic";
          return doing.title
            ? t(`roster.work.${key}Named`, { title: doing.title })
            : t(`roster.work.${key}`);
        }
        return doing.source === "telegram" || doing.source === "whatsapp"
          ? t("roster.work.chatOn", { app: t(`roster.app.${doing.source}`) })
          : t("roster.work.chat");
    }
  };

  const subtitle = (line: RosterSubtitle): string => {
    switch (line.kind) {
      case "activity":
        return activity(line.activity);
      case "elsewhere":
        return work(line.work);
      case "ask":
        return need(line.need);
      case "message":
      case "role":
        return line.text;
      case "main":
        return t("bots.mainBot");
      case "empty":
        return t("roster.line.empty");
      case "carriesOn":
        return t("roster.line.carriesOn", { time: untilTime(line.at, Date.now(), language) });
      case "failed":
        return t("roster.line.failed");
      case "unreachable":
        return t("roster.line.unreachable");
    }
  };

  return { time, need, activity, work, subtitle };
}

export interface MachineText {
  label: string;
  status: string | null;
  /** A name for controls whose only visible content is an icon. */
  botName: string;
}

/**
 * The computer each Bot is on, by Bot id, in one language; empty while no Bot names one. Give it
 * every Bot, so a search or a folded section never hides that two computers share a name.
 */
export function machineLabels(
  bots: readonly Bot[],
  t: RosterTranslate,
  language: string,
): Map<string, MachineText> {
  const seen = dateFormat(language, { dateStyle: "short", timeStyle: "short" });
  const machines = new Map<string, { name: string; key: string; status: string | null }>();
  const taken = new Set<string>();
  const repeated = new Set<string>();
  for (const bot of bots) {
    const home = bot.machine;
    if (!home || machines.has(home.id)) continue;
    const name = home.primary
      ? t("roster.machine.primary")
      : (home.label ?? t("roster.machine.unnamed"));
    const key = foldText(name).folded.replace(/ +/g, " ");
    if (taken.has(key)) repeated.add(key);
    taken.add(key);
    const status =
      home.state === "online"
        ? null
        : [
            t(`roster.machine.${home.state}`),
            home.lastSeenAt === null
              ? t("roster.machine.never")
              : t("roster.machine.seen", { when: seen.format(home.lastSeenAt) }),
          ].join(" · ");
    machines.set(home.id, { name, key, status });
  }

  const result = new Map<string, MachineText>();
  if (!machines.size) return result;
  const ids = [...machines.keys()];
  let width = 6;
  while (new Set(ids.map((id) => id.slice(-width))).size < ids.length) width++;
  for (const bot of bots) {
    const home = bot.machine;
    if (!home) continue;
    const machine = machines.get(home.id);
    if (!machine) continue;
    const { name, key, status } = machine;
    const distinguish = (!home.primary && !home.label) || repeated.has(key);
    const label = distinguish ? `#${home.id.slice(-width)} · ${name}` : name;
    result.set(bot.id, { label, status, botName: `${bot.name} · ${label}` });
  }
  return result;
}
