import type { RosterActivity, RosterWork } from "@novogent/api/schemas/roster";
import { relativeTime, toolKind, type AskNeed, type RosterSubtitle } from "@novogent/core";
import { useTranslation } from "@novogent/i18n";
import { useMemo } from "react";

/** The roster's words in the person's language: times, live lines and what a Bot needs. */
export function useRosterWords() {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  return useMemo(() => {
    const weekday = new Intl.DateTimeFormat(language, { weekday: "long" });
    const day = new Intl.DateTimeFormat(language, { day: "numeric", month: "short" });
    const dayYear = new Intl.DateTimeFormat(language, {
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
        case "unreachable":
          return t("roster.line.unreachable");
      }
    };

    return { time, need, activity, work, subtitle };
  }, [t, language]);
}
