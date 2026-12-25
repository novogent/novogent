import type { Bot } from "@novogent/api/schemas/bots";
import {
  FROM_NOW_ON,
  lastingOf,
  lastsUntil,
  type DecisionView,
} from "@novogent/api/schemas/company";
import { ruleChangeSchema } from "@novogent/api/schemas/rules";
import { useTranslation } from "@novogent/i18n";
import { ORPCError } from "@orpc/client";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import {
  allowsFromNowOn,
  answeredInOwnWords,
  dateFormat,
  decisionAmount,
  decisionState,
  machineLabels,
  optionLabel,
  rosterWords,
  sendWays,
  sentUnasked,
} from "../index.ts";
import { useApi } from "./api.ts";
import { NAMELESS_BOT, useSayBot } from "./bot-name.ts";
import { refreshDecisionLists } from "./company-live.ts";
import { drawnAction } from "./held-action.ts";

/** A Bot's name by its company ID; a Bot that is gone reads as unknown and no ID as nothing. */
export type NameOfBot = (id: string | null) => string;

/**
 * Each Bot's name and machine by company ID. A Bot that is gone reads as unknown. `rows`, the live
 * roster kept on the device, name the Bots until the list loads.
 */
export function useNamesOfBots(rows: readonly { bot: Bot }[] | undefined): NameOfBot {
  const { t, i18n } = useTranslation();
  const sayBot = useSayBot();
  const { orpc } = useApi();
  const language = i18n.language;
  const bots = useQuery({ ...orpc.bots.list.queryOptions(), meta: { ownErrorState: true } });
  return useMemo(() => {
    const byId = new Map((rows ?? []).map(({ bot }) => [bot.id, bot]));
    for (const bot of bots.data ?? []) byId.set(bot.id, bot);
    const known = [...byId.values()];
    const machines = machineLabels(known, (key, values) => t(key, values ?? {}), language);
    const names = new Map(known.map((bot) => [bot.id, machines.get(bot.id)?.botName ?? bot.name]));
    // Until the list is read, a Bot is only not known yet.
    const listed = bots.data !== undefined;
    return (id) => (id ? (names.get(id) ?? (listed ? sayBot(null, id) : NAMELESS_BOT)) : "");
  }, [rows, bots.data, t, language, sayBot]);
}

/** Whether an escalation holds one of Novogent's actions, which runs once an owner allows it. */
export const holdsAction = (view: Pick<DecisionView, "kind" | "data">): boolean =>
  view.kind === "escalation" && Boolean(view.data?.action);

/** The name of the action an escalation holds, as the API spells it. */
export const heldAction = (view: Pick<DecisionView, "data">): string => {
  const action = view.data?.action;
  return typeof action === "object" && action !== null && "name" in action
    ? String(action.name)
    : "";
};

/** What a decision about a changed working rule shows; null for every other kind. */
export function ruleChange(view: Pick<DecisionView, "kind" | "data">) {
  if (view.kind !== "rule") return null;
  const { data } = ruleChangeSchema.safeParse(view.data);
  if (!data) return null;
  const { before, after, proposed } = data;
  const kind = proposed
    ? before === null
      ? "proposed"
      : after === null
        ? "proposedRemoval"
        : "proposedChange"
    : before === null
      ? "added"
      : after === null
        ? "removed"
        : "changed";
  return { ...data, kind } as const;
}

/** Who brought a rule's decision: whoever asked for the change, or the Bot that proposes it. */
export function ruleAsker(
  view: Pick<DecisionView, "kind" | "data" | "bot">,
  botName: (id: string) => string,
): string | null {
  const change = ruleChange(view);
  if (!change) return null;
  return change.proposed && view.bot ? botName(view.bot) : change.askedBy;
}

/** The words for each kind of sending command the plugin names (hermes-plugin/sends.py). */
const COMMAND_WAYS = {
  "terminal:himalaya": "himalaya",
  "terminal:gmail": "gmail",
  "terminal:calendar": "calendar",
  "terminal:xurl-post": "xurlPost",
  "terminal:xurl-dm": "xurlDm",
  "terminal:imsg": "imsg",
  "terminal:hermes-send": "hermesSend",
  "terminal:sms": "sms",
  "terminal:call": "call",
} as const;
const isCommandWay = (way: string): way is keyof typeof COMMAND_WAYS =>
  Object.hasOwn(COMMAND_WAYS, way);

/** Ways of sending, by the names the plugin gives them, as a person reads them. */
export function useSendWays(): (ways: readonly string[]) => string {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  return useCallback(
    (ways) =>
      new Intl.ListFormat(language, { type: "conjunction" }).format(
        ways.map((way) =>
          isCommandWay(way)
            ? t(`company.decisions.ways.${COMMAND_WAYS[way]}`)
            : t("company.decisions.ways.tool", {
                name: way.replace(/^(?:mcp|connectors)__|^terminal:/, "").replaceAll("__", " · "),
              }),
        ),
      ),
    [t, language],
  );
}

/** A week, in milliseconds: a deadline nearer than this reads as its weekday. */
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * A decision's words in the person's language: its title, where it stands, the line a list row
 * shows under it, its facts and when things happen. `me` is the person reading, or null while
 * unknown.
 */
export function useDecisionText({ botName, me }: { botName: NameOfBot; me: string | null }) {
  const { t, i18n } = useTranslation();
  const language = i18n.language;
  const waysText = useSendWays();
  return useMemo(() => {
    const words = rosterWords((key, values) => t(key, values ?? {}), language);
    const moment = dateFormat(language, { dateStyle: "medium", timeStyle: "short" });
    const weekdayTime = dateFormat(language, {
      weekday: "long",
      hour: "2-digit",
      minute: "2-digit",
    });
    const dayTime = dateFormat(language, {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    // A deadline this week reads as its weekday and time ("Friday 12:00"), a later one with its date.
    const soon = (at: number) => (at - Date.now() < WEEK_MS ? weekdayTime : dayTime).format(at);
    const mine = (actor: DecisionView["actor"] | null) =>
      actor?.kind === "person" && me !== null && actor.id === me;
    const field = (view: DecisionView) => {
      const name = view.data?.field;
      return name === "approvalMode" ? t("company.changes.fields.approvalMode") : "";
    };
    /** The ways of sending a held draft holds, as a person reads them. */
    const ways = (view: Pick<DecisionView, "data">): string => waysText(sendWays(view));
    // A draft is named by what it makes, and the copies of one message by how many people get it.
    const draftTitle = (view: DecisionView): string => {
      if (view.data?.suggested)
        return t("company.decisions.draft.trusted", { bot: botName(view.bot), ways: ways(view) });
      const action = drawnAction(view);
      const to = view.title ?? "";
      if (view.copies)
        return t(`company.decisions.draft.copies.${action?.kind === "mail" ? "mail" : "message"}`, {
          count: view.copies.length,
        });
      if (action?.kind === "mail") return t("company.decisions.draft.mailTitle", { to });
      if (action?.kind === "invitation" && action.title)
        return t("company.decisions.draft.invitationTitle", { title: action.title });
      return t("company.decisions.draft.title", { to });
    };
    const title = (view: DecisionView): string =>
      view.kind === "rule"
        ? t(`rules.decision.title.${ruleChange(view)?.kind ?? "changed"}`, {
            title: view.title ?? "",
          })
        : view.kind === "draft"
          ? draftTitle(view)
          : view.kind === "takeover"
            ? (view.title ?? t("steps.takeover.done"))
            : view.kind === "review"
              ? (view.title ?? t("company.decisions.review.title"))
              : (view.title ??
                (view.kind === "change"
                  ? t("company.decisions.changeTitle", { field: field(view) })
                  : t("company.decisions.detailTitle")));
    // The answers to a draft, a takeover and an owner's action are Novogent's own, so they read in
    // the person's language.
    const option = (view: DecisionView, id: string | null): string | null =>
      id === FROM_NOW_ON && lastingOf(view) && !holdsAction(view)
        ? t("company.decisions.lasting.always", { option: optionLabel(view, id) ?? "" })
        : id === FROM_NOW_ON && view.data?.suggested
          ? t("company.decisions.draft.allowed")
          : view.copies && id === "send"
            ? t(
                `company.decisions.draft.sendCopies.${drawnAction(view)?.kind === "mail" ? "mail" : "message"}`,
                { count: view.copies.length },
              )
            : view.kind === "draft" && (id === "send" || id === FROM_NOW_ON || id === "cancel")
              ? t(`company.decisions.draft.${id}`)
              : view.kind === "takeover" && (id === "done" || id === "declined")
                ? t(`company.decisions.takeover.${id}`)
                : holdsAction(view) && (id === "allow" || id === FROM_NOW_ON || id === "decline")
                  ? t(`company.decisions.ownerAction.${id}`)
                  : view.kind === "rule" &&
                      (id === "keep" ||
                        id === "undo" ||
                        id === "edit" ||
                        id === "accept" ||
                        id === "decline")
                    ? t(`rules.decision.option.${id}`)
                    : optionLabel(view, id);
    /** What was decided: the chosen option, or the person's own words where they picked none. */
    const chosenIn = (view: DecisionView): string | null =>
      answeredInOwnWords(view) ? view.note : option(view, view.choice);

    const person = (view: DecisionView) => view.settledBy?.name ?? view.actor.name;
    const state = (view: DecisionView): string => {
      const chosen = option(view, view.choice) ?? "";
      if (view.kind === "review") {
        if (view.status === "pending") return t("company.decisions.review.waiting");
        const name = person(view);
        return name
          ? t("company.decisions.review.reviewed", { name })
          : t("company.decisions.review.reviewedSomeone");
      }
      switch (decisionState(view)) {
        case "waiting":
          return t("company.decisions.state.waiting");
        case "answered": {
          if (sentUnasked(view)) return t("company.decisions.state.sentAllowed");
          const name = person(view);
          if (answeredInOwnWords(view))
            return name
              ? t("company.decisions.state.answeredOwn", { name })
              : t("company.decisions.state.answeredOwnSomeone");
          return name
            ? t("company.decisions.state.answered", { name, option: chosen })
            : t("company.decisions.state.answeredSomeone", { option: chosen });
        }
        case "silence":
          return t("company.decisions.state.silence", { option: chosen });
        case "closed":
          return t("company.decisions.state.closed");
        case "bot":
          return t("company.decisions.state.bot", { bot: botName(view.bot) });
        case "reversal": {
          const name = person(view);
          return name
            ? t("company.decisions.state.reversal", { name })
            : t("company.decisions.state.reversalSomeone");
        }
        case "change": {
          const name = person(view);
          return name
            ? t("company.decisions.state.change", { name })
            : t("company.decisions.state.changeSomeone");
        }
      }
    };
    const when = (at: number) => words.time(at, Date.now());
    /** When a waiting decision is due, or how long it has waited when it has no deadline. */
    const due = (view: Pick<DecisionView, "deadline" | "createdAt">): string =>
      view.deadline === null
        ? when(view.createdAt)
        : view.deadline > Date.now()
          ? t("company.decisions.line.until", { when: soon(view.deadline) })
          : t("company.decisions.line.overdue", { when: when(view.deadline) });
    /**
     * A list row's line under the title: the Bot, then when a waiting decision is due or what
     * settled it and when, in the second person where the signed-in person did it.
     */
    const line = (view: DecisionView): string => {
      // A changed rule comes from whoever asked for it, not from the Bot that wrote it down.
      const bot =
        view.kind === "rule" ? ruleAsker(view, botName) : view.bot ? botName(view.bot) : null;
      const at = view.settledAt ?? view.createdAt;
      const chosen = option(view, view.choice) ?? "";
      const parts = (...items: (string | null)[]) => items.filter(Boolean).join(" · ");
      switch (decisionState(view)) {
        case "waiting":
          return parts(bot, due(view));
        case "answered":
          return parts(
            bot,
            mine(view.settledBy) && answeredInOwnWords(view)
              ? t("company.decisions.line.youWrote")
              : view.kind !== "review" && mine(view.settledBy) && chosen
                ? t("company.decisions.line.youChose", { option: chosen })
                : state(view),
            when(at),
          );
        case "silence":
          return parts(bot, state(view));
        case "closed":
          return parts(bot, state(view), when(at));
        case "reversal":
          return parts(
            bot,
            mine(view.settledBy ?? view.actor)
              ? t("company.decisions.line.youReversed")
              : state(view),
            when(at),
          );
        case "bot":
        case "change":
          return parts(state(view), when(at));
      }
    };
    const amount = (view: Pick<DecisionView, "amount">) => decisionAmount(view, language);
    const at = (stamp: number) => moment.format(stamp);
    /** What a question asks to leave to the Bot from now on: the kind, its limits and its end. */
    const lasting = (view: DecisionView): string | null => {
      const asks = lastingOf(view);
      if (!asks) return null;
      const until = lastsUntil(view, view.settledAt ?? Date.now()) ?? 0;
      const each = decisionAmount({ amount: asks.each }, language);
      const actions = new Intl.ListFormat(language, { type: "conjunction" }).format(asks.actions);
      return [
        t("company.decisions.lasting.covers", { covers: asks.covers }),
        each
          ? t("company.decisions.lasting.each", { amount: each })
          : t("company.decisions.lasting.noSpending"),
        actions ? t("company.decisions.lasting.actions", { actions }) : null,
        t("company.decisions.lasting.until", { when: at(until) }),
      ]
        .filter(Boolean)
        .join(" ");
    };
    /** What the answer that lasts would allow the Bot, under the options. */
    const alwaysHint = (view: DecisionView, bot: string): string => {
      const asks = lasting(view);
      if (asks) return t("company.decisions.lasting.alwaysHint", { bot, asks });
      return holdsAction(view)
        ? t("company.decisions.ownerAction.alwaysHint", { bot, action: heldAction(view) })
        : t("company.decisions.draft.alwaysHint", { bot, ways: ways(view) });
    };
    /** What a permission that holds allows the Bot, where a person can end it. */
    const permissionHint = (view: DecisionView, bot: string): string => {
      const asks = lasting(view);
      if (asks) return t("company.decisions.lasting.endHint", { bot, asks });
      return holdsAction(view)
        ? t("company.decisions.permission.actionHint", { bot, action: heldAction(view) })
        : t("company.decisions.permission.sendHint", { bot, ways: ways(view) });
    };
    /** Where the answer that lasts is given, on a card that does not show its reach. */
    const alwaysOnPage = (view: DecisionView): string =>
      t(
        lastingOf(view)
          ? "company.decisions.lasting.alwaysOnPage"
          : "company.decisions.draft.alwaysOnPage",
        { bot: botName(view.bot) },
      );
    /** Who brought or made the decision, for the head of an open one. */
    const by = (view: DecisionView): string => {
      const asker = ruleAsker(view, botName);
      if (asker)
        return t(ruleChange(view)?.proposed ? "rules.decision.proposedBy" : "rules.decision.by", {
          name: asker,
        });
      const bot = view.bot ? botName(view.bot) : null;
      if (view.kind === "reversal" && bot) return t("company.decisions.reversalOf", { bot });
      if ((view.kind === "escalation" || view.kind === "draft") && bot)
        return t("company.decisions.from", { bot });
      return state(view);
    };
    /** Where an open decision stands, in one or two words. */
    const pill = (view: DecisionView): string => {
      const stands = decisionState(view);
      if (stands === "waiting") return t("company.decisions.state.waiting");
      if (view.reversedBy || stands === "reversal") return t("company.decisions.pill.reversed");
      if (stands === "bot") return t("company.decisions.pill.own");
      if (stands === "silence") return t("company.decisions.pill.silence");
      return t(
        stands === "closed" ? "company.decisions.pill.closed" : "company.decisions.pill.settled",
      );
    };
    /** Who settled the decision and when, under what was decided. */
    const settledBy = (view: DecisionView, bot: string): string => {
      const settled = at(view.settledAt ?? view.createdAt);
      if (decisionState(view) === "closed")
        return t(
          view.kind === "rule" ? "rules.decision.replaced" : "company.decisions.decidedByCard",
          { when: settled },
        );
      if (view.settledBy?.kind === "system")
        return t("company.decisions.decidedBySilence", { when: settled });
      if (view.settledBy?.kind === "bot")
        return t("company.decisions.decidedByBot", { bot, when: settled });
      return t("company.decisions.decidedBy", {
        name: view.settledBy?.name ?? view.actor.name ?? "",
        when: settled,
      });
    };
    /** What follows from no answer by the deadline; null for a decision without one. */
    const deadline = (view: DecisionView): string | null => {
      if (view.deadline === null) return null;
      const by = { when: at(view.deadline) };
      const silence = option(view, view.silenceDefault);
      if (silence !== null) return t("company.decisions.deadline", { ...by, option: silence });
      return t(
        view.deadline > Date.now()
          ? "company.decisions.deadlineOpen"
          : "company.decisions.deadlinePassed",
        by,
      );
    };
    /** What follows from the answer, or from none by the deadline. */
    const hint = (view: DecisionView, bot: string): string =>
      deadline(view) ??
      (view.kind === "rule"
        ? t(ruleChange(view)?.proposed ? "rules.decision.proposedHint" : "rules.decision.hint", {
            name: bot,
          })
        : t("company.decisions.answerHint", { bot }));
    /** What waiting costs, the work the decision belongs to and the person's note, as they exist. */
    const facts = (view: DecisionView): { key: string; label: string; text: string }[] =>
      [
        view.costOfWaiting
          ? { key: "cost", label: t("company.decisions.costOfWaiting"), text: view.costOfWaiting }
          : null,
        view.cardId
          ? {
              key: "card",
              label: t("company.decisions.linkedWork"),
              text: view.work
                ? [
                    view.work.title,
                    view.work.goal
                      ? t("company.decisions.forGoal", { goal: view.work.goal })
                      : null,
                  ]
                    .filter(Boolean)
                    .join("\n")
                : t("company.decisions.card", { id: view.cardId }),
            }
          : null,
        view.note && view.kind !== "reversal" && !answeredInOwnWords(view)
          ? { key: "note", label: t("company.decisions.noteFact"), text: view.note }
          : null,
      ].filter((fact) => fact !== null);
    /** The line a delivered decision leaves in the chat; `undefined` while it is read. */
    const made = (view: DecisionView | undefined): string => {
      if (!view) return t("company.decisions.madeLineGeneric");
      const verdicts = (verdict: string) =>
        String(view.review?.filter((item) => item.verdict === verdict).length ?? 0);
      const chosen = chosenIn(view);
      if (view.kind === "review")
        return t("company.decisions.review.madeLine", {
          approved: verdicts("approve"),
          changed: verdicts("change"),
          skipped: verdicts("skip"),
        });
      if (view.kind === "takeover")
        return t(
          view.choice === "declined"
            ? "company.decisions.takeover.madeDeclined"
            : "company.decisions.takeover.madeDone",
        );
      if (view.kind === "reversal")
        return chosen
          ? t("company.decisions.madeLineChanged", { option: chosen })
          : t("company.decisions.madeLineReversed");
      if (view.settledBy?.kind === "system" && chosen)
        return t("company.decisions.madeLineSilence", { option: chosen });
      if (chosen) return t("company.decisions.madeLine", { option: chosen });
      return t(
        decisionState(view) === "closed"
          ? "company.decisions.state.closed"
          : "company.decisions.madeLineGeneric",
      );
    };
    return {
      title,
      option,
      alwaysHint,
      permissionHint,
      alwaysOnPage,
      chosen: chosenIn,
      state,
      line,
      botName,
      when,
      due,
      deadline,
      amount,
      by,
      pill,
      settledBy,
      hint,
      facts,
      made,
      /**
       * A list row's words: the amount at the end of the title, except on a Bot's own decision,
       * whose row ends in its Undo and whose line starts with the amount.
       */
      row: (view: DecisionView) => {
        const sum = amount(view);
        const own = view.kind === "decision";
        return {
          amount: own ? null : sum,
          line: own && sum ? `${sum} · ${line(view)}` : line(view),
        };
      },
      moment: at,
    };
  }, [t, botName, language, me, waysText]);
}

/** Whether an answered decision hears of its outcome through its Bot. */
export const tellsBot = ({ kind }: Pick<DecisionView, "kind">): boolean =>
  kind === "escalation" ||
  kind === "draft" ||
  kind === "reversal" ||
  kind === "takeover" ||
  kind === "review";

/** Whether an open decision offers its reversal: an answer, what lasts, or a Bot's own decision. */
export const canReverse = (view: DecisionView): boolean =>
  decisionState(view) !== "waiting" &&
  ((view.kind === "escalation" && !holdsAction(view) && view.choice !== FROM_NOW_ON) ||
    allowsFromNowOn(view) ||
    (view.kind === "decision" && !view.reversedBy));

/** Reverses a settled decision, to another option when `choice` names one, and tells its Bot. */
export function useReverseDecision(
  view: Pick<
    DecisionView,
    "id" | "bot" | "choice" | "data" | "settledAt" | "settledBy" | "reversedBy"
  >,
  botName: NameOfBot,
) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { choice?: string; note?: string }) =>
      client.company.reverse({ id: view.id, ...input }),
    onSuccess: (reversed) => {
      void queryClient.invalidateQueries({ queryKey: orpc.company.decision.key() });
      refreshDecisionLists(orpc, queryClient);
      const bot = botName(reversed.bot);
      tell({
        text: allowsFromNowOn(view)
          ? t("company.decisions.permission.endedToast", { bot })
          : t(
              reversed.delivered
                ? "company.decisions.reversedToast"
                : "company.decisions.notDelivered",
              { bot },
            ),
      });
    },
    onError: () => tell({ tone: "error", text: t("company.decisions.reverseFailed") }),
  });
}

/** The option standing after a reversal of the decision, which another reversal leaves out. */
export function useStandingChoice(view: DecisionView): string | null {
  const { orpc } = useApi();
  const standing = useQuery({
    ...orpc.company.decision.queryOptions({ input: { id: view.reversedBy ?? view.id } }),
    enabled: view.reversedBy !== null,
    meta: { ownErrorState: true },
  });
  return view.reversedBy ? (standing.data?.choice ?? null) : view.choice;
}

/**
 * Answers an escalation as the signed-in person; a stale answer reads the decision again.
 * `ruleError` words why a rule could not be kept.
 */
export function useAnswerDecision(
  view: Pick<DecisionView, "id"> & Partial<Pick<DecisionView, "copies">>,
  { botName, ruleError }: { botName: NameOfBot; ruleError: (error: unknown) => string },
) {
  const { t } = useTranslation();
  const { client, orpc, tell } = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { choice: string; note?: string; callShown?: true }) => {
      const copies = view.copies?.map(({ id }) => id).filter((id) => id !== view.id);
      return client.company.answer({ id: view.id, ...input, ...(copies ? { copies } : {}) });
    },
    onSuccess: (answered) => {
      if (view.copies)
        void queryClient.invalidateQueries({ queryKey: orpc.company.decision.key() });
      queryClient.setQueryData(
        orpc.company.decision.queryKey({ input: { id: view.id } }),
        answered,
      );
      refreshDecisionLists(orpc, queryClient);
      if (answered.kind === "rule") {
        void queryClient.invalidateQueries({ queryKey: orpc.rules.key() });
        tell({
          text:
            answered.choice === "decline"
              ? t("rules.decision.declined", { name: botName(answered.bot) })
              : t(
                  answered.choice === "accept"
                    ? "rules.decision.accepted"
                    : answered.choice === "undo"
                      ? "rules.decision.undone"
                      : "rules.decision.kept",
                ),
        });
        return;
      }
      tell({
        text: t(
          answered.delivered ? "company.decisions.answeredToast" : "company.decisions.notDelivered",
          { bot: botName(answered.bot) },
        ),
      });
    },
    onError: (error) => {
      void queryClient.invalidateQueries({ queryKey: orpc.company.decision.key() });
      const code = error instanceof ORPCError ? error.code : null;
      tell({
        tone: "error",
        text:
          code === "ALREADY_SETTLED"
            ? t("company.decisions.alreadySettled")
            : code === "RULES_FULL"
              ? ruleError(error)
              : t("company.decisions.answerFailed"),
      });
    },
  });
}

/**
 * The answers the person may give: letting a Bot send or decide on its own from now on reaches
 * everybody's turns with it, so only whoever manages the Bot is offered it.
 */
export function offeredOptions(
  view: Pick<DecisionView, "kind" | "data" | "options"> | undefined,
  manages: boolean,
): DecisionView["options"] {
  const options = view?.options ?? [];
  return view && !holdsAction(view) && !manages
    ? options.filter((option) => option.id !== FROM_NOW_ON)
    : options;
}

/** Whether only an owner of the installation may answer the decision and the person here is none. */
export function useOwnersOnly(view: DecisionView | undefined): boolean {
  const { orpc } = useApi();
  const access = useQuery({ ...orpc.access.status.queryOptions(), meta: { ownErrorState: true } });
  return view?.data?.forOwner === true && access.data?.superadmin !== true;
}

const isGone = (error: unknown) => error instanceof ORPCError && error.code === "NOT_FOUND";

/** One decision being read: `gone` once the server says there is no such decision. */
export interface DecisionRead {
  data: DecisionView | undefined;
  loading: boolean;
  gone: boolean;
  retry: () => void;
}

/** A decision read by its id, shown from the list's copy of it while the read runs. */
export function useDecision(decisionId: string, initial?: DecisionView): DecisionRead {
  const { orpc } = useApi();
  const decision = useQuery({
    ...orpc.company.decision.queryOptions({ input: { id: decisionId } }),
    ...(initial ? { placeholderData: initial } : {}),
    meta: { ownErrorState: true },
    retry: (count, error) => !isGone(error) && count < 3,
  });
  return {
    data: decision.data,
    loading: decision.isPending,
    gone: isGone(decision.error),
    retry: () => void decision.refetch(),
  };
}

/** A decision a card in a chat or a list names, kept from the list it came with for a moment. */
export function useDecisionCard(
  decisionId: string,
  initial?: DecisionView,
): DecisionView | undefined {
  const { orpc } = useApi();
  const decision = useQuery({
    ...orpc.company.decision.queryOptions({ input: { id: decisionId } }),
    ...(initial ? { initialData: initial, staleTime: 30_000 } : {}),
    meta: { ownErrorState: true },
  });
  return decision.data;
}

/** How long typing rests before the search runs. */
const SEARCH_REST_MS = 300;

export type DecisionFilter = "all" | "waiting" | "decided";

/**
 * The Decisions screen's list and what narrows it: the words typed into the search, the filter,
 * and the decisions they keep, waiting ones first. `enabled` holds the reads back where no list
 * shows (a decision's own page on a phone).
 */
export function useDecisionBrowse({ enabled }: { enabled: boolean }) {
  const { orpc } = useApi();
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<DecisionFilter>("all");
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setQuery(typed.trim()), SEARCH_REST_MS);
    return () => clearTimeout(timer);
  }, [typed]);

  const waiting = useQuery({
    ...orpc.company.waiting.queryOptions(),
    enabled,
    meta: { ownErrorState: true },
  });
  const history = useInfiniteQuery({
    ...orpc.company.decisions.infiniteOptions({
      input: (cursor: string | undefined) => ({ status: "settled" as const, limit: 30, cursor }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.next ?? undefined,
    }),
    enabled,
    meta: { ownErrorState: true },
  });
  // The filter narrows a search on the server, so each page it reads is full of what shows.
  const foundStatus =
    filter === "waiting" ? "pending" : filter === "decided" ? "settled" : undefined;
  const found = useInfiniteQuery({
    ...orpc.company.decisions.infiniteOptions({
      input: (cursor: string | undefined) => ({ query, status: foundStatus, limit: 50, cursor }),
      initialPageParam: undefined,
      getNextPageParam: (page) => page.next ?? undefined,
    }),
    enabled: enabled && query !== "",
    meta: { ownErrorState: true },
  });

  const searching = query !== "";
  const status: "loading" | "error" | "ready" = searching
    ? found.isPending
      ? "loading"
      : found.isError
        ? "error"
        : "ready"
    : waiting.isPending || history.isPending
      ? "loading"
      : waiting.isError || history.isError
        ? "error"
        : "ready";
  const foundAll = found.data?.pages.flatMap((page) => page.decisions) ?? [];
  const waitingAll = searching
    ? foundAll.filter((view) => view.status === "pending")
    : (waiting.data?.decisions ?? []);
  const decidedAll = searching
    ? foundAll.filter((view) => view.status === "settled")
    : (history.data?.pages.flatMap((page) => page.decisions) ?? []);
  const shownWaiting = filter === "decided" ? [] : waitingAll;
  const shownDecided = filter === "waiting" ? [] : decidedAll;
  // The server counts every page, so the counts hold before the older pages are read.
  const counted = (searching ? found.data : history.data)?.pages[0]?.counts;
  const waitingCount = searching ? counted?.pending : waiting.data?.decisions.length;
  const decidedCount = counted?.settled;
  const known = (count: number | undefined) => (status === "ready" ? count : undefined);
  const paged = searching ? found : history;

  return {
    typed,
    setTyped,
    searching,
    filter,
    setFilter,
    /** On a phone, the search field under the title is open. */
    open,
    setOpen,
    status,
    retry: () => {
      if (searching) void found.refetch();
      else {
        void waiting.refetch();
        void history.refetch();
      }
    },
    waiting: shownWaiting,
    decided: shownDecided,
    counts: {
      all: known(
        waitingCount === undefined || decidedCount === undefined
          ? undefined
          : waitingCount + decidedCount,
      ),
      waiting: known(waitingCount),
      decided: known(decidedCount),
    },
    /** The decision the wide frame opens when none is named: the list's first. */
    first: shownWaiting[0] ?? shownDecided[0] ?? null,
    /** The next page of the history, or of what the search found. */
    older: {
      shown: (searching || filter !== "waiting") && paged.hasNextPage,
      busy: paged.isFetchingNextPage,
      load: () => void paged.fetchNextPage(),
    },
  };
}

type DecisionBrowse = ReturnType<typeof useDecisionBrowse>;

const Browse = createContext<DecisionBrowse | null>(null);

/** Shares the list's state from the Decisions layout with the pages under it. */
export const DecisionBrowseProvider = Browse.Provider;

export function useBrowse(): DecisionBrowse {
  const browse = useContext(Browse);
  if (!browse) throw new Error("useBrowse needs the Decisions layout around it.");
  return browse;
}

export interface DecisionGroup {
  key: "found" | "waiting" | "decided";
  title: string;
  count?: number;
  /** What the group says when it holds nothing. */
  empty: string;
  rows: DecisionView[];
}

/** The list as it is titled: what the search found, or what waits and then what was decided. */
/** Whether the company has no decision at all yet, so a page says it once in place of its lists. */
export const noDecisions = (browse: DecisionBrowse): boolean =>
  browse.status === "ready" &&
  !browse.searching &&
  browse.filter === "all" &&
  browse.waiting.length + browse.decided.length === 0 &&
  !browse.older.shown;

export function useDecisionGroups(browse: DecisionBrowse): DecisionGroup[] {
  const { t } = useTranslation();
  if (browse.searching)
    return [
      {
        key: "found",
        title: t("company.decisions.found"),
        empty: t("company.decisions.foundEmpty"),
        rows: [...browse.waiting, ...browse.decided],
      },
    ];
  const groups: DecisionGroup[] = [];
  if (browse.filter !== "decided")
    groups.push({
      key: "waiting",
      title: t("company.decisions.waiting"),
      ...(browse.counts.waiting ? { count: browse.counts.waiting } : {}),
      empty: t("company.decisions.waitingEmpty"),
      rows: browse.waiting,
    });
  if (browse.filter !== "waiting")
    groups.push({
      key: "decided",
      title: t("company.decisions.history"),
      empty: t("company.decisions.historyEmpty"),
      rows: browse.decided,
    });
  return groups;
}
