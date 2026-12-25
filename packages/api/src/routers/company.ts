import { noSuchBot, type Access } from "../access/access";
import { askerOf, recordAuthority } from "../access/authority";
import { seesDecision, viewerOf, worksWithBots } from "../access/filters";
import { onOwnDevice, ownDevice } from "../access/own-device";
import type { CompanySource } from "../company/installations";
import { changeHermesSetting } from "./hermes-settings";
import { changePlatform } from "./messaging";
import { BindingError } from "../company/bindings";
import { publishCompany } from "../company/delivery";
import { runProfile } from "../company/profile-dispatch";
import { accessChanged } from "@novogent/auth/bot-access";
import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { hermesSettings } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import {
  readAppearance,
  writeAppearance,
  writeLogo,
  writeName,
  writeTimeZone,
} from "../company/appearance";
import { companyZone, serverZone } from "../company/clock";
import { moveReviews } from "../company/review-prompts";
import { undoNeverRule } from "../company/never-rules";
import { undoPlanPrice } from "../company/plan-prices";
import { replacedToolPrices, setToolPrices } from "../company/tool-prices";
import { repairDesk } from "../waiting/start";
import { undoRoutineEdit } from "./routines";
import { isZone } from "../schemas/time-zone";
import {
  EntryNotFound,
  isAnswer,
  listAudit,
  NotUndoable,
  pausedRoutine,
  replacedChannelOwner,
  replacedHermesSetting,
  turnedOnWorkPlace,
  undoChange,
} from "../company/audit";
import { AnswerNotUndoable, undoAnswer } from "../company/answers";
import { requireApart } from "../company/apart";
import { joinCompany, joinFailed } from "../company/bots";
import { budgetDesk } from "../company/budget";
import { workLimitDesk } from "../company/work-limits";
import { readAutonomy, setAutonomy } from "../company/autonomy";
import { readInitiative, setInitiative } from "../company/initiative";
import {
  autonomySchema,
  autonomyScopeSchema,
  setAutonomyInputSchema,
  type AutonomyScope,
} from "../schemas/autonomy";
import { initiativeSchema, setInitiativeInputSchema } from "../schemas/initiative";
import { datasetDesk } from "../company/data";
import { goalDesk } from "../company/goals";
import { isHandOver, undoHandOver } from "../company/handover";
import { changeInstructions, replacedInstructions } from "../company/instructions";
import { organizationDesk, ReportingCycle } from "../company/organization";
import { teamModels } from "../company/team-models";
import { undoArchived } from "../company/finished-cards";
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
  type DecisionDesk,
  type DecisionScope,
} from "../company/decisions";
import {
  ApprovalsNeedAPerson,
  changePolicy,
  mayReviewFor,
  PolicyConflict,
  PolicyTooLong,
  readPolicy,
  renderPolicy,
  REVIEWS_NEED_RIGHTS,
} from "../company/policy";
import { withOwnChats } from "../company/conversations";
import { viewDesk } from "../company/views";
import { NotTheirBot, NotTheirTeam, ruleDesk, RuleIsBinding, RulesFull } from "../company/rules";
import { rulesFullSchema } from "../schemas/rules";
import { RuleNotDelivered, standingWorkPlace } from "../company/work-place";
import { changeWorkPlace, workPlaceEffect } from "../company/work-place-change";
import {
  setWorkPlaceInputSchema,
  workPlaceEffectSchema,
  workPlaceSchema,
} from "../schemas/work-place";
import { appDesk } from "../apps/desk";
import {
  personProcedure,
  protectedProcedure,
  signature,
  signedInOwnerProcedure,
  superadminProcedure,
} from "../index";
import { botIdSchema } from "../schemas/bots";
import {
  answerInputSchema,
  answerReviewInputSchema,
  appearanceSchema,
  AUDIT_SUBJECTS,
  auditPageSchema,
  clockSchema,
  companyLookSchema,
  decisionsInputSchema,
  decisionsPageSchema,
  decisionViewSchema,
  logoInputSchema,
  nameInputSchema,
  operatingPolicySchema,
  reverseInputSchema,
  timeZoneInputSchema,
  policyAppliedSchema,
  policyViewSchema,
  POLICY_MAX_CHARS,
  waitingDecisionsSchema,
  type DecisionView,
  type PolicyView,
} from "../schemas/company";
import { explainDraftInputSchema } from "../schemas/draft-basis";
import { answerSendTrustSchema, sendTrustSchema } from "../schemas/send-trust";
import { leaveSendTrust, readSendTrust } from "../company/send-trust";
import { standingSend } from "../company/standing-permissions";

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

const changedSchema = z.object({ view: policyViewSchema, applied: policyAppliedSchema.nullable() });

/** A stored policy may lack these two; a save that did would switch off what an owner switched on. */
const setPolicySchema = policyViewSchema.pick({ updatedAt: true }).extend({
  policy: operatingPolicySchema.extend({ checkSends: z.boolean(), plansOnly: z.boolean() }),
});

/** A refusal of an answer or a reversal, as the procedure's own error. */
function refusal(
  error: unknown,
  errors: {
    NOT_FOUND: () => Error;
    ALREADY_SETTLED: () => Error;
    BAD_CHOICE: () => Error;
    NOT_REVERSIBLE: () => Error;
    RULES_FULL: (options: { data: z.infer<typeof rulesFullSchema> }) => Error;
  },
): never {
  if (error instanceof RulesFull)
    throw errors.RULES_FULL({ data: { of: error.of, used: error.used, max: error.max } });
  if (
    error instanceof NotTheirBot ||
    error instanceof NotTheirTeam ||
    error instanceof RuleIsBinding
  )
    throw new ORPCError("FORBIDDEN", { message: "The person no longer answers for this rule." });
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

/** The decisions of the Bots the caller works with, and an owner's own. */
const decisionScope = async ({
  db,
  access,
}: Pick<CompanySource, "db"> & { access: Access }): Promise<DecisionScope> => ({
  ...worksWithBots(access),
  viewer: await viewerOf(db, access),
  forOwner: access.owner,
});

const withOwnChat = async (
  context: Parameters<typeof withOwnChats>[0],
  view: DecisionView,
): Promise<DecisionView> => (await withOwnChats(context, [view]))[0] ?? view;

/** The decision desk, once the caller may see decision `id`; any other is no decision. */
async function decisionsOf(
  context: CompanySource & { access: Access },
  id: string,
  errors: { NOT_FOUND: () => Error },
): Promise<DecisionDesk> {
  const view = await readDecision(context.db, id);
  if (!view || !seesDecision(context.access, view, await viewerOf(context.db, context.access)))
    throw errors.NOT_FOUND();
  return decisionDesk(context);
}

const DECISION_ERRORS = {
  NOT_FOUND: {},
  ALREADY_SETTLED: { status: 409 },
  BAD_CHOICE: { status: 422 },
  NOT_REVERSIBLE: { status: 409 },
  RULES_FULL: { status: 422, data: rulesFullSchema },
} as const;
/** Where an owner turns the rule on where Bots work on and off. */
const WORK_PLACE_PAGE = "/company/policy";
const tooLong = { status: 422, data: z.object({ chars: z.number(), max: z.number() }) };

/** A Bot the caller may not see is not named, by itself or as a team's lead. */
function requireScope(access: Access, { botId, team }: AutonomyScope): void {
  const bot = botId ?? (team?.startsWith("bot:") ? team.slice("bot:".length) : null);
  if (bot !== null && !access.owner && !access.sees(bot)) throw noSuchBot();
}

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

  /**
   * The owner picks the company's time zone. Novogent's own reviews move with it, unless a person
   * put them on another clock; every other routine keeps the zone it was set in. The reviews move
   * first, so a Bot out of reach leaves the zone as it was.
   */
  setTimeZone: superadminProcedure
    .input(timeZoneInputSchema)
    .output(clockSchema)
    .handler(async ({ context, input }) => {
      if (!isZone(input.timeZone))
        throw new ORPCError("BAD_REQUEST", {
          message: "The server does not know this time zone.",
        });
      await moveReviews(context, await companyZone(context.db), input.timeZone);
      await writeTimeZone(context.db, context.person.id, input.timeZone);
      return { zone: serverZone(), company: input.timeZone };
    }),

  /** The operating policy every Bot works under, and how much of its prompt section it fills. */
  policy: protectedProcedure.output(policyViewSchema).handler(({ context }) => viewOf(context.db)),

  /**
   * Replaces the operating policy, records the change, and carries it to every Bot: the policy
   * file their new sessions read, a rebuilt prompt for running Bot Chats, and the approval mode.
   */
  setPolicy: superadminProcedure
    .input(setPolicySchema)
    .output(changedSchema)
    .errors({
      TOO_LONG: tooLong,
      REVIEWS_NEED_RIGHTS: { status: 403, message: REVIEWS_NEED_RIGHTS },
    })
    .handler(async ({ context, input, errors }) => {
      const { reviewBot } = input.policy;
      if (
        reviewBot &&
        !mayReviewFor(context.access, reviewBot) &&
        (await readPolicy(context.db)).policy.reviewBot !== reviewBot
      )
        throw errors.REVIEWS_NEED_RIGHTS();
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
      // The reviews act for the owner who chose the Bot that writes them.
      if (change.fields.includes("reviewBot") && reviewBot)
        await recordAuthority(context.db, { kind: "reviews", botId: reviewBot }, askerOf(context));
      const applied = change.entry ? await publishCompany(context, change) : null;
      return { view: await viewOf(context.db), applied };
    }),

  /** How far the company, a team or a Bot decides alone. */
  autonomy: protectedProcedure
    .input(autonomyScopeSchema)
    .output(autonomySchema)
    .handler(({ context, input }) => {
      requireScope(context.access, input);
      return readAutonomy(context.db, input);
    }),

  /** Sets how far it decides alone, or with null lets it go by what stands above it. */
  setAutonomy: superadminProcedure
    .input(setAutonomyInputSchema)
    .output(autonomySchema)
    .handler(async ({ context, input: { scope, level } }) => {
      requireScope(context.access, scope);
      await setAutonomy(context.db, context.actor, scope, level).catch((error: unknown) => {
        if (error instanceof ApprovalsNeedAPerson)
          throw new ORPCError("FORBIDDEN", { message: error.message });
        throw error;
      });
      return readAutonomy(context.db, scope);
    }),

  /** What a Bot brings up by itself: its own setting and text, and what it learned from ratings. */
  initiative: protectedProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(initiativeSchema)
    .handler(({ context, input }) => readInitiative(context.db, input.botId)),

  /** Changes the parts given; null or an empty text lets the company's setting hold again. */
  setInitiative: protectedProcedure
    .input(setInitiativeInputSchema)
    .output(initiativeSchema)
    .handler(async ({ context, input: { botId, ...change } }) => {
      await setInitiative(context.db, context.actor, botId, change);
      return readInitiative(context.db, botId);
    }),

  /** Whether Bots work only on their own computer, for every page that says so. */
  workPlace: protectedProcedure
    .output(workPlaceSchema)
    .handler(({ context }) => standingWorkPlace(context)),

  /** What that rule would stop as things stand, with the digest that turning it on asks for. */
  workPlaceEffect: superadminProcedure
    .use(onOwnDevice(WORK_PLACE_PAGE))
    .output(workPlaceEffectSchema)
    .handler(({ context, signal }) => workPlaceEffect(context, signal)),

  /**
   * Turns the rule on or off. Nothing is moved and nothing starts by itself. `delivered` is false
   * when Hermes did not take an end of the rule, so its Bots go on refusing until it does.
   */
  setWorkPlace: superadminProcedure
    .use(onOwnDevice(WORK_PLACE_PAGE))
    .input(setWorkPlaceInputSchema)
    .output(z.object({ rule: workPlaceSchema, delivered: z.boolean() }))
    .errors({ NOT_DELIVERED: { status: 503 } })
    .handler(({ context, input, signal, errors }) =>
      changeWorkPlace(context, context.actor, input, { signal }).catch((error: unknown) => {
        throw error instanceof RuleNotDelivered ? errors.NOT_DELIVERED() : error;
      }),
    ),

  /** A page of the audit log, newest first; `cursor` reads the page after it. */
  audit: superadminProcedure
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
   * or project undo reaches every Bot's prompt, and an instructions, Hermes setting or
   * channel owner undo is written to the Bot in Hermes before it is recorded. Undoing the rule that
   * keeps Bots on their own computer turns it off; it is turned on again only after a look at what stops.
   */
  undo: superadminProcedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(
      z.discriminatedUnion("subject", [
        changedSchema.extend({ subject: z.literal("policy") }),
        z.object({
          subject: z.enum([
            "budget",
            "limit",
            "goal",
            "project",
            "workKind",
            "dataset",
            "autonomy",
            "teamModel",
            "teamPause",
            "initiative",
            "member",
            "owner",
            "permissions",
            "account",
            "botAccess",
            "botLink",
            "channelReader",
            "restoredAccess",
            "botReach",
            "instructions",
            "skill",
            "hermesSetting",
            "channelOwner",
            "routine",
            "routineEdit",
            "toolPrice",
            "planPrice",
            "neverRule",
            "workPlace",
            "view",
            "rule",
            "app",
            "appAudience",
            "appAskLimits",
            "appRecord",
            "appUpload",
            "answer",
          ]),
        }),
        /** `left`: parts of the hand-over changed since, or memory facts it could not reach. */
        z.object({ subject: z.literal("handover"), left: z.number().int().nonnegative() }),
        /** `left`: tasks that stay in the archive, because a Bot works on one that waits for them. */
        z.object({ subject: z.literal("cardsArchived"), left: z.number().int().nonnegative() }),
      ]),
    )
    .errors({ NOT_FOUND: {}, NOT_UNDOABLE: { status: 409 }, TOO_LONG: tooLong })
    .handler(async ({ context, input, signal, errors }) => {
      if (await isAnswer(context.db, input.id)) {
        if (context.actor.kind === "bot")
          throw new ORPCError("FORBIDDEN", {
            message: "Only an owner on their own device does this.",
          });
        const owner = { id: context.person.id, name: context.person.name, owner: true };
        await undoAnswer(context, owner, input.id, signal, async ({ undo }) => {
          // The log undoes a step allowed for good; For you takes a person's other answers back.
          if (undo !== "forget") throw new AnswerNotUndoable(input.id);
        }).catch((error: unknown) => {
          if (error instanceof AnswerNotUndoable) throw errors.NOT_UNDOABLE();
          throw error;
        });
        return { subject: "answer" as const };
      }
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
        await changeInstructions(
          context,
          context.actor,
          replaced.botId,
          replaced.told,
          input.id,
        ).catch((error: unknown) => {
          if (
            error instanceof BindingError &&
            (error.reason === "unknown" || error.reason === "removed")
          )
            throw errors.NOT_UNDOABLE();
          throw error;
        });
        return { subject: "instructions" as const };
      }
      const skill = await undoSkill(context, context.actor, input.id).catch((error: unknown) => {
        if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      });
      if (skill) return { subject: "skill" as const };
      const setting = await replacedHermesSetting(context.db, input.id).catch((error: unknown) => {
        if (error instanceof EntryNotFound) throw errors.NOT_FOUND();
        if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      });
      if (setting) {
        await changeHermesSetting(context, context.actor, setting, input.id).catch(
          (error: unknown) => {
            // A Bot that is gone, or a value Hermes no longer takes, cannot come back.
            const gone =
              (error instanceof ORPCError && error.code === "NOT_FOUND") ||
              (error instanceof BindingError &&
                (error.reason === "unknown" || error.reason === "removed"));
            if (gone || error instanceof hermesSettings.SettingRefused) throw errors.NOT_UNDOABLE();
            throw error;
          },
        );
        return { subject: "hermesSetting" as const };
      }
      const paused = await pausedRoutine(context.db, input.id).catch((error: unknown) => {
        if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      });
      if (paused) {
        const back = await repairDesk(context).undoPause(context.actor, paused, input.id);
        if (!back) throw errors.NOT_UNDOABLE();
        return { subject: "routine" as const };
      }
      const edited = await undoRoutineEdit(context, input.id, signal).catch((error: unknown) => {
        // A routine or Bot that is gone, or a value Hermes no longer takes, cannot come back.
        const gone =
          (error instanceof ORPCError &&
            (error.code === "NOT_FOUND" || error.code === "ROUTINE_REFUSED")) ||
          (error instanceof BindingError &&
            (error.reason === "unknown" || error.reason === "removed"));
        if (gone || error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      });
      if (edited) return { subject: "routineEdit" as const };
      const archived = await undoArchived(
        context,
        context.actor,
        input.id,
        signature(context),
      ).catch((error: unknown) => {
        if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      });
      if (archived) return { subject: "cardsArchived" as const, ...archived };
      const plan = await undoPlanPrice(context.db, context.actor, input.id).catch(
        (error: unknown) => {
          if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
          throw error;
        },
      );
      if (plan) return { subject: "planPrice" as const };
      const never = await undoNeverRule(context, context.actor, input.id).catch(
        (error: unknown) => {
          if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
          throw error;
        },
      );
      if (never) return { subject: "neverRule" as const };
      const prices = await replacedToolPrices(context.db, input.id).catch((error: unknown) => {
        if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      });
      if (prices) {
        const { values, ...connection } = prices;
        await setToolPrices(context, context.actor, connection, values, input.id).catch(
          (error: unknown) => {
            // A Bot or a connection that is gone cannot have Hermes's stop back.
            const gone =
              (error instanceof ORPCError && error.code === "NOT_FOUND") ||
              (error instanceof BindingError &&
                (error.reason === "unknown" || error.reason === "removed"));
            if (gone) throw errors.NOT_UNDOABLE();
            throw error;
          },
        );
        return { subject: "toolPrice" as const };
      }
      const ownComputer = await turnedOnWorkPlace(context.db, input.id).catch((error: unknown) => {
        if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      });
      if (ownComputer) {
        if (context.actor.kind === "bot") throw ownDevice(WORK_PLACE_PAGE);
        await changeWorkPlace(context, context.actor, { value: "people" }, { undoes: input.id });
        return { subject: "workPlace" as const };
      }
      const decider = await replacedChannelOwner(context.db, input.id).catch((error: unknown) => {
        if (error instanceof NotUndoable) throw errors.NOT_UNDOABLE();
        throw error;
      });
      if (decider) {
        if (context.actor.kind === "bot") throw ownDevice("/settings/changes");
        const { botId, platform, userId, named } = decider;
        const { ownersChanged } = await changePlatform(
          context,
          {
            botId,
            platform,
            values: {},
            clear: [],
            ...(named ? { owner: userId } : { removeOwner: userId }),
          },
          input.id,
          signal,
        ).catch((error: unknown) => {
          // A Bot that is gone, or a platform that takes nobody's name now, cannot have it back.
          const gone =
            (error instanceof ORPCError &&
              (error.code === "NOT_FOUND" || error.code === "BAD_REQUEST")) ||
            (error instanceof BindingError &&
              (error.reason === "unknown" || error.reason === "removed"));
          if (gone) throw errors.NOT_UNDOABLE();
          throw error;
        });
        // Hermes refused it, or its lists were changed elsewhere and already say so.
        if (!ownersChanged) throw errors.NOT_UNDOABLE();
        return { subject: "channelOwner" as const };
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
        await budgetDesk(context).applyNow();
        return { subject: "budget" as const };
      }
      if (undone.subject === "limit") {
        await workLimitDesk(context).applyNow();
        return { subject: "limit" as const };
      }
      if (undone.subject === "member") {
        organizationDesk(context).changedElsewhere();
        return { subject: "member" as const };
      }
      // A closed account leaves the chart, and an opened one comes back to it.
      if (undone.subject === "account") organizationDesk(context).changedElsewhere();
      if (
        undone.subject === "owner" ||
        undone.subject === "permissions" ||
        undone.subject === "account" ||
        undone.subject === "botAccess" ||
        undone.subject === "botLink" ||
        undone.subject === "channelReader" ||
        undone.subject === "restoredAccess"
      ) {
        accessChanged(context.db);
        return { subject: undone.subject };
      }
      if (undone.subject === "botReach") {
        accessChanged(context.db);
        void requireApart(context, undone.botId).catch(() => undefined);
        return { subject: undone.subject };
      }
      if (undone.subject === "rule") {
        ruleDesk(context.db).settled();
        decisionDesk(context).ruleChanged(undone.effects);
        return { subject: "rule" as const };
      }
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
      if (undone.subject === "appAudience" || undone.subject === "appAskLimits") {
        appDesk(context.db).settled();
        return { subject: undone.subject };
      }
      if (undone.subject === "appRecord") {
        appDesk(context.db).recordChanged(undone.place);
        return { subject: undone.subject };
      }
      if (undone.subject === "appUpload") return { subject: undone.subject };
      if (undone.subject === "goal" || undone.subject === "project") {
        goalDesk(context).settled();
        return { subject: undone.subject };
      }
      if (undone.subject === "teamModel") {
        await teamModels(context).settle();
        return { subject: undone.subject };
      }
      if (undone.subject === "teamPause") {
        await budgetDesk(context).applyTeamPauses();
        return { subject: undone.subject };
      }
      if (
        undone.subject === "autonomy" ||
        undone.subject === "initiative" ||
        undone.subject === "workKind"
      )
        return { subject: undone.subject };
      if (undone.subject === "dataset") {
        datasetDesk(context).settled();
        return { subject: undone.subject };
      }
      const applied = undone.change.entry ? await publishCompany(context, undone.change) : null;
      return { subject: "policy" as const, view: await viewOf(context.db), applied };
    }),

  /**
   * A page of decisions, newest first: those waiting for a person, or the history with the Bots'
   * own decisions; `query` narrows it to the ones that hold every word (the precedent search).
   */
  decisions: protectedProcedure
    .input(decisionsInputSchema)
    .output(decisionsPageSchema)
    .handler(async ({ context, input }) => {
      const page = await listDecisions(context.db, await decisionScope(context), input);
      return { ...page, decisions: await withOwnChats(context, page.decisions) };
    }),

  /** Every decision waiting for a person, newest first, unpaged: what waits is never cut short. */
  waiting: protectedProcedure.output(waitingDecisionsSchema).handler(async ({ context }) => {
    const { decisions } = await listWaiting(context.db, await decisionScope(context));
    return { decisions: await withOwnChats(context, decisions) };
  }),

  decision: protectedProcedure
    .input(z.object({ id: z.string().min(1).max(64) }))
    .output(decisionViewSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const view = await readDecision(context.db, input.id);
      if (!view || !seesDecision(context.access, view, await viewerOf(context.db, context.access)))
        throw errors.NOT_FOUND();
      return withOwnChat(context, view);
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
    .handler(async ({ context, input, errors }) =>
      (await decisionsOf(context, input.id, errors))
        .answer(
          context.actor,
          input,
          context.person.superadmin === true,
          input.notificationDevice
            ? { device: input.notificationDevice, sessionId: context.session?.session.id }
            : undefined,
          context.person.id,
        )
        .then((view) => withOwnChat(context, view))
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /** What people did with held drafts, by Bot and way of sending, and the change that speaks for. */
  sendTrust: superadminProcedure
    .output(sendTrustSchema)
    .handler(({ context }) => readSendTrust(context.db, context.access)),

  /**
   * An owner's answer to a suggestion that still stands: yes lets the Bot send that way alone, or
   * holds it again, and no keeps the suggestion away for a while.
   */
  answerSendTrust: signedInOwnerProcedure
    .input(answerSendTrustSchema)
    .output(sendTrustSchema)
    .errors({ NOT_FOUND: {} })
    .handler(async ({ context, input, errors }) => {
      const { suggestions } = await readSendTrust(context.db, context.access);
      const found = suggestions.find(
        ({ kind, botId, way }) => kind === input.kind && botId === input.botId && way === input.way,
      );
      if (!found) throw errors.NOT_FOUND();
      if (!input.yes) await leaveSendTrust(context.db, found);
      else if (found.kind === "allow")
        await decisionDesk(context).allowSends(context.person.id, found);
      else {
        const under = await standingSend(context.db, found.botId, [found.way]);
        if (under) await decisionDesk(context).reverse(context.actor, { id: under }, true);
      }
      return readSendTrust(context.db, context.access);
    }),

  /** A Bot says what its own waiting draft rests on and where it is not sure. */
  explainDraft: protectedProcedure
    .input(explainDraftInputSchema)
    .output(z.object({ saved: z.literal(true) }))
    .errors(DECISION_ERRORS)
    .handler(async ({ context, input: { id, ...basis }, errors }) => {
      if (!context.bot)
        throw new ORPCError("FORBIDDEN", {
          message: "Only the Bot that wrote the draft says this.",
        });
      const desk = await decisionsOf(context, id, errors);
      await desk
        .explainDraft(context.bot.profile, id, basis)
        .catch((error: unknown) => refusal(error, errors));
      return { saved: true as const };
    }),

  /** Gives a waiting review a verdict on every option; the verdicts reach the Bot's Bot Chat. */
  answerReview: personProcedure
    .input(answerReviewInputSchema)
    .output(decisionViewSchema)
    .errors(DECISION_ERRORS)
    .handler(async ({ context, input, errors }) =>
      (await decisionsOf(context, input.id, errors))
        .answerReview(context.actor, input, context.person.id)
        .then((view) => withOwnChat(context, view))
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
    .handler(async ({ context, input, errors }) =>
      (await decisionsOf(context, input.id, errors))
        .reverse(context.actor, input, context.person.superadmin === true, context.person.id)
        .then((view) => withOwnChat(context, view))
        .catch((error: unknown) => refusal(error, errors)),
    ),

  /**
   * Whether the Bot's sessions carry the operating policy and the company tools, and whether the
   * server tried to give a Bot made outside Novogent both and could not.
   */
  botTools: protectedProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(z.object({ on: z.boolean(), failed: z.boolean() }))
    .handler(async ({ context, input }) => {
      const { result } = await runProfile(context, input.botId, { op: "tools" });
      if (result.op !== "tools") throw new BindingError("mismatch");
      return { on: result.on, failed: !result.on && joinFailed(context.db, input.botId) };
    }),

  /** Gives a Bot the company tools and policy, as every Bot Novogent makes gets them. */
  joinBot: superadminProcedure
    .input(z.object({ botId: botIdSchema }))
    .output(z.object({ on: z.boolean(), failed: z.boolean() }))
    .handler(async ({ context, input, signal }) => {
      const { binding } = await runProfile(context, input.botId, { op: "tools" }, signal);
      const on = await joinCompany(context, binding);
      return { on, failed: !on };
    }),
};
