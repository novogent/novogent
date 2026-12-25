/**
 * What the desktop app shows of one company outside its page: the tray's items and the native
 * notes. The page works them out while it is loaded, and the app's main process while the company
 * has no page (apps/desktop/src/main/follower.ts), so both say the same things.
 */
import type { Bot } from "@novogent/api/schemas/bots";
import type { BotSpend, BudgetScope, BudgetState } from "@novogent/api/schemas/budget";
import type { DecisionView } from "@novogent/api/schemas/company";
import type { ReceivedRequest, SentRequest } from "@novogent/api/schemas/colleagues";
import { groupAsk, type Group } from "@novogent/api/schemas/groups";
import type { LaterMessage } from "@novogent/api/schemas/later";
import { conversationPlace } from "@novogent/api/schemas/conversation";
import {
  inQuietHours,
  levelHears,
  levelOf,
  type NotificationsOverview,
} from "@novogent/api/schemas/notifications";
import type { Reminder } from "@novogent/api/schemas/reminders";

import { budgetStanding, COMPANY_SCOPE } from "../company/budget.ts";
import { reminderPassed, requestOver, toAnswer } from "../company/colleagues.ts";
import { homeRosterRow, type RosterRow, type RosterSubtitle } from "../roster.ts";
import type { RosterWords } from "../roster-words.ts";
import { noteText, type NoteTranslate } from "./notes.ts";

export interface DesktopItem extends Pick<Bot, "hue" | "avatar" | "image"> {
  id: string;
  name: string;
  line: string;
  topic?: string | null;
}

export interface DesktopAttention {
  waiting: DesktopItem[];
  unread: DesktopItem[];
  /** The Bot quick chat opens: the company's main Bot, which takes the work nobody keeps. */
  quickChat: { id: string; name: string } | null;
}

export type DesktopNote = { title: string; body: string; silent?: boolean; eventId?: string } & (
  | {
      botId: string;
      topic?: string | null;
      /** A decision waiting for the person, with up to two answer buttons. */
      decision?: { id: string; actions: { id: string; label: string }[] };
      /** The button that denies having asked for the call the note is about. */
      notAsked?: string;
    }
  | { budget: BudgetScope }
  | { groupId: string }
  /** What a colleague asks, in For you with null, or the person's own request by its id. */
  | { colleagues: string | null }
);

/** The page a note opens. */
export function desktopNotePath(note: DesktopNote): string {
  if ("budget" in note) return "/company/budget";
  if ("colleagues" in note)
    return note.colleagues === null
      ? "/waiting"
      : `/colleagues?${new URLSearchParams({ open: note.colleagues })}`;
  if ("groupId" in note) return `/groups/${encodeURIComponent(note.groupId)}`;
  if (note.decision) return `/company/decisions/${encodeURIComponent(note.decision.id)}`;
  const chat = `/bots/${encodeURIComponent(note.botId)}`;
  return note.topic ? `${chat}?${new URLSearchParams({ topic: note.topic })}` : chat;
}

/** The person's choices that shape a note. */
export type NoteChoices = Pick<NotificationsOverview, "hideContent" | "quietHours" | "bots">;

/** The choices when the person's own cannot be read: nothing of a note's text shows. */
export const UNREAD_CHOICES: NoteChoices = {
  hideContent: true,
  quietHours: null,
  bots: { default: "all", bots: {} },
};

/** The shell shows a line in a menu or a note, so a long last message travels cut. */
const LINE_MAX = 240;

/** A Bot's line outside its page; `hideContent` leaves the kind of news and drops its text. */
function lineOf(
  line: RosterSubtitle,
  choices: NoteChoices,
  words: RosterWords,
  t: NoteTranslate,
): string {
  const hide = choices.hideContent;
  return (
    hide && line.kind === "message"
      ? t("notifications.note.replied")
      : hide && line.kind === "ask"
        ? words.need({ ...line.need, detail: null })
        : words.subtitle(line)
  ).slice(0, LINE_MAX);
}

/**
 * The Bots that need the person, for the tray and the badge, and the Bot quick chat opens. Those in
 * `putOff` ask something the person put off, so they are not counted until it is back.
 */
export function desktopAttention(
  rows: readonly RosterRow[],
  primaryId: string | null,
  choices: NoteChoices,
  words: RosterWords,
  t: NoteTranslate,
  putOff: ReadonlySet<string> = new Set(),
): DesktopAttention {
  const item = (row: RosterRow): DesktopItem => ({
    id: row.id,
    name: row.bot.name,
    line: lineOf(row.subtitle, choices, words, t),
    hue: row.bot.hue,
    avatar: row.bot.avatar,
    image: row.bot.image,
  });
  const quick = homeRosterRow(rows, primaryId)?.bot;
  return {
    waiting: rows.filter((row) => row.face === "waiting" && !putOff.has(row.id)).map(item),
    unread: rows.filter((row) => row.unread && row.face !== "waiting").map(item),
    quickChat: quick ? { id: quick.id, name: quick.name } : null,
  };
}

/** What a Bot's row asks the person for a note about, strongest first. */
type Need = "waiting" | "unread";

const needOf = (row: RosterRow): Need | null =>
  row.face === "waiting" ? "waiting" : row.unread ? "unread" : null;

/**
 * A note when a Bot starts waiting, or has an unread reply newer than the last one heard. A reply
 * that was already there, which shows as unread once the Bot stops working, is not new. The first
 * roster, which has to be a settled one, sets the start.
 */
export class RosterNews {
  /** Each Bot's need at the last roster, and the time and words of the last reply counted. */
  private told: {
    needs: Map<string, Need | null>;
    at: Map<string, number | null>;
    words: Map<string, string>;
  } | null = null;

  hear(
    rows: readonly RosterRow[],
    choices: NoteChoices,
    words: RosterWords,
    t: NoteTranslate,
  ): DesktopNote[] {
    const needs = new Map(rows.map((row) => [row.id, needOf(row)]));
    const state = this.told;
    if (!state) {
      this.told = { needs, at: new Map(rows.map((row) => [row.id, row.at])), words: new Map() };
      return [];
    }
    const before = state.needs;
    state.needs = needs;
    const silent = inQuietHours(choices.quietHours, Date.now());
    const notes: DesktopNote[] = [];
    for (const row of rows) {
      const need = needs.get(row.id) ?? null;
      if (need === "waiting") {
        if (before.get(row.id) === "waiting") continue;
      } else {
        // Every newer reply is counted once the Bot rests; only one the person has not read is
        // news, even while an older one is still unread. The chat on screen showed it.
        if (row.at === null || row.busy || state.at.get(row.id) === row.at) continue;
        state.at.set(row.id, row.at);
        if (need !== "unread" || row.stopped) continue;
        // A reply's time can move again once its stored copy is read; its words stay the same.
        const said = words.subtitle(row.subtitle);
        if (before.get(row.id) === "unread" && state.words.get(row.id) === said) continue;
        state.words.set(row.id, said);
      }
      if (!levelHears(levelOf(choices.bots, row.id), need === "waiting" ? "ask" : "reply"))
        continue;
      notes.push({
        botId: row.id,
        eventId: row.subtitle.kind === "ask" ? `ask:${row.subtitle.ask.id}` : `reply:${row.at}`,
        title: row.bot.name,
        body: lineOf(row.subtitle, choices, words, t),
        silent,
      });
    }
    return notes;
  }
}

/**
 * A note for each escalation that starts waiting, with the recommendation and one other option as
 * buttons. A Bot's request to have its computer taken over, or a review, gets a note that opens
 * its chat. What already waited at the first reading is on the Decisions screen and in the Hub.
 */
export class DecisionNews {
  private told: Set<string> | null = null;

  hear(
    decisions: readonly DecisionView[],
    choices: NoteChoices,
    botName: (id: string) => string,
    t: NoteTranslate,
  ): DesktopNote[] {
    const waiting = decisions.filter(
      (view) => view.kind === "escalation" || view.kind === "takeover" || view.kind === "review",
    );
    const known = this.told;
    this.told = new Set(waiting.map((view) => view.id));
    if (!known) return [];
    const silent = inQuietHours(choices.quietHours, Date.now());
    const { hideContent } = choices;
    const notes: DesktopNote[] = [];
    for (const view of waiting) {
      if (known.has(view.id) || !view.bot) continue;
      const kind = view.kind === "takeover" || view.kind === "review" ? view.kind : "decision";
      if (!levelHears(levelOf(choices.bots, view.bot), kind)) continue;
      const about = { botId: view.bot, botName: botName(view.bot), decisionId: view.id };
      if (kind !== "decision") {
        const text = noteText(
          kind === "review"
            ? { kind, ...about, title: view.title ?? "" }
            : { kind, ...about, step: view.title ?? "" },
          t,
          { hideContent },
        );
        // Opening it goes to the Bot's chat, whose card takes the verdicts or the computer over.
        if (text)
          notes.push({
            botId: view.bot,
            topic: view.topic,
            eventId: view.id,
            title: text.title,
            body: text.body,
            silent,
          });
        continue;
      }
      const recommended = view.options.find((option) => option.id === view.recommendation);
      const other = view.options.find((option) => option.id !== view.recommendation);
      const text = noteText(
        {
          kind,
          ...about,
          title: view.title ?? "",
          recommendation: recommended?.label ?? null,
          // An owner's action is allowed only where its whole call shows, which a note has no room for.
          actions: view.data?.action
            ? []
            : [recommended, other].filter((option) => option !== undefined),
        },
        t,
        { hideContent },
      );
      if (!text) continue;
      notes.push({
        botId: view.bot,
        eventId: view.id,
        title: text.title,
        body: text.body.slice(0, LINE_MAX),
        silent,
        decision: { id: view.id, actions: text.actions ?? [] },
      });
    }
    return notes;
  }
}

/** A server's clock may run this much ahead of the computer's when it says a reminder is due. */
const CLOCK_SLACK_MS = 5000;

/** A note when the time of a message the person asked to be reminded of comes. */
export class ReminderNews {
  private told: Set<string> | null = null;

  hear(reminders: readonly Reminder[], choices: NoteChoices, t: NoteTranslate): DesktopNote[] {
    const now = Date.now();
    const due = reminders.filter(({ remindAt }) => remindAt <= now + CLOCK_SLACK_MS);
    const known = this.told;
    const keyOf = ({ id, remindAt }: Reminder) => `${id}:${remindAt}`;
    this.told = new Set(due.map(keyOf));
    if (!known) return [];
    const silent = inQuietHours(choices.quietHours, now);
    const { hideContent } = choices;
    const notes: DesktopNote[] = [];
    for (const reminder of due) {
      const { id, chat, rowId, text } = reminder;
      const place = conversationPlace(chat);
      if (!place || known.has(keyOf(reminder))) continue;
      const about = { botId: "", botName: "", forUser: "" } as const;
      const said = noteText({ kind: "reminder", ...about, id, chat, rowId, text }, t, {
        hideContent,
      });
      if (!said) continue;
      const note = {
        eventId: keyOf(reminder),
        title: said.title,
        body: said.body.slice(0, LINE_MAX),
        silent,
      };
      notes.push(
        place.kind === "group"
          ? { ...note, groupId: place.groupId }
          : { ...note, botId: place.botId, topic: place.topic },
      );
    }
    return notes;
  }
}

/** A note when a message the person set for later could not go; the chat it is in says more. */
export class LaterNews {
  private told: Set<string> | null = null;

  hear(messages: readonly LaterMessage[], choices: NoteChoices, t: NoteTranslate): DesktopNote[] {
    const unsent = messages.filter(({ state }) => state === "unsent");
    const known = this.told;
    const keyOf = ({ id, sendAt }: LaterMessage) => `later:${id}:${sendAt}`;
    this.told = new Set(unsent.map(keyOf));
    if (!known) return [];
    const silent = inQuietHours(choices.quietHours, Date.now());
    return unsent.flatMap((message): DesktopNote[] => {
      const { id, chat, text, problem } = message;
      const place = conversationPlace(chat);
      if (!place || !problem || known.has(keyOf(message))) return [];
      const said = noteText(
        { kind: "unsent", botId: "", botName: "", forUser: "", id, problem, text },
        t,
        { hideContent: choices.hideContent },
      );
      if (!said) return [];
      const note = {
        eventId: keyOf(message),
        title: said.title,
        body: said.body.slice(0, LINE_MAX),
        silent,
      };
      return place.kind === "group"
        ? [{ ...note, groupId: place.groupId }]
        : [{ ...note, botId: place.botId, topic: place.topic }];
    });
  }
}

/** A note when a Bot in one of the person's groups starts waiting for their OK. */
export class GroupNews {
  private told: Set<string> | null = null;

  hear(
    groups: readonly Group[],
    choices: NoteChoices,
    botName: (id: string) => string,
    t: NoteTranslate,
  ): DesktopNote[] {
    const known = this.told;
    const next = new Set<string>();
    const silent = inQuietHours(choices.quietHours, Date.now());
    const notes: DesktopNote[] = [];
    for (const { id: groupId, name: group, members, createdAt, approvals = [] } of groups)
      for (const approval of approvals) {
        const { botId } = approval;
        const eventId = `ask:${groupId}:${approval.id}`;
        next.add(eventId);
        if (!known || known.has(eventId)) continue;
        if (!levelHears(levelOf(choices.bots, botId), "groupAsk")) continue;
        const room = { id: groupId, botIds: members.map((each) => each.botId), createdAt };
        const about = { botId, botName: botName(botId), group, room };
        const said = noteText({ kind: "groupAsk", ...about, ask: groupAsk(approval) }, t, {
          hideContent: choices.hideContent,
        });
        if (!said) continue;
        const body = said.body.slice(0, LINE_MAX);
        notes.push({ groupId, eventId, title: said.title, body, silent });
      }
    this.told = next;
    return notes;
  }
}

/**
 * A note when a colleague asks the person for something, a day before its time while it is open,
 * and when the person's own request is over.
 */
export class ColleagueNews {
  private told: Set<string> | null = null;

  hear(
    received: readonly ReceivedRequest[],
    sent: readonly SentRequest[],
    choices: NoteChoices,
    t: NoteTranslate,
  ): DesktopNote[] {
    const now = Date.now() + CLOCK_SLACK_MS;
    const known = this.told;
    const next = new Set<string>();
    const silent = inQuietHours(choices.quietHours, now);
    const notes: DesktopNote[] = [];
    const say = (key: string, open: string | null, given: ColleagueFact) => {
      next.add(key);
      if (!known || known.has(key)) return;
      const fact = { kind: "colleagues", botId: "", botName: "", forUser: "", ...given } as const;
      const said = noteText(fact, t, { hideContent: choices.hideContent });
      if (!said) return;
      const body = said.body.slice(0, LINE_MAX);
      notes.push({ colleagues: open, eventId: key, title: said.title, body, silent });
    };
    for (const request of received) {
      const { id, title, from } = request;
      const about = { id, title, who: from.name };
      if (!toAnswer(request, now)) {
        next.add(`colleagues:asked:${id}`);
        continue;
      }
      say(`colleagues:asked:${id}`, null, { ...about, event: "asked" });
      if (request.due > now && reminderPassed(request, now))
        say(`colleagues:remind:${id}`, null, { ...about, event: "remind" });
    }
    for (const request of sent) {
      if (request.withdrawn || !requestOver(request, now)) continue;
      const { id, title, answers } = request;
      const answered = answers.filter(({ state }) => state === "answered").length;
      const people = answers.length;
      say(`colleagues:closed:${id}`, id, { id, title, people, answered, event: "closed" });
    }
    this.told = new Set([...(known ?? []), ...next]);
    return notes;
  }
}

type ColleagueFact = { id: string; title: string } & (
  | { event: "asked" | "remind"; who: string }
  | { event: "closed"; people: number; answered: number }
);

/**
 * A note when a budget starts telling people or stops Bots, as Web Push tells the browsers: a
 * Bot's own budget is about that Bot, a team's and the company's about no one Bot. What already
 * held at the first reading is on the Budget screen.
 */
export class BudgetNews {
  private told: Set<string> | null = null;

  hear(
    data: BudgetState,
    choices: NoteChoices,
    botName: (id: string) => string,
    t: NoteTranslate,
    language: string,
  ): DesktopNote[] {
    const news = new Map<
      string,
      { event: "warned" | "stopped"; scope: BudgetScope; plan?: BotSpend["stopPlan"] }
    >();
    const add = (event: "warned" | "stopped", scope: BudgetScope) =>
      news.set(JSON.stringify([event, scope.botId, scope.team]), { event, scope });
    for (const scope of data.warned) add("warned", scope);
    for (const bot of data.bots) {
      if (bot.stoppedBy === "company") add("stopped", COMPANY_SCOPE);
      else if (bot.stoppedBy === "team") add("stopped", { botId: null, team: bot.stopTeam });
      else if (bot.stoppedBy === "bot") add("stopped", { botId: bot.botId, team: null });
      else if (bot.stopPlan)
        news.set(JSON.stringify(["plan", bot.stopPlan.name, bot.stopPlan.resetsAt]), {
          event: "stopped",
          scope: COMPANY_SCOPE,
          plan: bot.stopPlan,
        });
    }
    const known = this.told;
    this.told = new Set(news.keys());
    if (!known) return [];
    const silent = inQuietHours(choices.quietHours, Date.now());
    const notes: DesktopNote[] = [];
    for (const [key, { event, scope, plan }] of news) {
      if (known.has(key)) continue;
      const { botId, team } = scope;
      if (!levelHears(levelOf(choices.bots, botId ?? ""), "budget")) continue;
      const standing = budgetStanding(data, scope);
      if (!standing.rule && !plan) continue;
      const text = noteText(
        {
          kind: "budget",
          botId: botId ?? "",
          botName: botId ? botName(botId) : "",
          team: team ?? "",
          teamName: data.teams.find((each) => each.lead === team)?.name ?? "",
          event,
          spentCents: standing.spentCents,
          limitCents: standing.rule?.limitCents ?? 0,
          plan: plan ?? null,
        },
        t,
        { hideContent: choices.hideContent, language },
      );
      if (!text) continue;
      notes.push({
        title: text.title,
        body: text.body.slice(0, LINE_MAX),
        silent,
        budget: { botId, team },
        eventId: plan
          ? key
          : `${data.month}:${event}:${standing.rule?.limitCents}:${standing.rule?.warnPercent}`,
      });
    }
    return notes;
  }
}
