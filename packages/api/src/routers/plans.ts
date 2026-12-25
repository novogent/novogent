import type { Database } from "@novogent/db";
import { planTargets, previewPlacement } from "../templates/placement";
import { ORPCError } from "@orpc/server";
import { z } from "zod";

import { primaryProfile } from "../bot-record";
import { discoverBots } from "../company/identity";
import type { Context } from "../context";
import { superadminProcedure } from "../index";
import { askerOf } from "../access/authority";
import { conversationFor } from "../company/conversations";
import { sendToChat } from "../live/submit";
import { newProfileNameSchema } from "../schemas/bots";
import {
  placementInput,
  planPlacement,
  planCheckSchema,
  planPartSchema,
  planStateSchema,
  type ApplyStep,
  type PlanState,
} from "../schemas/plans";
import { templateLanguageSchema, templateSlugSchema } from "../schemas/template-format";
import { templateTextSchema } from "../schemas/templates";
import type { ApplyContext, ApplyProblem } from "../templates/apply";
import { templateCatalog } from "../templates/catalog";
import { afterCheck, planCost } from "../templates/check";
import {
  isReady,
  PLAN_FOLDER,
  readDraft,
  setBotStart,
  startDraft,
  UnknownTemplate,
  type Draft,
} from "../templates/draft";
import {
  applyInstall,
  companyIsSetUp,
  currentPlan,
  recordInstall,
  type Install,
} from "../templates/installs";
import { startingPlan, type Plan } from "../templates/plan";
import { partName, planTexts, planView } from "../templates/view";

// The company's plan (templates/README.md): the main Bot writes it from a template in the working
// folder, the owner agrees to it once, and the server brings it in. Hermes has no notion of a
// company, so this is Novogent's own (rung 4); every part goes through the owner of its kind.

const PLAN_ERRORS = {
  NO_PLAN: { status: 404 },
  NO_FOLDER: { status: 409 },
  NOT_READY: { status: 422 },
  APPLYING: { status: 409 },
} as const;

type Reads = Pick<Context, "db" | "hermes" | "installations" | "templatesDir">;

/** The run that brings the plan in, one a company; it goes on when the person leaves. */
const runs = new WeakMap<Database, { steps: ApplyStep[] }>();

/** The company's Hermes and working folder (null without one), with this Novogent's templates. */
async function placeOf(context: Pick<Reads, "hermes" | "templatesDir">) {
  const hub = await context.hermes();
  return { hub, workspace: hub.workspace ?? null, catalog: templateCatalog(context.templatesDir) };
}

async function draftOf(context: Reads): Promise<{ draft: Draft; install: Install | null } | null> {
  const { workspace, catalog } = await placeOf(context);
  if (!workspace) return null;
  const install = await currentPlan(context.db);
  const draft = await readDraft(workspace, catalog, {
    applied: install?.appliedAt != null,
  });
  return draft && { draft, install };
}

async function stateOf(context: Reads): Promise<PlanState | null> {
  const found = await draftOf(context);
  if (!found) return null;
  const { draft, install } = found;
  const here = new Map<string, string>();
  if (draft.plan) {
    const { roles } = await planTargets(context, draft.plan, install?.done ?? [], {});
    for (const role of roles) if (role.botId && !role.issue) here.set(role.id, role.botId);
  }
  return {
    plan: draft.plan && planView(draft.plan, here),
    ready: isReady(draft),
    issues: draft.issues,
    changes: draft.changes,
    appliedAt: install?.appliedAt?.getTime() ?? null,
    problems: (install?.problems ?? []).map(({ part, message }) => ({
      part,
      name: draft.plan && partName(draft.plan, part),
      message,
    })),
    steps: runs.get(context.db)?.steps ?? null,
  };
}

/** What the main Bot is told once the plan is in, in English; it writes to the owner in its language. */
export function appliedPrompt(
  plan: Pick<Plan, "bots" | "language">,
  made: readonly string[],
  problems: readonly ApplyProblem[],
): string {
  const language = new Intl.DisplayNames(["en"], { type: "language" }).of(plan.language);
  const accounts = plan.bots.flatMap((bot) =>
    made.includes(bot.id) ? bot.accounts.map((account) => `${bot.id}: ${account.name}`) : [],
  );
  const list = (lines: readonly string[]) => lines.map((line) => `- ${line}`).join("\n");
  return [
    `Novogent finished applying the workspace plan (${PLAN_FOLDER}).`,
    made.length > 0 ? `New Bots: ${made.join(", ")}.` : "",
    problems.length > 0
      ? `These parts did not arrive:\n${list(problems.map(({ part, message }) => `${part}: ${message}`))}\nFix what you can with your own tools. The rest is tried again when the owner asks you to apply the plan once more, or does it on the plan's page.`
      : "Every part is in place.",
    accounts.length > 0
      ? `These accounts are still needed, and only a person can give them:\n${list(accounts)}\nAsk for them one at a time, starting with the one whose Bot has work waiting.`
      : "",
    `Write one short message to the owner in ${language}. Say what is ready, who will do the next task and what still needs their input. Mention a schedule only if one was set. Leave out what they already agreed to.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/** Brings the plan in behind the answer, keeping its steps for {@link stateOf}. */
async function bringIn(
  context: ApplyContext,
  whole: Plan,
  homes: Record<string, string>,
  run: { steps: ApplyStep[] },
): Promise<void> {
  const { db, actor } = context;
  const { hub, catalog } = await placeOf(context);
  const plan = startingPlan(whole);
  const install =
    (await currentPlan(db)) ??
    (await recordInstall(db, actor, {
      kind: "company",
      template: whole.id,
      version: whole.version,
    }));
  const made: string[] = [];
  let now: ApplyStep | undefined;
  const settle = () => {
    if (now?.state === "working") now.state = "done";
  };
  const { problems } = await applyInstall(
    { context, catalog },
    install,
    { plan, whole, homes },
    {
      steps: (steps) => {
        run.steps = steps.map((step) => ({ ...step, state: "waiting" }));
      },
      stage: (stage, bot) => {
        settle();
        now = run.steps.find((step) => step.stage === stage && step.bot === bot);
        if (now) now.state = "working";
      },
      problem: () => {
        if (now) now.state = "failed";
      },
      made: (bot) => made.push(bot),
    },
  );
  settle();
  const main = primaryProfile(await discoverBots(hub));
  if (main) {
    const { botId } = main;
    const asker = askerOf(context);
    const topic = asker ? await conversationFor(context, botId, asker, null) : null;
    await sendToChat(hub, { botId, topic }, appliedPrompt(plan, made, problems), { hidden: true });
  }
}

export const plansRouter = {
  /** The company's plan with what is wrong, what changed and how far it is in; null without one. */
  read: superadminProcedure
    .output(planStateSchema.nullable())
    .handler(({ context }) => stateOf(context)),

  /** What is wrong with the plan and how it differs from its template, after an edit. */
  check: superadminProcedure
    .output(planCheckSchema)
    .errors(PLAN_ERRORS)
    .handler(async ({ context, errors }) => {
      const found = await draftOf(context);
      if (!found) throw errors.NO_PLAN();
      const { plan, issues, changes } = found.draft;
      const ready = isReady(found.draft);
      return {
        ready,
        issues,
        changes,
        cost: plan && { start: planCost(startingPlan(plan)), all: planCost(plan) },
        next: afterCheck(ready, await companyIsSetUp(context.db)),
      };
    }),

  /** The long texts behind one part of the plan, such as a Bot's instructions or a skill's files. */
  text: superadminProcedure
    .input(z.object({ part: planPartSchema }))
    .output(z.array(templateTextSchema))
    .errors(PLAN_ERRORS)
    .handler(async ({ context, input, errors }) => {
      const plan = (await draftOf(context))?.draft.plan;
      if (!plan) throw errors.NO_PLAN();
      const texts = planTexts(plan, input.part);
      if (!texts) throw new ORPCError("NOT_FOUND", { message: "The plan has no such part." });
      return texts;
    }),

  /**
   * Writes a company template into the working folder as the plan, or an empty plan for null, for
   * the main Bot to adapt. The plan that was there is kept under `company/plans`.
   */
  start: superadminProcedure
    .input(z.object({ template: templateSlugSchema.nullable(), language: templateLanguageSchema }))
    .output(z.object({ folder: z.string() }))
    .errors(PLAN_ERRORS)
    .handler(async ({ context, input, errors }) => {
      if (runs.has(context.db)) throw errors.APPLYING();
      const { workspace, catalog } = await placeOf(context);
      if (!workspace) throw errors.NO_FOLDER();
      const plan = await startDraft(workspace, catalog, input).catch((error: unknown) => {
        if (error instanceof UnknownTemplate)
          throw new ORPCError("NOT_FOUND", { message: "No such template." });
        throw error;
      });
      await recordInstall(context.db, context.actor, {
        kind: "company",
        template: plan.id,
        version: plan.version,
      });
      return { folder: PLAN_FOLDER };
    }),

  /** Puts a Bot of the plan on the starting team, or leaves it for later. */
  setBot: superadminProcedure
    .input(z.object({ id: newProfileNameSchema, start: z.enum(["now", "later"]) }))
    .output(z.object({ start: z.enum(["now", "later"]) }))
    .errors(PLAN_ERRORS)
    .handler(async ({ context, input, errors }) => {
      if (runs.has(context.db)) throw errors.APPLYING();
      const { workspace } = await placeOf(context);
      if (!workspace || !(await draftOf(context))?.draft.plan) throw errors.NO_PLAN();
      if (!(await setBotStart(workspace, input.id, input.start)))
        throw new ORPCError("NOT_FOUND", { message: "The plan has no such Bot." });
      return { start: input.start };
    }),

  /** Read the receiving Hermes before making a profile or applying a dependent part. */
  placement: superadminProcedure
    .input(placementInput)
    .output(planPlacement)
    .errors(PLAN_ERRORS)
    .handler(async ({ context, input, errors }) => {
      const found = await draftOf(context);
      if (!found?.draft.plan) throw errors.NO_PLAN();
      return previewPlacement(
        context,
        startingPlan(found.draft.plan),
        found.install?.done ?? [],
        input.homes,
      );
    }),

  /**
   * Brings the plan in: its Bots, rules, goals, skills, routines and first tasks. It adds what is
   * missing and changes nothing that is there. The answer comes at once; `read` shows the steps,
   * and the main Bot hears when it is done.
   */
  apply: superadminProcedure
    .input(placementInput)
    .output(z.object({ started: z.literal(true) }))
    .errors(PLAN_ERRORS)
    .handler(async ({ context, input, errors }) => {
      const { db } = context;
      if (runs.has(db)) throw errors.APPLYING();
      const run: { steps: ApplyStep[] } = { steps: [] };
      runs.set(db, run);
      try {
        const found = await draftOf(context);
        if (!found) throw errors.NO_PLAN();
        const { plan } = found.draft;
        if (!plan || !isReady(found.draft)) throw errors.NOT_READY();
        const { roles } = await previewPlacement(
          context,
          startingPlan(plan),
          found.install?.done ?? [],
          input.homes,
        );
        if (roles.some((role) => role.issue)) throw errors.NOT_READY();
        void bringIn(
          context,
          plan,
          Object.fromEntries(roles.map((role) => [role.id, role.home])),
          run,
        )
          .catch((error: unknown) => {
            // The plan's page shows it as not applied; the server's log keeps why.
            // @allow-console
            console.error(
              "Bringing in the company's plan failed:",
              error instanceof Error ? error.message : "unknown error",
            );
          })
          .finally(() => runs.delete(db));
      } catch (error) {
        runs.delete(db);
        throw error;
      }
      return { started: true as const };
    }),
};
