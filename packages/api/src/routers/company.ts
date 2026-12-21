import { discoverBots, profileName } from "../company/identity";
import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import {
  HermesApiError,
  hermesSettings,
  novogentPlugin,
  profiles,
  type HermesHub,
} from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { readAppearance, writeAppearance, writeLogo, writeName } from "../company/appearance";
import {
  changeHermesSetting,
  EntryNotFound,
  listAudit,
  NotUndoable,
  replacedHermesSetting,
  undoChange,
} from "../company/audit";
import { joinCompany } from "../company/bots";
import { budgetDesk } from "../company/budget";
import { goalDesk } from "../company/goals";
import { isHandOver, undoHandOver } from "../company/handover";
import { changeInstructions, replacedInstructions } from "../company/instructions";
import { organizationDesk, ReportingCycle } from "../company/organization";
import { undoSkill } from "../company/skills";
import {
  AlreadySettled,
  BadChoice,
  decisionDesk,
  DecisionNotFound,
  listDecisions,
  listWaiting,
  NotReversible,
  OwnerOnly,
  readDecision,
} from "../company/decisions";
import {
  applyPolicy,
  ApprovalsNeedAPerson,
  changePolicy,
  PolicyConflict,
  PolicyTooLong,
  readPolicy,
  renderPolicy,
  type PolicyChange,
} from "../company/policy";
import { viewDesk } from "../company/views";
import { appDesk } from "../apps/desk";
import { personProcedure, protectedProcedure, superadminProcedure } from "../index";
import { botIdSchema } from "../schemas/bots";
import {
  answerInputSchema,
  answerReviewInputSchema,
  appearanceSchema,
  AUDIT_SUBJECTS,
  auditPageSchema,
  companyLookSchema,
  decisionsInputSchema,
  decisionsPageSchema,
  decisionViewSchema,
  logoInputSchema,
  nameInputSchema,
  reverseInputSchema,
  policyAppliedSchema,
  policyViewSchema,
  POLICY_MAX_CHARS,
  waitingDecisionsSchema,
  type PolicyApplied,
  type PolicyView,
} from "../schemas/company";

// The company layer's own records (ADR-024): the operating policy every Bot works under, and the
// audit log of every company-layer change. Everyone reads them; the superadmin changes them.

async function viewOf(db: Database): Promise<PolicyView> {
  const stored = await readPolicy(db);
  const [by] = stored.updatedBy
    ? await db.select({ name: user.name }).from(user).where(eq(user.id, stored.updatedBy)).limit(1)
    : [];
  return {
    policy: stored.policy,
    updatedAt: stored.updatedAt?.getTime() ?? null,
    updatedBy: by?.name ?? null,
    chars: renderPolicy(stored.policy).length,
  };
}

/** Carries a written change to the company's Hermes; a Hermes that cannot be reached is reported. */
async function reach(
  db: Database,
  hermes: () => Promise<HermesHub>,
  change: PolicyChange,
): Promise<PolicyApplied | null> {
  if (change.entry === null) return null;
  const hub = await hermes().catch(() => null);
  if (!hub) return { written: false, everyBot: false, failed: [] };
  return applyPolicy(db, hub, change);
}

const changedSchema = z.object({ view: policyViewSchema, applied: policyAppliedSchema.nullable() });

/** A refusal of an answer or a reversal, as the procedure's own error. */
function refusal(
  error: unknown,
  errors: {
    NOT_FOUND: () => Error;
    ALREADY_SETTLED: () => Error;
    BAD_CHOICE: () => Error;
    NOT_REVERSIBLE: () => Error;
  },
): never {
  if (error instanceof DecisionNotFound) throw errors.NOT_FOUND();
  if (error instanceof AlreadySettled) throw errors.ALREADY_SETTLED();
  if (error instanceof BadChoice) throw errors.BAD_CHOICE();
  if (error instanceof NotReversible) throw errors.NOT_REVERSIBLE();
  if (error instanceof OwnerOnly)
    throw new ORPCError("FORBIDDEN", {
      message: "Only an owner of the installation answers this.",
    });
  throw error;
}

const DECISION_ERRORS = {
  NOT_FOUND: {},
  ALREADY_SETTLED: { status: 409 },
  BAD_CHOICE: { status: 422 },
  NOT_REVERSIBLE: { status: 409 },
} as const;
const tooLong = { status: 422, data: z.object({ chars: z.number(), max: z.number() }) };

export const companyRouter = {
  /** How the company looks in every app: the colour of its rail and its tile, and its logo. */
  appearance: protectedProcedure
    .output(companyLookSchema)
    .handler(({ context }) => readAppearance(context.db)),

  /** The owner picks the company's colour; every app shows it the next time it reads the company. */
  setAppearance: superadminProcedure
    .input(appearanceSchema)
    .output(companyLookSchema)
    .handler(({ context, input }) => writeAppearance(context.db, context.person.id, input)),

  /** The owner gives the company a logo, or takes it away; every app shows it in the colour's tile. */
  setLogo: superadminProcedure
    .input(logoInputSchema)
    .output(companyLookSchema)
    .handler(({ context, input }) => writeLogo(context.db, context.person.id, input.logo)),

  /** The owner names the company, or takes the name away; every app shows it beside its tile. */
  setName: superadminProcedure
    .input(nameInputSchema)
    .output(companyLookSchema)
    .handler(({ context, input }) => writeName(context.db, context.person.id, input.name)),

  /** The operating policy every Bot works under, and how much of its prompt section it fills. */
  policy: protectedProcedure.output(policyViewSchema).handler(({ context }) => viewOf(context.db)),

  /**
   * Replaces the operating policy, records the change, and carries it to every Bot: the policy
   * file their new sessions read, a rebuilt prompt for running Bot Chats, and the approval mode.
   */
  setPolicy: superadminProcedure
    .input(policyViewSchema.pick({ policy: true, updatedAt: true }))
    .output(changedSchema)
    .errors({ TOO_LONG: tooLong })
    .handler(async ({ context, input, errors }) => {
      const change = await changePolicy(
        context.db,
        context.actor,
        input.policy,
        input.updatedAt,
      ).catch((error: unknown) => {
        if (error instanceof PolicyConflict)
          throw new ORPCError("CONFLICT", { message: error.message });
        if (error instanceof PolicyTooLong)
          throw errors.TOO_LONG({ data: { chars: error.chars, max: POLICY_MAX_CHARS } });
        if (error instanceof ApprovalsNeedAPerson)
          throw new ORPCError("FORBIDDEN", { message: error.message });
        throw error;
      });
      const applied = await reach(context.db, context.hermes, change);
      return { view: await viewOf(context.db), applied };
    }),

  /** A page of the audit log, newest first; `cursor` reads the page after it. */
  audit: protectedProcedure
    .input(
      z.object({
        cursor: z.string().max(200).optional(),
        limit: z.number().int().min(1).max(100).default(50),
        /** Only changes of these kinds of record; every kind without it. */
        subjects: z.array(z.enum(AUDIT_SUBJECTS)).min(1).optional(),
      }),
    )
    .output(auditPageSchema)
    .handler(({ context, input }) => listAudit(context.db, input)),

  /**
   * Undoes a record's latest change: the value before it comes back, as a change of its own. A
   * policy undo reaches the Bots like any policy change, a budget undo applies at once, a goal
   * or project undo reaches every Bot's prompt, and an instructions or Hermes setting undo is
   * written to the Bot in Hermes before it is recorded.
   */
  undo: superadminProcedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(
      z.discriminatedUnion("subject", [
        changedSchema.extend({ subject: z.literal("policy") }),
        z.object({
          subject: z.enum([
            "budget",
            "goal",
            "project",
            "member",
            "owner",
            "instructions",
            "skill",
            "hermesSetting",
            "view",
            "app",
            "appRecord",
          ]),
        }),
        /** `left`: parts of the hand-over changed since, or memory facts it could not reach. */
        z.object({ subject: z.literal("handover"), left: z.number().int().nonnegative() }),
      ]),
    )
    .errors({ NOT_FOUND: {}, NOT_UNDOABLE: { status: 409 }, TOO_LONG: tooLong })
    .handler(async ({ context, input, errors }) => {
      if (await isHandOver(context.db, input.id)) {
        const { left } = await undoHandOver(context, context.actor, input.id).catch(
          (error: unknown) => {
            if (error instanceof EntryNotFound) throw errors.NOT_FOUND();
            // A line that would loop now cannot come back.
            if (error instanceof NotUndoable || error instanceof ReportingCycle)
              throw errors.NOT_UNDOABLE();
            throw error;
          },
        );
        return { subject: "handover" as const, left };
      }
      const replaced = await replacedInstructions(context.db, input.id).catch((error: unknown) => {
        if (error instanceof EntryNotFound) throw errors.NOT_FOUND();
        if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      });
      if (replaced) {
        const hub = await context.hermes(replaced.botId);
        // A Bot that is gone has no instructions to put back.
        if (!(await profiles.readProfileRow(hub, profileName(hub, replaced.botId))))
          throw errors.NOT_UNDOABLE();
        await changeInstructions(
          context.db,
          hub,
          context.actor,
          replaced.botId,
          replaced.told,
          input.id,
        );
        return { subject: "instructions" as const };
      }
      const skill = await undoSkill(context.db, context.hermes, context.actor, input.id).catch(
        (error: unknown) => {
          if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
          throw error;
        },
      );
      if (skill) return { subject: "skill" as const };
      const setting = await replacedHermesSetting(context.db, input.id).catch((error: unknown) => {
        if (error instanceof EntryNotFound) throw errors.NOT_FOUND();
        if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      });
      if (setting) {
        const hub = await context.hermes(setting.botId);
        await changeHermesSetting(
          context.db,
          hub,
          context.actor,
          setting,
          setting.value,
          input.id,
        ).catch((error: unknown) => {
          // A Bot that is gone, or a value Hermes no longer takes, cannot come back.
          const gone = error instanceof HermesApiError && error.status === 404;
          if (gone || error instanceof hermesSettings.SettingRefused) throw errors.NOT_UNDOABLE();
          throw error;
        });
        return { subject: "hermesSetting" as const };
      }
      const undone = await undoChange(context.db, context.actor, input.id).catch(
        (error: unknown) => {
          if (error instanceof EntryNotFound) throw errors.NOT_FOUND();
          // A reporting line that loops now cannot come back.
          if (error instanceof NotUndoable || error instanceof ReportingCycle)
            throw errors.NOT_UNDOABLE();
          if (error instanceof PolicyTooLong)
            throw errors.TOO_LONG({ data: { chars: error.chars, max: POLICY_MAX_CHARS } });
          if (error instanceof ApprovalsNeedAPerson)
            throw new ORPCError("FORBIDDEN", { message: error.message });
          throw error;
        },
      );
      if (undone.subject === "budget") {
        await budgetDesk(context.db, context.hermes).applyNow();
        return { subject: "budget" as const };
      }
      if (undone.subject === "member") {
        organizationDesk(context).changedElsewhere();
        return { subject: "member" as const };
      }
      if (undone.subject === "owner") return { subject: "owner" as const };
      if (undone.subject === "view") {
        viewDesk(context.db).settled();
        return { subject: "view" as const };
      }
      if (undone.subject === "app") {
        const desk = appDesk(context.db);
        desk.settled();
        await desk.syncBackend(await context.hermes(), undone.name);
        return { subject: undone.subject };
      }
      if (undone.subject === "appRecord") {
        appDesk(context.db).settled();
        return { subject: undone.subject };
      }
      if (undone.subject === "goal" || undone.subject === "project") {
        goalDesk(context.db, context.hermes).settled();
        return { subject: undone.subject };
      }
      const applied = await reach(context.db, context.hermes, undone.change);
      return { subject: "policy" as const, view: await viewOf(context.db), applied };
    }),

  /**
   * A page of decisions, newest first: those waiting for a person, or the history with the Bots'
   * own decisions; `query` narrows it to the ones that hold every word (the precedent search).
   */
  decisions: protectedProcedure
    .input(decisionsInputSchema)
    .output(decisionsPageSchema)
    .handler(({ context, input }) => listDecisions(context.db, input)),

  /** Every decision waiting for a person, newest first, unpaged: what waits is never cut short. */
  waiting: protectedProcedure
    .output(waitingDecisionsSchema)
    .handler(({ context }) => listWaiting(context.db)),

  decision: protectedProcedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(decisionViewSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const view = await readDecision(context.db, input.id);
      if (!view) throw errors.NOT_FOUND();
      return view;
    }),

  /**
   * Answers a waiting escalation as the signed-in person, or as a Bot that person asked; the answer
   * reaches the Bot's Bot Chat and, when the escalation came from a card, the card. A notification
   * button calls this too.
   */
  answer: personProcedure
    .input(answerInputSchema)
    .output(decisionViewSchema)
    .errors(DECISION_ERRORS)
    .handler(({ context, input, errors }) =>
      decisionDesk(context.db, context.hermes)
        .answer(context.actor, input, context.person.superadmin === true)
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** Gives a waiting review a verdict on every option; the verdicts reach the Bot's Bot Chat. */
  answerReview: personProcedure
    .input(answerReviewInputSchema)
    .output(decisionViewSchema)
    .errors(DECISION_ERRORS)
    .handler(({ context, input, errors }) =>
      decisionDesk(context.db, context.hermes)
        .answerReview(context.actor, input)
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /**
   * Reverses an answered escalation to another option, or a Bot's own decision with a reason, as a
   * decision of its own that reaches the Bot the same way.
   */
  reverse: personProcedure
    .input(reverseInputSchema)
    .output(decisionViewSchema)
    .errors(DECISION_ERRORS)
    .handler(({ context, input, errors }) =>
      decisionDesk(context.db, context.hermes)
        .reverse(context.actor, input, context.person.superadmin === true)
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** Whether the Bot's sessions carry the operating policy and the company tools. */
  botTools: protectedProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(z.object({ on: z.boolean() }))
    .handler(async ({ context, input }) => {
      const hub = await context.hermes(input.botId);
      return { on: await novogentPlugin.isEnabled(hub, profileName(hub, input.botId)) };
    }),

  /** Gives a Bot the company tools and policy, as every Bot Novogent makes gets them. */
  joinBot: protectedProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(z.object({ on: z.boolean() }))
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const hub = await context.hermes(input.botId);
      if (!(await discoverBots(hub)).some((bot) => bot.botId === input.botId))
        throw errors.NOT_FOUND();
      const on = await joinCompany(context.db, hub, input.botId);
      // A running Bot Chat replays the prompt it started with until it is asked to rebuild it.
      if (on) await profiles.refreshPromptsAfterSave(hub, profileName(hub, input.botId));
      return { on };
    }),
};
