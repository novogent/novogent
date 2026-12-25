import type { Ask } from "@novogent/api/schemas/chat";
import type { LaterProblem } from "@novogent/api/schemas/later";
import type { NoteFact } from "@novogent/api/schemas/notifications";

import { joinList } from "@novogent/i18n/languages";

import { readableText } from "../chat/markdown.ts";
import { type RepairKey, repairTitle, repairWaits } from "../company/repair-words.ts";
import { connectionName } from "../connections/catalog.ts";

/** A lock screen shows about this much of a note's text whole. */
export const NOTE_BODY_MAX = 140;
/** A routine named only by its prompt would otherwise title a note with all of it. */
export const NOTE_TITLE_MAX = 60;

/** The strings a note is written with, all in the `notifications.note` group. */
export type NoteKey =
  | RepairKey
  | "notifications.note.repair.hidden"
  | "notifications.note.repair.covered"
  | "notifications.note.repair.endingBody"
  | "notifications.note.couldNotCheck"
  | "notifications.note.couldNotCheckWeb"
  | "notifications.note.pausedAfter"
  | "notifications.note.pausedAfterWhy"
  | "notifications.note.finished"
  | "notifications.note.replied"
  | "notifications.note.replyFailed"
  | "notifications.note.replyFailedWhy"
  | "notifications.note.inGroup"
  | "notifications.note.named"
  | "notifications.note.namedHidden"
  | "notifications.note.working.now"
  | "notifications.note.working.count"
  | "notifications.note.working.busy"
  | "notifications.note.working.waits"
  | "notifications.note.working.stop"
  | "notifications.note.testTitle"
  | "notifications.note.test"
  | "notifications.note.wantsToRun"
  | "notifications.note.needsOk"
  | "notifications.note.wantsScreen"
  | "notifications.note.question"
  | "notifications.note.loginFor"
  | "notifications.note.login"
  | "notifications.note.codeFor"
  | "notifications.note.code"
  | "notifications.note.secret"
  | "notifications.note.password"
  | "notifications.note.routineNews"
  | "notifications.note.routineCut"
  | "notifications.note.routineCutWith"
  | "notifications.note.couldNotRun"
  | "notifications.note.couldNotRunWhy"
  | "notifications.note.decisionTitle"
  | "notifications.note.decision"
  | "notifications.note.decisionHidden"
  | "notifications.note.decisionReminderTitle"
  | "notifications.note.decisionReminder"
  | "notifications.note.decisionReminderSilence"
  | "notifications.note.decisionReminderHidden"
  | "notifications.note.takeover"
  | "notifications.note.takeoverHidden"
  | "notifications.note.review"
  | "notifications.note.reviewHidden"
  | "call.incoming.notAsked"
  | "notifications.note.called"
  | "notifications.note.calledHidden"
  | "notifications.note.wantedToCall"
  | "notifications.note.wantedToCallHidden"
  | "notifications.note.cardHidden"
  | "notifications.note.cardQuiet"
  | "notifications.note.cardQuietHidden"
  | "notifications.note.reminder"
  | "notifications.note.reminderHidden"
  | "notifications.note.unsent"
  | "notifications.note.colleagues.asked"
  | "notifications.note.colleagues.remind"
  | "notifications.note.colleagues.closed"
  | "notifications.note.colleagues.closedBody"
  | "notifications.note.colleagues.hidden"
  | "notifications.note.colleagues.closedHidden"
  | "notifications.note.plea.title"
  | "notifications.note.plea.everyBotTitle"
  | "notifications.note.plea.body"
  | "notifications.note.plea.everyBot"
  | "notifications.note.plea.hidden"
  | `chat.later.problem.${LaterProblem}`
  | "notifications.note.ruleTitle"
  | "notifications.note.ruleHidden"
  | "notifications.note.rule.added"
  | "notifications.note.rule.changed"
  | "notifications.note.rule.removed"
  | "notifications.note.rule.proposed"
  | "notifications.note.ruleAccept"
  | "notifications.note.ruleDecline"
  | "notifications.note.rulesWaiting"
  | "notifications.note.ruleKeep"
  | "notifications.note.ruleUndo"
  | "notifications.note.ruleSettled.keep"
  | "notifications.note.ruleSettled.undo"
  | "notifications.note.ruleSettled.edit"
  | "notifications.note.ruleSettledHidden"
  | "notifications.note.botLeft.title"
  | "notifications.note.botLeft.moved"
  | "notifications.note.botLeft.asked"
  | "notifications.note.botLeft.both"
  | "notifications.note.companyBudget"
  | "notifications.note.budgetWarned"
  | "notifications.note.budgetStopped"
  | "notifications.note.planTitle"
  | "notifications.note.planStopped"
  | "notifications.note.planStoppedHidden"
  | "notifications.note.companyBudgetWarned"
  | "notifications.note.companyBudgetStopped"
  | "notifications.note.budgetWarnedHidden"
  | "notifications.note.budgetStoppedHidden"
  | "notifications.note.teamBudget"
  | "notifications.note.teamBudgetWarned"
  | "notifications.note.teamBudgetStopped"
  | "notifications.note.limitTitle"
  | "notifications.note.limitHidden"
  | "notifications.note.limitStarts"
  | "notifications.note.limitBot"
  | "notifications.note.limitTeam"
  | "notifications.note.limitCompany";

/** Looks a note string up in the device's language, filling its `{{values}}`. */
export type NoteTranslate = (key: NoteKey, values?: Record<string, string | number>) => string;

/** A note as a device shows it, with the answer buttons it offers. */
export interface NoteText {
  title: string;
  body: string;
  actions?: { id: string; label: string }[];
}

/** Cuts text to `max` characters, ending in "…" when anything was cut. */
export function clip(text: string, max = NOTE_BODY_MAX): string {
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

const oneLine = (text: string) => text.replace(/\s+/g, " ").trim();

/** Sentences a Bot wrote apart as one text, each ended, so two never run together. */
export const inSentences = (parts: readonly string[]): string =>
  parts
    .map(oneLine)
    .filter(Boolean)
    .map((part) => (/[\p{P}]$/u.test(part) ? part : `${part}.`))
    .join(" ");

/**
 * The first line a person would read in a Bot's Markdown, as plain words: no formatting marks,
 * link addresses, code blocks or rules, cut to {@link NOTE_BODY_MAX}. Empty when it has no words.
 */
export function firstLine(markdown: string): string {
  for (const line of readableText(markdown).split("\n")) {
    const text = oneLine(line.replace(/\|/g, " "));
    if (text) return clip(text);
  }
  return "";
}

/** The first line of a command, marked as cut when more lines follow. */
function commandLine(command: string): string {
  const [first = "", ...rest] = command.trim().split("\n");
  return rest.length > 0 ? `${first.trimEnd()}…` : first;
}

/** What a Bot waits on the person for, in one line; without its details when content is hidden. */
export function askLine(ask: Ask, t: NoteTranslate, hide: boolean): string {
  switch (ask.kind) {
    case "approval": {
      if (ask.target === "screen")
        return hide ? t("notifications.note.needsOk") : t("notifications.note.wantsScreen");
      const command = ask.target === "command" ? ask.command?.trim() : undefined;
      if (!command || hide) return t("notifications.note.needsOk");
      // Cut inside the quotes, so they still close on a phone's line.
      const frame = t("notifications.note.wantsToRun", { command: "" }).length;
      return t("notifications.note.wantsToRun", {
        command: clip(commandLine(command), NOTE_BODY_MAX - frame),
      });
    }
    case "question": {
      const question = oneLine(ask.questions[0]?.text ?? "");
      return question && !hide ? clip(question) : t("notifications.note.question");
    }
    case "login":
      return ask.site && !hide
        ? clip(t("notifications.note.loginFor", { site: ask.site }))
        : t("notifications.note.login");
    case "code":
      return ask.site && !hide
        ? clip(t("notifications.note.codeFor", { site: ask.site }))
        : t("notifications.note.code");
    case "secret":
      return t("notifications.note.secret");
    case "password":
      return t("notifications.note.password");
  }
}

/**
 * A notification in the device's language: the Bot's name (or the routine's) as the title and one
 * line of what it said or needs. With `hideContent` only the sender and the kind of news show.
 * Null when there is nothing to say: a routine result with no words.
 */
export function noteText(
  fact: NoteFact,
  t: NoteTranslate,
  { hideContent, language = "en" }: { hideContent: boolean; language?: string },
): NoteText | null {
  switch (fact.kind) {
    case "reply":
      return {
        title: clip(oneLine(fact.botName), NOTE_TITLE_MAX),
        body: hideContent
          ? t("notifications.note.replied")
          : firstLine(fact.text) || t("notifications.note.finished"),
      };
    case "replyFailed": {
      const reason = oneLine(fact.reason);
      return {
        title: clip(oneLine(fact.botName), NOTE_TITLE_MAX),
        body:
          reason && !hideContent
            ? clip(t("notifications.note.replyFailedWhy", { reason }))
            : t("notifications.note.replyFailed"),
      };
    }
    case "working": {
      const { done, total, waiting } = fact;
      const step = hideContent ? "" : oneLine(fact.step ?? "");
      const now = waiting ? t("notifications.note.working.waits") : step;
      return {
        title: clip(oneLine(fact.botName), NOTE_TITLE_MAX),
        body:
          total === 0
            ? now || t("notifications.note.working.busy")
            : now
              ? clip(t("notifications.note.working.now", { done, total, now }))
              : t("notifications.note.working.count", { done, total }),
        actions: [{ id: "stop", label: t("notifications.note.working.stop") }],
      };
    }
    case "groupReply":
    case "groupAsk": {
      const [bot, group] = [oneLine(fact.botName), oneLine(fact.group)];
      const reply = (text: string) =>
        hideContent
          ? t("notifications.note.replied")
          : firstLine(text) || t("notifications.note.finished");
      return {
        title: clip(t("notifications.note.inGroup", { bot, group }), NOTE_TITLE_MAX),
        body: fact.kind === "groupAsk" ? askLine(fact.ask, t, hideContent) : reply(fact.text),
      };
    }
    case "named": {
      const [who, group] = [oneLine(fact.who), oneLine(fact.group)];
      return {
        title: clip(t("notifications.note.named", { who, group }), NOTE_TITLE_MAX),
        body: hideContent
          ? t("notifications.note.namedHidden")
          : firstLine(fact.text) || t("notifications.note.namedHidden"),
      };
    }
    case "test":
      return { title: t("notifications.note.testTitle"), body: t("notifications.note.test") };
    case "ask":
      return {
        title: clip(oneLine(fact.botName), NOTE_TITLE_MAX),
        body: askLine(fact.ask, t, hideContent),
      };
    case "routine": {
      const said = hideContent ? "" : firstLine(fact.text);
      const news = hideContent ? t("notifications.note.routineNews") : said;
      const unfinished = said
        ? clip(t("notifications.note.routineCutWith", { text: said }))
        : t("notifications.note.routineCut");
      const body = fact.cut ? unfinished : news;
      return body ? { title: clip(oneLine(fact.routine), NOTE_TITLE_MAX), body } : null;
    }
    case "decision": {
      const { reminder } = fact;
      const title = clip(
        t(`notifications.note.${reminder ? "decisionReminderTitle" : "decisionTitle"}`, {
          bot: oneLine(fact.botName),
        }),
        NOTE_TITLE_MAX,
      );
      // An option's words are the decision's content, so hidden content keeps them off the note too.
      if (hideContent)
        return {
          title,
          body: t(`notifications.note.${reminder ? "decisionReminderHidden" : "decisionHidden"}`),
        };
      const asked = oneLine(fact.title);
      return {
        title,
        body: clip(
          !reminder
            ? t("notifications.note.decision", {
                title: asked,
                option: oneLine(fact.recommendation ?? ""),
              })
            : reminder.silence === null
              ? t("notifications.note.decisionReminder", { title: asked })
              : t("notifications.note.decisionReminderSilence", {
                  title: asked,
                  option: oneLine(reminder.silence),
                }),
        ),
        actions: fact.actions.map((action) => ({
          id: action.id,
          label: clip(oneLine(action.label), 40),
        })),
      };
    }
    case "review":
      return {
        title: clip(oneLine(fact.botName), NOTE_TITLE_MAX),
        body: hideContent
          ? t("notifications.note.reviewHidden")
          : clip(t("notifications.note.review", { title: oneLine(fact.title) })),
      };
    case "rule":
      return {
        title: t("notifications.note.ruleTitle"),
        body: hideContent
          ? t("notifications.note.ruleHidden")
          : clip(
              [
                fact.person ? `${oneLine(fact.person)}: ` : "",
                t(`notifications.note.rule.${fact.change}`, { title: oneLine(fact.title) }),
              ].join(""),
            ),
        ...(hideContent
          ? {}
          : {
              actions:
                fact.change === "proposed"
                  ? [
                      { id: "accept", label: t("notifications.note.ruleAccept") },
                      { id: "decline", label: t("notifications.note.ruleDecline") },
                    ]
                  : [
                      { id: "keep", label: t("notifications.note.ruleKeep") },
                      { id: "undo", label: t("notifications.note.ruleUndo") },
                    ],
            }),
      };
    case "rulesWaiting":
      return {
        title: t("notifications.note.ruleTitle"),
        body: t("notifications.note.rulesWaiting", { count: fact.count }),
      };
    case "botLeft": {
      const work = { count: fact.routines, cards: fact.cards, to: oneLine(fact.to ?? "") };
      const lead = oneLine(fact.lead ?? "");
      const moved = fact.to !== null && fact.routines + fact.cards > 0;
      return {
        title: clip(
          t("notifications.note.botLeft.title", { name: oneLine(fact.name) }),
          NOTE_TITLE_MAX,
        ),
        body: clip(
          moved && fact.lead
            ? t("notifications.note.botLeft.both", { ...work, lead })
            : moved
              ? t("notifications.note.botLeft.moved", work)
              : t("notifications.note.botLeft.asked", { lead }),
        ),
      };
    }
    case "ruleSettled":
      return {
        title: t("notifications.note.ruleTitle"),
        body: hideContent
          ? t("notifications.note.ruleSettledHidden")
          : clip(
              [
                t(`notifications.note.ruleSettled.${fact.outcome}`, { title: oneLine(fact.title) }),
                fact.note ? oneLine(fact.note) : "",
              ]
                .filter(Boolean)
                .join(" "),
            ),
      };
    case "call": {
      const reason = inSentences([fact.text, fact.ifWaits ?? ""]);
      return {
        title: clip(oneLine(fact.botName), NOTE_TITLE_MAX),
        body: hideContent
          ? t(
              fact.rang
                ? "notifications.note.calledHidden"
                : "notifications.note.wantedToCallHidden",
            )
          : clip(
              t(fact.rang ? "notifications.note.called" : "notifications.note.wantedToCall", {
                reason,
              }),
            ),
        ...(fact.asked && fact.rang
          ? { actions: [{ id: "notAsked", label: t("call.incoming.notAsked") }] }
          : {}),
      };
    }
    case "card":
      return {
        title: clip(oneLine(fact.botName), NOTE_TITLE_MAX),
        body: hideContent ? t("notifications.note.cardHidden") : clip(oneLine(fact.title)),
      };
    case "cardQuiet":
      return {
        title: clip(oneLine(fact.botName), NOTE_TITLE_MAX),
        body: hideContent
          ? t("notifications.note.cardQuietHidden")
          : clip(
              t("notifications.note.cardQuiet", {
                count: fact.minutes,
                title: oneLine(fact.title),
              }),
            ),
      };
    case "reminder":
      return {
        title: t("notifications.note.reminder"),
        body: hideContent ? t("notifications.note.reminderHidden") : clip(oneLine(fact.text)),
      };
    case "unsent": {
      const why = t(`chat.later.problem.${fact.problem}`);
      return {
        title: t("notifications.note.unsent"),
        body: hideContent ? why : clip(oneLine(`${why} ${readableText(fact.text)}`)),
      };
    }
    case "colleagues": {
      const title = oneLine(fact.title);
      if (fact.event === "closed")
        return {
          title: t("notifications.note.colleagues.closed"),
          body: hideContent
            ? t("notifications.note.colleagues.closedHidden")
            : clip(
                t("notifications.note.colleagues.closedBody", {
                  answered: fact.answered,
                  people: fact.people,
                  title,
                }),
              ),
        };
      return {
        title: clip(
          t(`notifications.note.colleagues.${fact.event}`, { name: oneLine(fact.who) }),
          NOTE_TITLE_MAX,
        ),
        body: hideContent ? t("notifications.note.colleagues.hidden") : clip(title),
      };
    }
    case "plea": {
      const who = oneLine(fact.who);
      return {
        title: fact.botId
          ? clip(
              t("notifications.note.plea.title", { name: oneLine(fact.botName) }),
              NOTE_TITLE_MAX,
            )
          : t("notifications.note.plea.everyBotTitle"),
        body: hideContent
          ? t("notifications.note.plea.hidden")
          : clip(
              t(fact.botId ? "notifications.note.plea.body" : "notifications.note.plea.everyBot", {
                who,
              }),
            ),
      };
    }
    case "takeover":
      return {
        title: clip(oneLine(fact.botName), NOTE_TITLE_MAX),
        body: hideContent
          ? t("notifications.note.takeoverHidden")
          : clip(t("notifications.note.takeover", { step: oneLine(fact.step) })),
      };
    case "budget": {
      if (fact.plan)
        return {
          title: clip(
            t("notifications.note.planTitle", { name: oneLine(fact.plan.name) }),
            NOTE_TITLE_MAX,
          ),
          body: hideContent
            ? t("notifications.note.planStoppedHidden")
            : clip(t("notifications.note.planStopped", { left: String(fact.plan.left) })),
        };
      if (fact.limit)
        return {
          title: t("notifications.note.limitTitle"),
          body: hideContent
            ? t("notifications.note.limitHidden")
            : clip(
                fact.limit.of === "starts"
                  ? t("notifications.note.limitStarts", { count: fact.limit.used })
                  : fact.botId
                    ? t("notifications.note.limitBot", { name: oneLine(fact.botName) })
                    : t(
                        fact.team
                          ? "notifications.note.limitTeam"
                          : "notifications.note.limitCompany",
                      ),
              ),
        };
      const team = fact.team !== "";
      const company = fact.botId === "" && !team;
      const title = team
        ? t("notifications.note.teamBudget", { name: oneLine(fact.teamName) })
        : company
          ? t("notifications.note.companyBudget")
          : oneLine(fact.botName);
      const money = new Intl.NumberFormat(language, { style: "currency", currency: "USD" });
      const amounts = {
        spent: money.format(fact.spentCents / 100),
        limit: money.format(fact.limitCents / 100),
      };
      const stopped = fact.event === "stopped";
      const body = hideContent
        ? t(
            stopped
              ? "notifications.note.budgetStoppedHidden"
              : "notifications.note.budgetWarnedHidden",
          )
        : team
          ? t(
              stopped
                ? "notifications.note.teamBudgetStopped"
                : "notifications.note.teamBudgetWarned",
              amounts,
            )
          : company
            ? t(
                stopped
                  ? "notifications.note.companyBudgetStopped"
                  : "notifications.note.companyBudgetWarned",
                amounts,
              )
            : t(
                stopped ? "notifications.note.budgetStopped" : "notifications.note.budgetWarned",
                amounts,
              );
      return { title: clip(title, NOTE_TITLE_MAX), body: clip(body) };
    }
    case "routineFailed": {
      const reason = hideContent ? "" : oneLine(fact.reason);
      const body = () => {
        if (fact.unchecked !== undefined)
          return fact.unchecked && !hideContent
            ? t("notifications.note.couldNotCheck", { source: connectionName(fact.unchecked) })
            : t("notifications.note.couldNotCheckWeb");
        if (fact.paused !== undefined) {
          const count = fact.paused;
          return reason
            ? t("notifications.note.pausedAfterWhy", { count, reason })
            : t("notifications.note.pausedAfter", { count });
        }
        return reason
          ? t("notifications.note.couldNotRunWhy", { reason })
          : t("notifications.note.couldNotRun");
      };
      return { title: clip(oneLine(fact.routine), NOTE_TITLE_MAX), body: clip(body()) };
    }
    case "repair": {
      const covered = fact.covered
        ? t("notifications.note.repair.covered")
        : fact.cause === "ending"
          ? t("notifications.note.repair.endingBody")
          : "";
      const waits = repairWaits(fact.waits, t, (names) => joinList(names, language));
      return {
        title: clip(repairTitle({ kind: fact.about, cause: fact.cause, name: fact.name }, t)),
        body: clip((hideContent ? "" : waits || covered) || t("notifications.note.repair.hidden")),
      };
    }
  }
}
