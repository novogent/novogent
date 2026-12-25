import { PERSON_SOURCES } from "@novogent/hermes";
import { BOT_CHAT, solePerson, type Conversations } from "@novogent/auth/conversations";
import type { Database } from "@novogent/db";

import type { Board, BoardCard } from "../schemas/board";
import type { BudgetMonth, BudgetState } from "../schemas/budget";
import type { Ask } from "../schemas/chat";
import type { DecisionView } from "../schemas/company";
import { conversationPlace } from "../schemas/conversation";
import type { GoalsState, Measurement, WorkItem } from "../schemas/goals";
import type { SharedConversation } from "@novogent/auth/shared-conversations";
import type { GroupsEvent } from "../schemas/groups";
import type { HubBoard } from "../schemas/hub";
import type { NoteFact } from "../schemas/notifications";
import type { Organization } from "../schemas/organization";
import type { Scorecard } from "../schemas/reports";
import { ruleChangeSchema } from "../schemas/rules";
import {
  RESTING,
  type CallerRoster,
  type RosterBot,
  type RosterWork,
  type SharedRoster,
  type SharedRosterBot,
} from "../schemas/roster";
import { noSuchBot, type Access } from "./access";

// What a caller may see of records that hold more than one Bot (ADR-029). Each filter runs before
// the record leaves the server, so a client never receives a Bot it has to hide.

/** Whether the caller works with the Bot, by talking to it or by giving it work. */
export const worksWith = (access: Access, botId: string): boolean =>
  access.may(botId, "message") || access.may(botId, "assign");

/**
 * What the caller holds: their conversations by Bot, the groups they take part in, and whether they
 * are the only person here.
 */
export interface Held {
  alone: boolean;
  by: ReadonlyMap<string, Conversations>;
  rooms: ReadonlySet<string>;
}

/**
 * An open ask with what the caller may answer it with, as `respondToAsk` accepts it: only whoever
 * manages the Bot allows a step for good, or for the whole of a conversation others read too, and
 * gives the Bot a key or a login. To anyone else such an ask is `forManager`.
 */
export function askFor(access: Access, botId: string, ask: Ask, shared: boolean): Ask {
  if (access.may(botId, "manage")) return ask;
  if (ask.kind === "approval") {
    const withheld = shared ? ["always", "session"] : ["always"];
    return { ...ask, choices: ask.choices.filter((choice) => !withheld.includes(choice)) };
  }
  if (ask.kind !== "secret" && ask.kind !== "login") return ask;
  const waiting = { ...ask, forManager: true as const };
  return waiting;
}

/**
 * Work as the caller reads it: a chat or a group that is not theirs is a chat without a title, one
 * of their topics names it, and a task or a routine has its name for whoever may give the Bot work.
 */
function workOf(
  work: RosterWork,
  mayGive: boolean,
  own: (session: string | undefined) => boolean,
  inRoom: (groupId: string | null) => boolean,
): RosterWork {
  if (work.kind === "group" && !inRoom(work.groupId))
    return { ...work, kind: "chat", title: null, groupId: null };
  if (work.kind === "task") return mayGive ? work : { ...work, title: null, card: null };
  if (work.kind === "routine") return mayGive ? work : { ...work, title: null };
  if (work.kind !== "chat") return work;
  const { session, ...shown } = work;
  if (!own(session)) return { ...shown, title: null };
  const here = session !== undefined && PERSON_SOURCES.has(work.source ?? "");
  return here ? { ...shown, topic: session } : shown;
}

/**
 * A Bot with the caller's own conversation in place of the Bot Chat, or, where they may not talk to
 * it, with who it is and nothing of its conversations.
 */
function rowFor(access: Access, row: SharedRosterBot, { alone, by, rooms }: Held): RosterBot {
  const { people, ...shown } = row;
  if (!access.may(row.bot.id, "message"))
    return { ...shown, last: null, elsewhere: [], live: RESTING };
  const held = by.get(row.bot.id);
  const main = held?.main ?? null;
  const mine = main === BOT_CHAT ? row : people.find(({ session }) => session === main);
  const own = (session: string | undefined) =>
    alone ||
    (session !== undefined &&
      (held?.topics.has(session) === true || held?.shared.has(session) === true));
  const inRoom = (groupId: string | null) => alone || (groupId !== null && rooms.has(groupId));
  const live = mine?.live ?? RESTING;
  return {
    ...shown,
    // A main conversation has one reader.
    live: { ...live, asks: live.asks.map((ask) => askFor(access, row.bot.id, ask, false)) },
    last: mine?.last ?? null,
    elsewhere: row.elsewhere.map((work) =>
      workOf(work, access.may(row.bot.id, "assign"), own, inRoom),
    ),
  };
}

/**
 * The roster of the caller's visible Bots. `primaryId` is the Bot they chose for their home, and
 * `carriesOn` when each Bot goes on by itself with a reply it owes them.
 */
export function rosterFor(
  access: Access,
  roster: SharedRoster,
  primaryId: string | null,
  held: Held,
  carriesOn: ReadonlyMap<string, number> = new Map(),
): CallerRoster {
  const bots = roster.bots
    .filter(({ bot }) => access.sees(bot.id))
    .map((row) => {
      const carriesOnAt = carriesOn.get(row.bot.id);
      return {
        ...rowFor(access, row, held),
        can: access.on(row.bot.id),
        ...(carriesOnAt !== undefined && access.may(row.bot.id, "message") ? { carriesOnAt } : {}),
      };
    });
  const filed = new Set(bots.map(({ sectionId }) => sectionId));
  return {
    ...roster,
    bots,
    sections: access.owner ? roster.sections : roster.sections.filter(({ id }) => filed.has(id)),
    canSort: access.owner && roster.canSort,
    primaryId,
    canMake: access.allows("makeBots"),
    owner: access.owner,
  };
}

/** The chart with every person and the visible Bots; a line to a hidden Bot reads as no line. */
export function chartFor(access: Access, chart: Organization): Organization {
  return {
    ...chart,
    members: chart.members
      .filter(({ key }) => access.seesMember(key))
      .map((member) =>
        member.reportsTo && !access.seesMember(member.reportsTo)
          ? { ...member, reportsTo: null }
          : member,
      ),
    teams: chart.teams.filter((lead) => access.seesMember(lead)),
  };
}

/**
 * A card is for whoever may give its Bot work, also after it was taken off that Bot: what the Bot
 * wrote on it stays. One no Bot ever held is for everyone, and one whose Bot is gone for the owners,
 * who give it to another, so no work is lost.
 */
export function seesCard(
  access: Access,
  card: Pick<BoardCard, "botId"> & Partial<Pick<BoardCard, "transferTo" | "leftBy" | "maker">>,
): boolean {
  // While another Bot checks the work, it stays with whoever may give its maker work.
  if (card.maker && access.may(card.maker, "assign")) return true;
  const holder = card.transferTo ?? card.botId ?? card.leftBy;
  if (holder === undefined) return true;
  if (holder === null) return access.owner;
  return access.may(holder, "assign") || (access.owner && !access.sees(holder));
}

export const boardFor = (access: Access, board: Board): Board => ({
  ...board,
  columns: board.columns.map(({ status, cards }) => ({
    status,
    cards: cards.filter((card) => seesCard(access, card)),
  })),
});

/** A value stays for everyone, because a goal is the company's; the Bot that read it may not. */
function measuredFor<M extends Measurement | null>(access: Access, read: M): M {
  if (!read || read.by.kind !== "bot" || !read.by.id || access.sees(read.by.id)) return read;
  return {
    ...read,
    by: { ...read.by, id: null },
    note: null,
    sourceFile: read.sourceFile.includes(read.by.id) ? "" : read.sourceFile,
  };
}

/** A goal's work as the board shows it: only the cards of Bots the caller may give work. */
const workFor = (access: Access, work: readonly WorkItem[]): WorkItem[] =>
  work
    .filter((item) => seesCard(access, { botId: item.assignee }))
    .map((item) =>
      item.assignedBy && !access.sees(item.assignedBy) ? { ...item, assignedBy: null } : item,
    );

/** Every goal and project, since they are the company's, with the work and Bots the caller may see. */
export const goalsFor = (access: Access, state: GoalsState): GoalsState => ({
  ...state,
  goals: state.goals.map((goal) => ({
    ...goal,
    thisWeek: measuredFor(access, goal.thisWeek),
    lastWeek: measuredFor(access, goal.lastWeek),
    recent: goal.recent.map((read) => measuredFor(access, read)),
    projects: goal.projects.map((project) => ({ ...project, work: workFor(access, project.work) })),
    work: workFor(access, goal.work),
  })),
});

export const scorecardFor = (access: Access, card: Scorecard): Scorecard => ({
  ...card,
  lines: card.lines.map((line) => ({
    ...line,
    thisWeek: measuredFor(access, line.thisWeek),
    lastWeek: measuredFor(access, line.lastWeek),
  })),
});

export const hubFor = (access: Access, board: HubBoard): HubBoard => ({
  ...board,
  blocked: board.blocked
    .filter((card) => seesCard(access, card))
    .map((card) => {
      if (!card.later) return card;
      const later = card.later.filter((each) => seesCard(access, each));
      const hidden = card.later.length - later.length;
      return { ...card, later, ...(hidden > 0 ? { laterHidden: hidden } : {}) };
    }),
  working: board.working.filter((card) => seesCard(access, card)),
});

/** The Bots whose decisions the caller may read, and those among them whose cards they may. */
export const worksWithBots = (access: Access): { bots: string[]; work: string[] } => {
  const work = access.bots("assign");
  return { bots: [...access.bots("message").union(work)], work: [...work] };
};

/**
 * Whose own conversations the call may read about: the caller's, or for work nobody sits in those of
 * the only person here, who has nobody to keep them from. A turn nobody stands behind may carry the
 * words of somebody without an account, so it reads about none.
 */
export const viewerOf = async (db: Database, access: Access): Promise<string | null> =>
  access.person?.id ?? (access.unasked ? null : await solePerson(db));

/**
 * A decision is for whoever works with its Bot, one about a card for whoever sees the card, and one
 * from a person's own conversation for them. One that asks for an owner is for every owner too.
 */
export function seesDecision(
  access: Access,
  decision: Pick<DecisionView, "bot" | "cardId"> &
    Partial<Pick<DecisionView, "kind">> & { forUser: string | null; data?: unknown },
  viewer: string | null,
): boolean {
  const { data } = decision;
  const forOwner =
    typeof data === "object" && data !== null && "forOwner" in data && data.forOwner === true;
  if (forOwner && access.owner) return true;
  // A changed rule is for whoever answers for it, and for an owner who opens it from the rules. One
  // a Bot proposes for a person's own work is that person's alone.
  if (decision.kind === "rule") {
    const own = ruleChangeSchema.safeParse(data).data?.scope === "person";
    return (access.owner && !own) || (decision.forUser !== null && decision.forUser === viewer);
  }
  if (decision.bot === null || (decision.forUser && decision.forUser !== viewer)) return false;
  return decision.cardId ? access.may(decision.bot, "assign") : worksWith(access, decision.bot);
}

/** A card a Bot raised is for the same people as a decision of its would be. */
export const seesRaised = (
  access: Access,
  { botId, taskId, forUser }: { botId: string; taskId: string | null; forUser: string | null },
  viewer: string | null,
): boolean => seesDecision(access, { bot: botId, cardId: taskId, forUser }, viewer);

/** What a Bot tells the people who use it, beside the person a note names. */
const OF_USE: ReadonlySet<NoteFact["kind"]> = new Set([
  "takeover",
  "routine",
  "routineFailed",
  "decision",
  "review",
  "card",
]);

/**
 * Whether a note may tell the person `fact`, by the right that opens what it is about. What a Bot
 * writes or asks in a conversation is for whoever reads that conversation: `own` is what the person
 * holds of the Bot, and `rooms` the groups they take part in, as `openRooms` answered it.
 */
export function hearsOf(
  access: Access,
  fact: NoteFact,
  own: Conversations,
  rooms: ReadonlyMap<string, unknown>,
): boolean {
  if (fact.kind === "decision" && fact.forOwner && access.owner) return true;
  if (fact.kind === "rule" || fact.kind === "rulesWaiting")
    return fact.forOwner ? access.owner : fact.forUser === access.person?.id;
  if (fact.kind === "plea") return access.owner;
  if (fact.kind === "repair")
    return access.owner && (fact.forOwner === true || fact.forUser === access.person?.id);
  if ("forUser" in fact && fact.forUser !== access.person?.id) return false;
  if (OF_USE.has(fact.kind) && !access.uses(fact.botId)) return false;
  if ("onCard" in fact && !access.may(fact.botId, "assign")) return false;
  switch (fact.kind) {
    case "botLeft":
      return access.owner;
    case "ruleSettled":
    case "unsent":
    case "colleagues":
    case "test":
      return true;
    case "reminder": {
      const place = conversationPlace(fact.chat);
      return place?.kind !== "chat" || access.may(place.botId, "talk");
    }
    case "reply":
    case "replyFailed":
    case "ask":
    case "working":
      if (fact.topic === undefined)
        return access.may(fact.botId, "message") && own.main === (fact.session ?? BOT_CHAT);
      if (own.shared.has(fact.topic)) return access.may(fact.botId, "share");
      return access.may(fact.botId, "message") && own.topics.has(fact.topic);
    case "call":
      if (fact.topic !== undefined && own.shared.has(fact.topic))
        return access.may(fact.botId, "share");
      return (
        access.may(fact.botId, "message") &&
        (fact.topic === undefined || own.topics.has(fact.topic))
      );
    case "groupReply":
    case "groupAsk":
    case "named":
      return rooms.has(fact.room.id);
    case "takeover":
      return access.may(fact.botId, "message");
    case "routine":
    case "routineFailed":
    case "cardQuiet":
      return access.may(fact.botId, "assign");
    case "decision":
    case "review":
    case "card":
      return worksWith(access, fact.botId);
    case "budget":
      // Only who may change a limit on work can do anything about it.
      if (fact.limit && !access.allows("budget")) return false;
      if (fact.botId) return access.sees(fact.botId);
      return fact.team === "" || access.seesMember(fact.team);
  }
}

/**
 * The groups the caller takes part in, `open` as `openRooms` answered it, and those they may only
 * delete, `closed` as `closedRooms` did. A closed one is named field by field, so nothing said in
 * it, who read it or when it last moved goes out, a field added later included.
 */
export const groupsFor = (
  event: GroupsEvent,
  open: ReadonlyMap<string, SharedConversation | null>,
  closed: ReadonlySet<string>,
): GroupsEvent => ({
  ...event,
  groups: event.groups.flatMap((group) => {
    const { id, name, members, createdAt } = group;
    if (!closed.has(id)) return open.has(id) ? [group] : [];
    const still = { at: createdAt, seq: 0, working: false, waiting: false, recent: [] };
    return [{ id, name, members, createdAt, ...still, closed: true as const }];
  }),
});

function monthFor(access: Access, month: BudgetMonth): BudgetMonth {
  const seen = (scope: { botId: string | null; team: string | null }) =>
    (scope.botId === null || access.sees(scope.botId)) &&
    (scope.team === null || access.seesMember(scope.team));
  const bots = month.bots.filter(({ botId }) => access.sees(botId));
  return {
    ...month,
    rules: month.rules.filter(seen),
    warned: month.warned.filter(seen),
    bots: bots.map((bot) =>
      bot.stopTeam && !access.seesMember(bot.stopTeam) ? { ...bot, stopTeam: null } : bot,
    ),
    // A team's total adds up its Bots, so it is shown only to someone who sees each of them.
    teams: month.teams.filter(
      (team) =>
        access.seesMember(team.lead) && team.bots.every((botId: string) => access.sees(botId)),
    ),
    memorySpent: 0,
    appsSpent: 0,
    spent: bots.reduce((sum, { spent }) => sum + spent, 0),
  };
}

/**
 * The budget as the caller may read it: all of it for an owner, else the Bots they see, with the
 * company's own total for whoever may change the budgets.
 */
export function budgetFor(access: Access, state: BudgetState): BudgetState {
  if (access.owner) return state;
  const whole = (month: BudgetMonth) =>
    access.allows("budget")
      ? { spent: month.spent, memorySpent: month.memorySpent, appsSpent: month.appsSpent }
      : {};
  return {
    ...state,
    ...monthFor(access, state),
    ...whole(state),
    rules: state.rules.filter(
      ({ botId, team }) =>
        (botId === null || access.sees(botId)) && (team === null || access.seesMember(team)),
    ),
    missing: state.missing.filter((botId) => access.sees(botId)),
    delivery: state.delivery.filter(({ botId }) => access.sees(botId)),
    pausedTeams: state.pausedTeams.filter(({ team }) => access.seesMember(team)),
    previous: state.previous && { ...monthFor(access, state.previous), ...whole(state.previous) },
  };
}

/** Refuses a record of a Bot the caller does not work with, in the words of a Bot that is not there. */
export function requireWorksWith(access: Access, botId: string): void {
  if (!worksWith(access, botId)) throw noSuchBot();
}
