import { readLinks } from "@novogent/auth/bot-access";
import type { Database } from "@novogent/db";
import { botBinding } from "@novogent/db/schema/installations";
import { kanban, routineHooks } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { accessFor, accessOf, type Access } from "../access/access";
import { askerOf, authorityOf, recordAuthority, recordNewAuthority } from "../access/authority";
import type { BotCaller, Person, ServerContext } from "../context";
import { profileNameSchema } from "../schemas/bots";
import { runRoutineAction } from "./ability-dispatch";
import { notesFolder, requireApart } from "./apart";
import { holdsBotChat, keepResultPrivate } from "./routine-results";
import { activeBinding } from "./bindings";
import type { Run } from "./callbacks";
import { solePerson } from "@novogent/auth/conversations";
import { seesCard } from "../access/filters";
import { CardGone, CardRefused } from "./board";
import { companyCard, takeOver, workerCardId } from "./company-board";
import { ToolRefusal } from "./desk";
import { reviewOf } from "./reports";
import { inSharedTopic, isOwnConversation } from "./shared";
import { cardStands } from "./standing-work";
import { tiedSubmission, turnPerson } from "./turn";

// Who a Bot's turn acts for (ADR-029). The plugin says which turn, routine or card a call belongs
// to, as Hermes told it; nothing the model writes takes part.

/** The turn a call belongs to, as the plugin's envelope names it. */
export interface TurnRef {
  session?: string | null | undefined;
  turn?: string | null | undefined;
  run?: Run | null | undefined;
}

/** The account a run acts for, or null: nobody is on record, or the card is another Bot's by now. */
async function runAsker(source: ServerContext, botId: string, run: Run): Promise<string | null> {
  if (run.kind === "card") {
    const cardId = await workerCardId(source, botId, run.id);
    const asker = await authorityOf(source.db, { kind: "card", cardId });
    return asker && (await companyCard(source, cardId)).botId === botId ? asker : null;
  }
  const own = await authorityOf(source.db, { kind: "routine", botId, routineId: run.id });
  if (own !== undefined) return own;
  // Novogent schedules its reviews itself, for the owner who chose the Bot that writes them.
  const chosenBy = await authorityOf(source.db, { kind: "reviews", botId });
  if (!chosenBy) return null;
  const found = await runRoutineAction(source, botId, { op: "get", routineId: run.id });
  return found.op === "get" && reviewOf(found.value.job) ? chosenBy : null;
}

/**
 * The turn of the person who wrote its message. In a conversation others read too, the Bot has the
 * writer's rights and opens nothing of theirs, since everybody there reads what it answers.
 */
export async function personsTurn(
  source: ServerContext,
  botId: string,
  session: string,
  person: Person,
): Promise<BotCaller> {
  return (await inSharedTopic(source, botId, session))
    ? { profile: botId, person: null, work: { userId: person.id, shared: true } }
    : { profile: botId, person };
}

/** The Bot's turn as the caller of a procedure: its person, the one its work is for, or nobody. */
export async function turnCaller(
  source: ServerContext,
  botId: string,
  { session, turn, run }: TurnRef,
  proof: () => Promise<string | null>,
): Promise<BotCaller> {
  const person =
    session && turn
      ? await turnPerson(source.db, () =>
          tiedSubmission(source.db, { botId, session, turn }, proof),
        )
      : null;
  if (person && session) return personsTurn(source, botId, session, person);
  if (!run) return { profile: botId, person: null };
  const userId = await runAsker(source, botId, run).catch(() => null);
  return { profile: botId, person: null, ...(userId ? { work: { userId } } : {}) };
}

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
  if (access.may(assignee, "assign")) return;
  throw new ToolRefusal(
    access.unasked
      ? "Nobody's request stands behind this turn, so it hands no work to another Bot. Do your own part and say what is left."
      : "The person this turn acts for may not give work to that Bot. Do your own part, or tell them who should ask for it.",
  );
}

/**
 * The Bots the caller's Bot may write to in this turn: an owner linked it to them, and the person
 * the turn acts for may talk with them. A turn nobody stands behind reaches none, so a Bot that
 * was asked by another answers it and starts no chain of its own.
 */
export async function messageReach(
  source: ServerContext,
  caller: BotCaller,
): Promise<ReadonlySet<string>> {
  const access = await turnAccess(source, caller);
  if (caller.work?.shared)
    throw new ToolRefusal(
      "Several people read this conversation, and a teammate would answer you from a private one. Do your own part, and say which Bot they could start a group with.",
    );
  const links = await readLinks(source.db);
  return new Set(
    links
      .filter(({ from, to }) => from === caller.profile && access.may(to, "message"))
      .map(({ to }) => to),
  );
}

/** One answer for a Bot that is unknown, not linked or not the person's, so it tells none apart. */
export const noReach = (name: string): ToolRefusal =>
  new ToolRefusal(
    `You may not write to a Bot named ${name} in this turn. An owner links Bots in Organization, and the person you act for must be able to talk with that Bot too. Do your own part and say what is left.`,
  );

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

/** Lets a Bot several people work with change a skill, which they all get, for one who manages it. */
export async function mayTeach(
  source: ServerContext,
  caller: BotCaller,
): Promise<{ allowed: true }> {
  const access = await turnAccess(source, caller);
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

/** Allows one `message_agent` call when every Bot it names may be written to, or none of it. */
export async function noteMessage(
  source: ServerContext,
  caller: BotCaller,
  { to }: z.infer<typeof messageArgs>,
): Promise<{ allowed: true }> {
  const reach = await messageReach(source, caller);
  const asker = askerOf({ session: null, bot: caller });
  for (const profile of to) {
    const target = await neighbour(source.db, caller.profile, profile);
    if (!target || !reach.has(target)) throw noReach(profile);
    await requireApart(source, target).catch(() => {
      throw new ToolRefusal(`${profile} can't take a message right now. Carry on without it.`);
    });
    // Hermes's own tool writes into the Bot Chat, which is one person's.
    if (!asker || !(await holdsBotChat(source.db, target, asker)))
      throw new ToolRefusal(`Reach ${profile} with ask_teammate in this turn.`);
  }
  return { allowed: true };
}

/**
 * Hermes's own tools make routines and cards without Novogent. The plugin asks before such a call
 * and names what it made, so that work also runs for the person behind the turn.
 */
export const workArgs = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("may_schedule"),
    /** The routine the call changes; absent for a new one. */
    id: z.string().regex(routineHooks.JOB_ID).optional(),
  }),
  z.strictObject({ op: z.literal("may_hand"), assignee: profileNameSchema }),
  /**
   * Cards a call names other than the run's own: it reads or closes them, `steer`s them, so that
   * they go on with words from this turn, or opens a card under them (`parent`).
   */
  z.strictObject({
    op: z.literal("may_touch"),
    ids: z.array(z.string().regex(kanban.CARD_ID)).min(1).max(50),
    as: z.enum(["use", "steer", "parent"]),
  }),
  z.strictObject({ op: z.literal("may_list") }),
  z.strictObject({ op: z.literal("scheduled"), id: z.string().regex(routineHooks.JOB_ID) }),
  z.strictObject({ op: z.literal("handed"), id: z.string().regex(kanban.CARD_ID) }),
]);

const noCard = (id: string) => new ToolRefusal(`No card ${id} that this turn may use.`);

/** Refuses a card the turn's person could not open themselves, in the words of one that is gone. */
async function requireCard(
  source: ServerContext,
  caller: BotCaller,
  native: string,
  as: "use" | "steer" | "parent",
): Promise<void> {
  const access = await turnAccess(source, caller);
  const asker = askerOf({ session: null, bot: caller });
  try {
    const cardId = await workerCardId(source, caller.profile, native);
    if (!seesCard(access, await companyCard(source, cardId))) throw noCard(native);
    // Hermes tells whoever follows a card about the cards under it too.
    const other = as === "parent" && (await authorityOf(source.db, { kind: "card", cardId }));
    if (other && other !== asker)
      throw new ToolRefusal(
        `Another person asked for card ${native}, so nothing goes under it from here. Open the card without a parent.`,
      );
    if (as === "steer" && !access.unasked) await takeOver(source, cardId, asker);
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
  const asker = askerOf({ session: null, bot: caller });
  switch (args.op) {
    case "may_schedule":
      await requireHandover(source, caller, botId);
      // Before the change: a run that starts meanwhile must not carry new words with old rights.
      if (args.id) await recordAuthority(db, { kind: "routine", botId, routineId: args.id }, asker);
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
      // Hermes lists the whole board, with cards of Bots this person may not give work.
      if ((await solePerson(db)) === null)
        throw new ToolRefusal(
          "The board also holds other people's work. List the cards this turn may see with run_novogent_action, action board.list.",
        );
      break;
    case "scheduled":
      // First, so a routine whose result could not be kept private is left with nobody behind it.
      await keepResultPrivate(source, botId, args.id, asker);
      await recordNewAuthority(db, { kind: "routine", botId, routineId: args.id }, asker);
      break;
    case "handed":
      await recordNewAuthority(
        db,
        { kind: "card", cardId: await workerCardId(source, botId, args.id) },
        asker,
      );
      break;
  }
  return { allowed: true };
}
