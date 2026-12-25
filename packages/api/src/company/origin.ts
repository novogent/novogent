import { readLinks } from "@novogent/auth/bot-access";
import { readShared, readSharedOne, sharedTopicsOf } from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import { botConversation } from "@novogent/db/schema/conversations";
import { workLink } from "@novogent/db/schema/goals";
import { botBinding } from "@novogent/db/schema/installations";
import { groups, kanban, ROOM_SOURCE, routineHooks, routines, teammates } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { accessFor, accessOf, type Access } from "../access/access";
import {
  askerId,
  askerOf,
  authorityOf,
  recordNewAuthority,
  standingBehind,
  standingOf,
  type Asker,
} from "../access/authority";
import type { BotCaller, Person, ServerContext } from "../context";
import { profileNameSchema } from "../schemas/bots";
import {
  runHookAction,
  runMemoryAction,
  runRoutineAction,
  runTeammateAction,
} from "./ability-dispatch";
import { notesFolder, requireApart } from "./apart";
import { holdsBotChat } from "./routine-results";
import { activeBinding } from "./bindings";
import type { Run, Sender } from "./callbacks";
import { BOT_CHAT, deletedTopics, holderOf, solePerson } from "@novogent/auth/conversations";
import { seesCard, worksWith } from "../access/filters";
import { isMemoryReview } from "../memory/review";
import { CardGone, CardRefused } from "./board";
import { companyCard, takeOver, workerCardId } from "./company-board";
import { ToolRefusal } from "./desk";
import { senderPerson } from "./messaging-accounts";
import { reviewOf } from "./reports";
import { inSharedTopic, isOwnConversation } from "./shared";
import { cardStands } from "./standing-work";
import {
  approveMessage,
  askedThrough,
  keepQuestion,
  MESSAGE_MS,
  nameMessage,
  questionOf,
  tiedSubmission,
  turnPerson,
} from "./turn";

// Who a Bot's turn acts for (ADR-029). The plugin says which turn, routine or card a call belongs
// to, as Hermes told it; nothing the model writes takes part.

/** The turn a call belongs to, as the plugin's envelope names it. */
export interface TurnRef {
  session?: string | null | undefined;
  turn?: string | null | undefined;
  run?: Run | null | undefined;
  sender?: Sender | null | undefined;
}

/** The person a routine's work is for, or null when nobody is on record. */
async function routinePerson(
  source: ServerContext,
  botId: string,
  routineId: string,
): Promise<string | null> {
  const own = await authorityOf(source.db, { kind: "routine", botId, routineId });
  if (own !== undefined) return own;
  // Novogent schedules its reviews itself, for the owner who chose the Bot that writes them.
  const chosenBy = await authorityOf(source.db, { kind: "reviews", botId });
  if (!chosenBy) return null;
  const found = await runRoutineAction(source, botId, { op: "get", routineId });
  return found.op === "get" && reviewOf(found.value.job) ? chosenBy : null;
}

/**
 * Whether a webhook may start the routine, now that its run is on its way. Such a run reads what the
 * sender put in the call, and Hermes does not say which run was started by one, so all of them count,
 * and so does a routine whose webhook cannot be read now. `kept`: an earlier result is read, which
 * a call may have started before its webhook was turned off.
 */
async function startedFromOutside(
  source: ServerContext,
  botId: string,
  routineId: string,
  kept: boolean,
) {
  const read = await runHookAction(source, botId, { op: "read", routineId }).catch(() => null);
  if (read?.op !== "read" || read.result.status !== "ok") return true;
  return kept ? read.result.hook !== null : read.result.hook?.on === true;
}

/**
 * Whether the routine's runs may read words somebody outside wrote: what started it, or the result
 * of a routine it starts from. What cannot be read counts as such; a deleted routine brings nothing.
 */
async function readsOutsideWords(
  source: ServerContext,
  botId: string,
  routineId: string,
  seen: Set<string>,
): Promise<boolean> {
  if (seen.has(routineId)) return false;
  seen.add(routineId);
  const found = await runRoutineAction(source, botId, { op: "get", routineId }).catch(() => null);
  if (found?.op === "error" && found.code === "NOT_FOUND" && seen.size > 1) return false;
  if (found?.op !== "get") return true;
  const recorded = await standingBehind(source.db, { kind: "routine", botId, routineId });
  if (recorded !== null && typeof recorded === "object") return true;
  if (found.value.starts) return true;
  const reads = routines.readsFirst(found.value.job);
  if (await startedFromOutside(source, botId, routineId, reads.own || seen.size > 1)) return true;
  for (const from of reads.others)
    if (await readsOutsideWords(source, botId, from, seen)) return true;
  return false;
}

/**
 * Whose rights a run acts with, or null: nobody is on record, or the card is another Bot's by now. A
 * routine a webhook starts, or one that reads such a routine's result, has its person's without
 * `manage`.
 */
async function runAsker(source: ServerContext, botId: string, run: Run): Promise<Asker> {
  if (run.kind === "card") {
    const cardId = await workerCardId(source, botId, run.id);
    const asker = await standingBehind(source.db, { kind: "card", cardId });
    return asker && (await companyCard(source, cardId)).botId === botId ? asker : null;
  }
  const userId = await routinePerson(source, botId, run.id);
  if (!userId) return null;
  const outside = await readsOutsideWords(source, botId, run.id, new Set());
  return outside ? { userId, outside: true } : userId;
}

/**
 * The turn of the person who wrote its message. In a conversation others read too, the Bot has the
 * writer's rights and opens nothing of theirs, since everybody there reads what it answers. In
 * another person's own conversation the turn is nobody's: its earlier words are that person's.
 */
export async function personsTurn(
  source: ServerContext,
  botId: string,
  session: string,
  person: Person,
): Promise<BotCaller> {
  if (await inSharedTopic(source, botId, session))
    return { profile: botId, person: null, work: { userId: person.id, shared: true } };
  const own =
    (await solePerson(source.db)) === person.id ||
    (await isOwnConversation(source, botId, person.id, session));
  return { profile: botId, person: own ? person : null };
}

/**
 * Whose rights a Bot acts on finished work with, when Hermes starts its turn with a routine's result
 * or with the note that a card it gave out ended: those of the person that work runs for, in their
 * own conversation alone, since the turn goes on from the words there. A routine's result is kept as
 * a question, which the calls after this one read.
 */
async function resultAsker(
  source: ServerContext,
  botId: string,
  submission: string | null,
  session: string,
): Promise<Asker> {
  const { db } = source;
  const card = teammates.wakingCard(submission);
  if (card) {
    const cardId = await workerCardId(source, botId, card);
    const asker = (await standingBehind(db, { kind: "card", cardId })) ?? null;
    const userId = askerId(asker);
    const own =
      userId !== null &&
      ((await solePerson(db)) === userId ||
        (await isOwnConversation(source, botId, userId, session)));
    return own ? asker : null;
  }
  const key = teammates.deliveryOf(submission);
  if (!key || !teammates.HERMES_DELIVERY.test(key)) return null;
  const found = await runRoutineAction(source, botId, { op: "resultOf", key });
  if (found.op !== "resultOf" || !found.value.routineId) return null;
  const asker = await runAsker(source, botId, { kind: "routine", id: found.value.routineId });
  const userId = askerId(asker);
  if (!asker || !userId || !(await holdsBotChat(db, botId, userId))) return null;
  keepQuestion(db, key, {
    bot: botId,
    standing: asker,
    line: [],
    until: Date.now() + MESSAGE_MS,
  });
  return asker;
}

/**
 * Whose rights a Bot answers a teammate's question or takes up finished work with: those of whoever
 * stood behind the asking turn or the work, while they may give this Bot work themselves. Null
 * leaves the turn nobody's.
 */
async function questionAsker(
  source: ServerContext,
  botId: string,
  submission: string | null,
  session: string | null | undefined,
): Promise<Asker> {
  const question = await questionOf(source.db, botId, submission);
  const asker = question
    ? question.standing
    : session
      ? await resultAsker(source, botId, submission, session)
      : null;
  const userId = askerId(asker);
  return userId && (await accessFor(source, userId)).may(botId, "assign") ? asker : null;
}

/** The Bot's turn as the caller of a procedure: its person, the one its work is for, or nobody. */
export async function turnCaller(
  source: ServerContext,
  botId: string,
  { session, turn, run, sender }: TurnRef,
  proof: () => Promise<string | null>,
): Promise<BotCaller> {
  const started =
    session && turn
      ? await tiedSubmission(source.db, { botId, session, turn }, proof).catch(() => null)
      : null;
  const person = await turnPerson(source.db, async () => started);
  if (person && session) return personsTurn(source, botId, session, person);
  const asker = await (
    run
      ? runAsker(source, botId, run)
      : sender && session && !started
        ? senderPerson(source, botId, session, sender)
        : questionAsker(source, botId, started, session)
  ).catch(() => null);
  const work = typeof asker === "string" ? { userId: asker } : asker;
  if (!work) return { profile: botId, person: null };
  const line = run
    ? await handedOverBy(source, botId, run)
    : await askedThrough(source.db, botId, { session, turn });
  return { profile: botId, person: null, work, ...(line?.length ? { line } : {}) };
}

/** The Bot that handed a run's card over with `assign_work`; none for a person's card or a routine. */
async function handedOverBy(source: ServerContext, botId: string, run: Run): Promise<string[]> {
  if (run.kind !== "card") return [];
  const [link] = await source.db
    .select({ by: workLink.assignedBy })
    .from(workLink)
    .where(eq(workLink.cardId, await workerCardId(source, botId, run.id)));
  return link?.by && link.by !== botId ? [link.by] : [];
}

/** The account a routine or a card runs for; null when nobody is on record. */
export const runPerson = async (
  source: ServerContext,
  botId: string,
  run: Run,
): Promise<string | null> => askerId(await runAsker(source, botId, run).catch(() => null));

/**
 * Whether the routine or card may go on: false once the person it runs for may no longer give this
 * Bot work. One with nobody on record goes on and only reads.
 */
export async function runStands(source: ServerContext, botId: string, run: Run): Promise<boolean> {
  if (run.kind === "card") {
    const { installationId } = await activeBinding(source.db, botId);
    return cardStands(source.db, { installationId, cardId: run.id }, botId);
  }
  const asker = await authorityOf(source.db, { kind: "routine", botId, routineId: run.id });
  if (!asker) return true;
  const access = await accessFor(source, asker, botId);
  return access.person !== null && access.may(botId, "assign");
}

/**
 * Whether the conversation a turn runs in still belongs to somebody who may talk with the Bot. A
 * loop or a goal starts turns there by itself, which name neither a run nor a person. A session
 * nobody is recorded for (a messaging app's, a group's seat, a helper's) stands.
 */
export async function chatStands(
  source: ServerContext,
  botId: string,
  session: string,
): Promise<boolean> {
  const { db } = source;
  const [held, topics, deleted] = await Promise.all([
    db
      .select({ id: botConversation.session, userId: botConversation.userId })
      .from(botConversation)
      .where(eq(botConversation.botId, botId)),
    sharedTopicsOf(db, botId),
    deletedTopics(db),
  ]);
  const may = new Map<string, boolean>();
  for (const { userId } of held)
    if (!may.has(userId)) may.set(userId, (await accessFor(source, userId)).may(botId, "message"));
  const stands = new Map(held.map(({ id, userId }) => [id, may.get(userId) === true]));
  // Losing the right to share ends a person's part, so a topic with a reader left goes on.
  for (const { id, people } of (await readShared(db, [...topics])).values())
    stands.set(id, people.length > 0);
  // Work a deleted topic started stops with it, though its people come back when it is restored.
  for (const id of deleted) if (stands.has(id)) stands.set(id, false);
  const known = stands.get(session);
  if (known !== undefined) return known;
  // Hermes knows the Bot Chat, and a chat it compacted, by another id. Asked only when it matters.
  if (![...stands.values()].includes(false)) return true;
  const chat = await runTeammateAction(source, botId, { op: "canonical", session });
  if (chat.op === "canonical" && chat.main) return stands.get(BOT_CHAT) !== false;
  const found = await runTeammateAction(source, botId, { op: "origin", session });
  return found.op !== "origin" || found.topic === null || stands.get(found.topic) !== false;
}

/** What the turn may do now, or a refusal the Bot reads. */
export async function turnAccess(source: ServerContext, caller: BotCaller): Promise<Access> {
  try {
    const access = await accessOf({ ...source, session: null, bot: caller });
    if (access) return access;
  } catch (error) {
    if (error instanceof ORPCError) throw new ToolRefusal(error.message);
    throw error;
  }
  throw new ToolRefusal("Nobody stands behind this turn.");
}

/** Refuses to give `assignee` work the turn's person could not give it themselves. */
export async function requireHandover(
  source: ServerContext,
  caller: BotCaller,
  assignee: string,
): Promise<void> {
  const access = await turnAccess(source, caller);
  if (!access.unasked && access.may(assignee, "assign")) return;
  if (access.unasked)
    throw new ToolRefusal(
      "Nobody's request stands behind this turn, so it gives no work, to you or to another Bot, now or later. Do your own part and say what is left.",
    );
  throw new ToolRefusal(
    access.away && assignee !== caller.profile
      ? "You run on another computer than the company's own, so you give work only to the Bots of that computer the person may give work to. Write to another Bot with ask_teammate, or tell them who should ask for it."
      : "The person this turn acts for may not give work to that Bot. Do your own part, or tell them who should ask for it.",
  );
}

/**
 * Refuses a write to what the whole company reads (a report, a goal's value, who keeps what) in a
 * turn nobody stands behind, whose words may be anyone's.
 */
export async function requireAsked(source: ServerContext, caller: BotCaller): Promise<Access> {
  const access = await turnAccess(source, caller);
  if (!access.unasked) return access;
  throw new ToolRefusal(
    "Nobody's request stands behind this turn, so it writes nothing the company reads. Do your own part and say what is left.",
  );
}

/** Lets a Bot write its line of the directory, which every Bot is told, for one who manages it. */
export async function requireKeeper(source: ServerContext, caller: BotCaller): Promise<void> {
  const access = await requireAsked(source, caller);
  if (access.may(caller.profile, "manage")) return;
  throw new ToolRefusal(
    "Every Bot reads what you keep, so only someone who manages you has you change it. Tell the person what you would write and who should ask for it.",
  );
}

/**
 * The Bots the caller's Bot may write to in this turn: an owner linked it to them, and the person
 * the turn acts for may talk with them. A turn nobody stands behind reaches none. A link also
 * crosses computers, where the turn's other rights end.
 */
export async function messageReach(
  source: ServerContext,
  caller: BotCaller,
): Promise<ReadonlySet<string>> {
  const turn = await turnAccess(source, caller);
  if (caller.work?.shared)
    throw new ToolRefusal(
      "Several people read this conversation, and a teammate would answer you from a private one. Do your own part, and say which Bot they could start a group with.",
    );
  const asker = turn.away ? askerOf({ session: null, bot: caller }) : null;
  const access = asker ? await accessFor(source, asker, caller.profile) : turn;
  const links = await readLinks(source.db);
  return new Set(
    links
      .filter(({ from, to }) => from === caller.profile && access.may(to, "message"))
      .map(({ to }) => to),
  );
}

/**
 * Who stands behind the teammate a turn asks. Nobody when nobody stands behind the turn itself, or
 * when it runs on another computer, whose word alone gives no Bot of the company's own any right.
 */
export async function standingPassedOn(source: ServerContext, caller: BotCaller): Promise<Asker> {
  const access = await turnAccess(source, caller);
  if (access.unasked || access.away) return null;
  return standingOf({ session: null, bot: caller });
}

/** A side agent's session (`prompt.background`, `prompt.btw`), which is no conversation of its own. */
const SIDE_SESSION = /^(bg|btw|preview)_/;

/**
 * Whose a request is that a Bot raises in a turn no person is known for: somebody in `topic`, the
 * conversation it comes from. Null, which is everyone who works with the Bot, only for a session
 * nobody here holds, a messaging app's. A group's seat raises nothing: an answer would be told in
 * one reader's own chat, with their rights and the words somebody else had the Bot write.
 */
export async function raisedFor(
  source: ServerContext,
  botId: string,
  session: { id: string; title: string | null },
  topic: string | null,
): Promise<string | null> {
  const { db } = source;
  const alone = await solePerson(db);
  if (alone) return alone;
  const shared = topic === null ? null : await readSharedOne(db, topic);
  if (shared?.botIds.includes(botId))
    for (const reader of new Set([shared.host, ...shared.people.map((person) => person.id)]))
      if (reader && worksWith(await accessFor(source, reader), botId)) return reader;
  const seat =
    topic === null &&
    groups.roomOfMemberCopy(session.title) !== null &&
    (await mayBeSeat(source, botId, session.id));
  if (shared || seat || SIDE_SESSION.test(session.id))
    throw new ToolRefusal(
      "Novogent cannot bring this to anyone in the conversation it comes from, so nothing was recorded. Say it in your reply here instead.",
    );
  if (topic !== null) return holderOf(db, botId, topic);
  const found = await runTeammateAction(source, botId, { op: "canonical", session: session.id });
  return found.op === "canonical" && found.main ? holderOf(db, botId, BOT_CHAT) : null;
}

/** Whether Hermes seated the Bot in a group with this session; one it cannot name now counts as a seat. */
async function mayBeSeat(source: ServerContext, botId: string, session: string): Promise<boolean> {
  const found = await runMemoryAction(source, botId, { op: "sessionSource", session }).catch(
    () => null,
  );
  return found?.op !== "sessionSource" || found.source === null || found.source === ROOM_SOURCE;
}

/** One answer for a Bot that is unknown, not linked or not the person's, so it tells none apart. */
export const noReach = (name: string): ToolRefusal =>
  new ToolRefusal(
    `You may not write to a Bot named ${name} in this turn. An owner links Bots in Organization, and the person you act for must be able to talk with that Bot too. Do your own part and say what is left.`,
  );

/**
 * The Bots the turn's own question came through, the first one leading; none without a question. It
 * takes the turn's caller because finding that puts a routine's result on record as a question.
 */
export async function questionLine(
  source: ServerContext,
  { profile }: BotCaller,
  at: TurnRef,
): Promise<readonly string[]> {
  const line = await askedThrough(source.db, profile, at);
  if (line) return line;
  throw new ToolRefusal(
    "Nobody's request stands behind this turn, so it writes to no other Bot. Answer with what you have.",
  );
}

/** How many Bots one question may involve, the first that asked and the last that answers included. */
const CHAIN_LIMIT = 4;

/** Refuses to pass a question back to a Bot it came through, or on past {@link CHAIN_LIMIT}. */
export function requireOpenLine(line: readonly string[], target: string, name: string): void {
  if (line.includes(target))
    throw new ToolRefusal(
      `${name} is waiting for this answer, so it can't be asked. Answer with what you have and say what is missing.`,
    );
  if (line.length + 2 > CHAIN_LIMIT)
    throw new ToolRefusal(
      `This question already came through ${line.length} Bots, so it goes no further. Answer with what you have and say who should be asked.`,
    );
}

/** The Bot a profile name on `botId`'s own Hermes home belongs to. */
async function neighbour(db: Database, botId: string, profile: string): Promise<string | null> {
  const { installationId } = await activeBinding(db, botId);
  const [found] = await db
    .select({ botId: botBinding.botId })
    .from(botBinding)
    .where(
      and(
        eq(botBinding.installationId, installationId),
        eq(botBinding.profile, profile),
        isNull(botBinding.retiredAt),
      ),
    );
  return found?.botId ?? null;
}

/** What the plugin asks before a skill changes; `company` when it lies outside the Bot's own folder. */
export const teachArgs = z.strictObject({ company: z.boolean() });

/** Whether the run is Novogent's own review, which writes the company's skills and has no owner's rights. */
async function isOwnReview(source: ServerContext, botId: string, run: Run | null | undefined) {
  if (run?.kind !== "routine") return false;
  // Once a person changed the routine, its words are theirs.
  if ((await authorityOf(source.db, { kind: "routine", botId, routineId: run.id })) !== undefined)
    return false;
  return (await routinePerson(source, botId, run.id)) !== null;
}

/**
 * Lets a Bot change a skill. Those of a Bot several people work with reach all of them, so it takes
 * one who manages the Bot; the company's reach every Bot, so it takes an owner, work an owner set or
 * the nightly review.
 */
export async function mayTeach(
  source: ServerContext,
  caller: BotCaller,
  { company }: z.infer<typeof teachArgs>,
  run?: Run | null,
): Promise<{ allowed: true }> {
  const access = await turnAccess(source, caller);
  if (company) {
    if (!access.unasked && (access.ownersWork || (await isOwnReview(source, caller.profile, run))))
      return { allowed: true };
    throw new ToolRefusal(
      "Every Bot of the company reads this skill, so only an owner, or a routine or card an owner set, has one changed. Do the task without saving it as a skill.",
    );
  }
  if (!access.unasked && access.may(caller.profile, "manage")) return { allowed: true };
  throw new ToolRefusal(
    "Several people work with you, and a skill reaches all of them, so only someone who manages you has you change one. Do the task without saving it as a skill.",
  );
}

/**
 * The folder of the notes a turn may read and write: those of the person who wrote its message, in a
 * conversation that is theirs alone. Null anywhere else, a shared chat, a routine and a card included.
 */
export async function whoseNotes(
  source: ServerContext,
  { profile, person }: BotCaller,
  session: string | null | undefined,
): Promise<{ notes: string | null }> {
  const own = person && session && (await isOwnConversation(source, profile, person.id, session));
  return { notes: own ? notesFolder(person.id) : null };
}

/** What the plugin asks before Hermes's own `message_agent` sends to profiles of the Bot's home. */
export const messageArgs = z.strictObject({ to: z.array(profileNameSchema).min(1).max(8) });

/**
 * Allows one `message_agent` call when every Bot it names may be written to, or none of it. Hermes
 * names the delivery only after this answer, so what it passes on waits for {@link noteDelivery}.
 */
export async function noteMessage(
  source: ServerContext,
  caller: BotCaller,
  { to }: z.infer<typeof messageArgs>,
  at: TurnRef,
): Promise<{ allowed: true }> {
  const reach = await messageReach(source, caller);
  const asker = askerOf({ session: null, bot: caller });
  const line = await questionLine(source, caller, at);
  const targets: string[] = [];
  for (const profile of to) {
    const target = await neighbour(source.db, caller.profile, profile);
    if (!target || !reach.has(target)) throw noReach(profile);
    requireOpenLine(line, target, profile);
    await requireApart(source, target, { asker }).catch(() => {
      throw new ToolRefusal(`${profile} can't take a message right now. Carry on without it.`);
    });
    // Hermes's own tool writes into the Bot Chat, which is one person's.
    if (!asker || !(await holdsBotChat(source.db, target, asker)))
      throw new ToolRefusal(`Reach ${profile} with ask_teammate in this turn.`);
    targets.push(target);
  }
  const standing = await standingPassedOn(source, caller);
  if (standing)
    for (const bot of targets)
      approveMessage(source.db, caller.profile, at, {
        bot,
        standing,
        line: [...line, caller.profile],
      });
  return { allowed: true };
}

/** What the plugin reports once Hermes's `message_agent` has named a delivery; no model tool sends it. */
export const deliveryArgs = z.strictObject({
  to: profileNameSchema,
  delivery: z.string().regex(teammates.HERMES_DELIVERY),
});

/** Gives the turn that delivery starts the person behind the message {@link noteMessage} allowed. */
export async function noteDelivery(
  source: ServerContext,
  botId: string,
  { to, delivery }: z.infer<typeof deliveryArgs>,
  at: TurnRef,
): Promise<{ recorded: boolean }> {
  const target = await neighbour(source.db, botId, to);
  return {
    recorded: target !== null && nameMessage(source.db, botId, at, { target, delivery }),
  };
}

/**
 * Hermes's own tools make cards and stop or run routines without Novogent. The plugin asks before
 * such a call and names the card it made, so that work also runs for the person behind the turn.
 */
export const workArgs = z.discriminatedUnion("op", [
  /** A call on the Bot's routines that changes no words of one. */
  z.strictObject({ op: z.literal("may_schedule") }),
  /** A run now of the routine, with words of this turn's beside its own. */
  z.strictObject({ op: z.literal("may_start"), id: z.string().regex(routineHooks.JOB_ID) }),
  z.strictObject({ op: z.literal("may_hand"), assignee: profileNameSchema }),
  /**
   * Cards a call names other than the run's own: it reads them, `steer`s them, so that they or the
   * cards under them go on with words from this turn, or opens a card under them (`parent`).
   */
  z.strictObject({
    op: z.literal("may_touch"),
    ids: z.array(z.string().regex(kanban.CARD_ID)).min(1).max(50),
    as: z.enum(["use", "steer", "parent"]),
  }),
  z.strictObject({ op: z.literal("may_list") }),
  z.strictObject({ op: z.literal("handed"), id: z.string().regex(kanban.CARD_ID) }),
]);

const noCard = (id: string) => new ToolRefusal(`No card ${id} that this turn may use.`);

/** Work that runs with nobody there, which speaks for nobody else's; a shared chat has its writer. */
const isRun = ({ person, work }: BotCaller) => !person && work !== undefined && !work.shared;

/**
 * Whether a Bot's run would change a routine somebody else stands behind: its words come from what
 * the run read, and that person asked for none of them. A person's own turn takes a routine over.
 */
export async function anothersRoutine(
  source: ServerContext,
  caller: BotCaller,
  botId: string,
  routineId: string,
): Promise<boolean> {
  if (!isRun(caller)) return false;
  const person = await routinePerson(source, botId, routineId);
  return person !== null && person !== askerOf({ session: null, bot: caller });
}

/**
 * Refuses a card the turn's person could not open themselves, in the words of one that is gone. A
 * person who `steer`s a card stands behind it from then on; a run steers only its own person's.
 * Returns the card's ID on the company's board.
 */
export async function requireCard(
  source: ServerContext,
  caller: BotCaller,
  native: string,
  as: "use" | "steer" | "parent",
): Promise<string> {
  const access = await turnAccess(source, caller);
  if (access.unasked)
    throw new ToolRefusal(
      `Nobody's request stands behind this turn, so it opens no card. Say what you would do with card ${native}.`,
    );
  const asker = askerOf({ session: null, bot: caller });
  try {
    const cardId = await workerCardId(source, caller.profile, native);
    if (!seesCard(access, await companyCard(source, cardId))) throw noCard(native);
    if (as === "use") return cardId;
    const holder = await authorityOf(source.db, { kind: "card", cardId });
    const others = Boolean(holder) && holder !== asker;
    // Hermes tells whoever follows a card about the cards under it too.
    if (others && as === "parent")
      throw new ToolRefusal(
        `Another person asked for card ${native}, so nothing goes under it from here. Open the card without a parent.`,
      );
    if (others && isRun(caller))
      throw new ToolRefusal(
        `Another person asked for card ${native}, so this work adds nothing to it. Say in your result what it needs.`,
      );
    if (as === "steer") await takeOver(source, cardId, standingOf({ session: null, bot: caller }));
    return cardId;
  } catch (error) {
    if (error instanceof CardGone || error instanceof CardRefused) throw noCard(native);
    throw error;
  }
}

export async function noteWork(
  source: ServerContext,
  caller: BotCaller,
  args: z.infer<typeof workArgs>,
): Promise<{ allowed: true }> {
  const { db } = source;
  const botId = caller.profile;
  const standing = standingOf({ session: null, bot: caller });
  const asker = askerId(standing);
  switch (args.op) {
    case "may_schedule":
      await requireHandover(source, caller, botId);
      break;
    case "may_start":
      await requireHandover(source, caller, botId);
      // One run with other words does not change whose the routine is. Novogent's own reviews have
      // nobody on record, and the memory Bot's opens every memory, for its owner's words too.
      if (
        caller.work?.outside ||
        (await authorityOf(db, { kind: "routine", botId, routineId: args.id })) !== asker ||
        (await isMemoryReview(source, botId, { kind: "routine", id: args.id }))
      )
        throw new ToolRefusal(
          "This routine is not the work of the person you act for, so it takes no words from this turn. Run it without a prompt, do the added part yourself, or update the routine, which then runs for them.",
        );
      break;
    case "may_hand": {
      const target = await neighbour(db, botId, args.assignee);
      if (!target) throw new ToolRefusal(`No Bot named ${args.assignee} on this board.`);
      await requireHandover(source, caller, target);
      break;
    }
    case "may_touch":
      for (const id of args.ids) await requireCard(source, caller, id, args.as);
      break;
    case "may_list":
      await requireHandover(source, caller, botId);
      // Hermes lists the whole board, with cards of Bots this person may not give work.
      if ((await solePerson(db)) === null)
        throw new ToolRefusal(
          "The board also holds other people's work. List the cards this turn may see with run_novogent_action, action board.list.",
        );
      break;
    case "handed":
      await recordNewAuthority(
        db,
        { kind: "card", cardId: await workerCardId(source, botId, args.id) },
        standing,
      );
      break;
  }
  return { allowed: true };
}
