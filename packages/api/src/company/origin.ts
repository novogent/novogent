import { boardRoute } from "@novogent/db/schema/goals";
import { botBinding } from "@novogent/db/schema/installations";
import { kanban, routineHooks } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { accessFor, accessOf, type Access } from "../access/access";
import { askerOf, authorityOf, recordAuthority, recordNewAuthority } from "../access/authority";
import type { BotCaller, ServerContext } from "../context";
import { profileNameSchema } from "../schemas/bots";
import { runRoutineAction } from "./ability-dispatch";
import { activeBinding } from "./bindings";
import type { Run } from "./callbacks";
import { companyCard, workerCardId } from "./company-board";
import { ToolRefusal } from "./desk";
import { reviewOf } from "./reports";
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
  if (person || !run) return { profile: botId, person };
  const userId = await runAsker(source, botId, run).catch(() => null);
  return { profile: botId, person: null, ...(userId ? { work: { userId } } : {}) };
}

/**
 * Whether the routine or card may go on: false once the person it runs for may no longer give this
 * Bot work. One with nobody on record goes on and only reads.
 */
export async function runStands(source: ServerContext, botId: string, run: Run): Promise<boolean> {
  let asker: string | null | undefined;
  if (run.kind === "routine")
    asker = await authorityOf(source.db, { kind: "routine", botId, routineId: run.id });
  else {
    const { installationId } = await activeBinding(source.db, botId);
    const [route] = await source.db
      .select({ id: boardRoute.id })
      .from(boardRoute)
      .where(and(eq(boardRoute.installationId, installationId), eq(boardRoute.cardId, run.id)));
    asker = route && (await authorityOf(source.db, { kind: "card", cardId: route.id }));
  }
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
  z.strictObject({ op: z.literal("scheduled"), id: z.string().regex(routineHooks.JOB_ID) }),
  z.strictObject({ op: z.literal("handed"), id: z.string().regex(kanban.CARD_ID) }),
]);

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
      const { installationId } = await activeBinding(db, botId);
      const [target] = await db
        .select({ botId: botBinding.botId })
        .from(botBinding)
        .where(
          and(
            eq(botBinding.installationId, installationId),
            eq(botBinding.profile, args.assignee),
            isNull(botBinding.retiredAt),
          ),
        );
      if (!target) throw new ToolRefusal(`No Bot named ${args.assignee} on this board.`);
      await requireHandover(source, caller, target.botId);
      break;
    }
    case "scheduled":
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
