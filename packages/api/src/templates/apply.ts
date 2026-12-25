import { changeKnowledge, publishCompany } from "../company/delivery";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { goal, project } from "@novogent/db/schema/goals";
import { groups, profiles, skillWriting, type HermesHub } from "@novogent/hermes";
import { call } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";

import { accessFor } from "../access/access";
import type { Access } from "../access/access";
import { askerOf, recordAuthority, standingOf } from "../access/authority";
import type { MakeStepper } from "../bot-making";
import { primaryProfile } from "../bot-record";
import { activeBinding, type BoundProfile } from "../company/bindings";
import { runSkillAction } from "../company/ability-dispatch";
import { chooseUse, savedUse } from "../company/skill-choices";
import { locateProfile } from "../company/profile-dispatch";
import { bindingKey, homeKey, savedBindings, planTargets } from "./placement";
import { budgetDesk } from "../company/budget";
import { goalDesk } from "../company/goals";
import { discoverBots, profileName } from "../company/identity";
import { organizationDesk } from "../company/organization";
import { type Actor } from "@novogent/db/audit";
import {
  ApprovalsNeedAPerson,
  changePolicy,
  keepingDecisions,
  loosens,
  mayReviewFor,
  readPolicy,
  REVIEWS_NEED_RIGHTS,
} from "../company/policy";
import { viewDesk } from "../company/views";
import type { Context } from "../context";
import { abilitiesRouter } from "../routers/abilities";
import { createCompanyCard } from "../company/company-board";
import { botAdminRouter } from "../routers/bot-admin";
import { makeBot } from "../company/provision";
import { groupsRouter } from "../routers/groups";
import { routinesRouter } from "../routers/routines";
import { type BotDraftInput, type BotSaved } from "../schemas/bots";
import type { OperatingPolicy } from "../schemas/company";
import { AS_INSTRUCTED, instructionsOpening, startingInstructions } from "../schemas/instructions";
import { applyStageSchema, type ApplyStage } from "../schemas/plans";
import { PLAN_MAIN, PLAN_OWNER } from "../schemas/template-format";
import { RECORDS_COMMAND, type TemplateCatalog } from "./catalog";
import { RECORDS_FILE, type Plan, type PlanBot } from "./plan";
import { joinedRecords, recordsPartSchema, recordsText, type RecordsPart } from "./records";

// Brings a plan into the company, through the same owners the apps and the Bots use, so every change
// is in the change log with its undo. It adds only what is missing and never writes over what is
// there: `done` names the parts already in place, and a part a person took away since stays away.

/** The stages of applying a plan, in their order; a Bot's own stage carries its id. */
const APPLY_STAGES: readonly ApplyStage[] = applyStageSchema.options;

/** One thing to bring in. `key` names it in `done`; one of a Bot's own ends with `@<bot>`. */
export interface ApplyPart {
  key: string;
  stage: ApplyStage;
  /** The plan's name for it, for a problem the main Bot reads. */
  part: string;
  /** The plan's Bots it needs. It is left out while one of them could not be made. */
  needs: string[];
  run: () => Promise<unknown>;
}

export interface ApplyProblem {
  part: string;
  message: string;
}

export type ApplyContext = Context & { actor: Actor; access: Access };

const plain = (text: string) => text.trim().toLowerCase();
const said = (error: unknown) =>
  (error instanceof Error ? error.message : String(error)).slice(0, 400);

/** Writes a file of the working folder unless it is there. */
async function addFile(workspace: string, path: string, content: string): Promise<void> {
  const target = join(workspace, path);
  if (existsSync(target)) return;
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content, { flag: "wx" });
}

/** Adds the plan's datasets, reports and goal numbers the company's settings lack. */
async function addRecords(workspace: string, records: RecordsPart): Promise<void> {
  const file = join(workspace, RECORDS_FILE);
  if (!existsSync(file)) return addFile(workspace, RECORDS_FILE, recordsText(records));
  const now = recordsPartSchema.parse(JSON.parse(await readFile(file, "utf8")));
  const next = joinedRecords([records, now]);
  if (JSON.stringify(next) !== JSON.stringify(now)) await writeFile(file, recordsText(next));
}

const workspacePurpose = (plan: Plan) => (plan.company ? `Workspace purpose: ${plan.company}` : "");

/** The fields {@link makeBot} takes for a Bot of the plan. */
export function botFields(plan: Plan, bot: PlanBot): BotDraftInput {
  const about = workspacePurpose(plan);
  return {
    name: bot.name,
    hue: bot.hue,
    role: bot.purpose,
    template: bot.role,
    soul: `${startingInstructions(instructionsOpening(bot.name, bot.purpose), [about, bot.instructions].filter(Boolean).join("\n\n"))}\n`,
    answerStyle: { ...AS_INSTRUCTED, ...bot.answers },
    ...(bot.starters ? { starters: bot.starters } : {}),
    avatar: { ...bot.look, color: null },
  };
}

/** The company's policy with the plan's rules in it; what the plan leaves out stays. */
export function policyWith(
  now: OperatingPolicy,
  rules: Plan["policy"],
  reviewBot: string | null,
  topicId: () => string,
): OperatingPolicy {
  const known = new Set(now.closedList.map((item) => plain(item.text ?? "")));
  return {
    ...now,
    levels: { act: rules.act ?? now.levels.act, record: rules.record ?? now.levels.record },
    spendLimitCents: rules.spendLimitCents ?? now.spendLimitCents,
    holdSends: rules.holdSends ?? now.holdSends,
    advice: rules.advice ?? now.advice,
    reviewBot: reviewBot ?? now.reviewBot,
    closedList: [
      ...now.closedList,
      ...rules.closedList
        .filter((text) => !known.has(plain(text)))
        .map((text) => ({ id: topicId(), text, on: true })),
    ],
  };
}

const ownTopic = () =>
  `own-${Array.from({ length: 10 }, () => Math.floor(Math.random() * 36).toString(36)).join("")}`;

/** The ledger's word for a Bot this plan made, as opposed to one the company had. */
export const madeKey = (id: string) => `made@${id}`;
/** The ledger's word for a Bot whose making began; without {@link madeKey} a stop cut it short. */
const begunKey = (id: string) => `begun@${id}`;

/** A proven rename keeps the role. A namesake cannot inherit it from a retired Bot. */
export function planBindings(listed: readonly BoundProfile[], done: readonly string[]) {
  const active = new Set(listed.map((bot) => bot.botId));
  const here = new Map([...savedBindings(done)].filter(([, id]) => active.has(id)));
  return { here };
}

/** What {@link applyPlan} needs to know of the company before it starts. */
interface Place {
  context: ApplyContext;
  catalog: TemplateCatalog;
  hub: HermesHub;
  workspace: string;
  /** The company Bot ID for the plan's `main`. */
  main: string;
  bindings: ReadonlyMap<string, string>;
  log: (line: string) => void;
}

/** Everything of `plan` as parts in the order they are brought in. `plan` is a starting plan. */
export function partsOf(plan: Plan, whole: Plan, place: Place): ApplyPart[] {
  const { context, catalog, hub, workspace, main, log } = place;
  const { db, actor } = context;
  const botIdFor = (role: string) => {
    const id = role === PLAN_MAIN ? main : place.bindings.get(role);
    if (!id) throw new Error(`The plan role ${role} has no active Bot`);
    return id;
  };
  const parts: ApplyPart[] = [];
  const add = (
    stage: ApplyStage,
    key: string,
    part: string,
    needs: readonly string[],
    run: () => Promise<unknown>,
  ) => parts.push({ stage, key, part, needs: needs.filter((id) => id !== PLAN_MAIN), run });

  for (const file of plan.files)
    add("files", `file:${file.path}`, `files/${file.path}`, [], () =>
      addFile(workspace, file.path, file.content),
    );
  const { records } = plan;
  if (records) {
    const command = catalog.recordsCommand();
    add("files", `file:${RECORDS_COMMAND}`, RECORDS_COMMAND, [], () =>
      addFile(workspace, command.path, command.content),
    );
    // Not by its name alone: a plan that keeps more than it did adds the new part.
    const holds = [...Object.keys(records.datasets), ...Object.keys(records.reports)];
    add("files", `records:${holds.sort().join(",")}`, "records.json", [], () =>
      addRecords(workspace, records),
    );
  }

  // Leads first, so each Bot's place can name the one it reports to.
  for (const bot of plan.bots) {
    add("bot", `tools@${bot.id}`, `bots.${bot.id}`, [bot.id], async () => {
      for (const [names, on] of [
        [bot.tools.on, true],
        [bot.tools.off, false],
      ] as const)
        for (const name of names)
          await call(abilitiesRouter.setTool, { botId: botIdFor(bot.id), name, on }, { context });
    });
    add(
      "bot",
      `place@${bot.id}`,
      `bots.${bot.id}`,
      [bot.id, bot.reportsTo].filter((id) => id !== PLAN_OWNER),
      () =>
        organizationDesk(context).set(actor, {
          key: `bot:${botIdFor(bot.id)}`,
          reportsTo:
            bot.reportsTo === PLAN_OWNER ? ownerKey(context) : `bot:${botIdFor(bot.reportsTo)}`,
          keeps: bot.keeps.join("\n"),
        }),
    );
  }

  const { reviewBot } = plan.policy;
  add("rules", "policy", "policy", reviewBot ? [reviewBot] : [], async () => {
    const { policy, updatedAt } = await readPolicy(db);
    let next = policyWith(policy, plan.policy, reviewBot ? botIdFor(reviewBot) : null, ownTopic);
    // What only a person decides stays as it was and is told; the rest of the policy arrives.
    const refused: string[] = [];
    if (actor.kind === "bot" && loosens(policy, next)) {
      next = keepingDecisions(policy, next);
      refused.push(new ApprovalsNeedAPerson().message);
    }
    const asker = askerOf(context);
    if (next.reviewBot && next.reviewBot !== policy.reviewBot) {
      if (asker && mayReviewFor(await accessFor({ db }, asker), next.reviewBot))
        await recordAuthority(db, { kind: "reviews", botId: next.reviewBot }, asker);
      else {
        next.reviewBot = policy.reviewBot;
        refused.push(REVIEWS_NEED_RIGHTS);
      }
    }
    const change = await changePolicy(db, actor, next, updatedAt?.getTime() ?? null);
    if (change.entry) await publishCompany(context, change);
    if (refused.length > 0) throw new Error(refused.join(" "));
  });
  for (const { of, bot, limitCents, warnPercent } of plan.budgets)
    add("rules", bot ? `budget:${of}@${bot}` : `budget:${of}`, "budgets", bot ? [bot] : [], () =>
      budgetDesk(context, { log }).setRule(
        actor,
        {
          botId: of === "bot" && bot ? botIdFor(bot) : null,
          team: of === "team" && bot ? `bot:${botIdFor(bot)}` : null,
        },
        { limitCents, warnPercent },
      ),
    );

  for (const each of plan.goals)
    add("goals", `goal:${each.id}`, `goals.${each.id}`, [], () => addGoal(context, each, log));

  for (const skill of plan.skills)
    for (const id of skill.bots)
      add("skills", `skill:${skill.name}@${id}`, `skills.${skill.name}`, [id], async () => {
        const botId = botIdFor(id);
        const target = await locateProfile(context, botId);
        const { primary } = await activeBinding(db, botId);
        const reader = await runSkillAction(context, botId, { op: "reader", name: skill.name });
        if (reader.other) throw new skillWriting.SkillTaken(skill.name);
        await changeKnowledge(context, async () => {
          await target.verify();
          await skillWriting.addCompanySkill(
            hub,
            skill.name,
            skill.files,
            primary ? [target.bot.profile.name] : [],
          );
          if (!primary) {
            const use = await savedUse(db, botId, skill.name);
            await chooseUse(db, botId, skill.name, use === "always" ? "always" : "needed");
          }
        });
        if (!primary) {
          const installed = await runSkillAction(context, botId, {
            op: "reader",
            name: skill.name,
          });
          if (installed.other || installed.use === "off")
            throw new Error("The Bot has not received its skill.");
        }
      });

  for (const routine of plan.routines) {
    add(
      "routines",
      `routine:${routine.id}@${routine.bot}`,
      `routines.${routine.id}`,
      [routine.bot],
      async () => {
        const botId = botIdFor(routine.bot);
        const { name, when, result, check, instruction } = routine;
        const named = async (of: string) =>
          (await call(routinesRouter.list, { botId: of }, { context })).routines.filter(
            (each) => plain(each.name) === plain(name),
          );
        const held =
          (await named(botId))[0] ??
          (await call(
            routinesRouter.create,
            {
              botId,
              name,
              when,
              result,
              from: { kind: "own", instruction },
              // A check already compares what is there now with what was there before.
              ...(check ? { remembers: false } : {}),
            },
            { context },
          ));
        // A part tried again may find the routine made and its check still missing.
        if (check && !held.check)
          await call(routinesRouter.setCheck, { botId, routineId: held.id, check }, { context });
        // Its own Bot is here now, so whoever ran it until then stops.
        const until = whole.routines.find((each) => each.id === routine.id)?.until;
        if (until && until !== routine.bot)
          for (const each of await named(botIdFor(until)))
            await call(
              routinesRouter.remove,
              { botId: botIdFor(until), routineId: each.id },
              { context },
            );
      },
    );
  }

  if (plan.main.keeps.length > 0)
    add("main", "place@main", "main", [], () =>
      organizationDesk(context).set(actor, {
        key: `bot:${main}`,
        reportsTo: ownerKey(context),
        keeps: plan.main.keeps.join("\n"),
      }),
    );
  const { instructions } = plan.main;
  if (instructions || plan.company)
    add("main", "instructions@main", "main", [], async () => {
      const { soul } = await profiles.describeProfile(hub, profileName(hub, main));
      const brings = [workspacePurpose(plan), instructions ?? ""]
        .filter((text) => text && !soul.includes(text))
        .join("\n\n");
      if (brings)
        await call(
          botAdminRouter.setInstructions,
          { botId: main, soul: `${soul.trim()}\n\n${brings}` },
          { context },
        );
    });

  for (const { id, view } of plan.views)
    add("views", `view:${id}`, `views.${id}`, [], async () => {
      const desk = viewDesk(db);
      if ((await desk.list()).some((each) => each.name === id)) return;
      const { title, use, schema, sample } = view.manifest;
      await desk.save(actor, { name: id, title, use, schema, sample, template: view.page });
    });

  for (const { name, bots } of plan.groups)
    add("groups", `group:${name}`, "groups", bots, async () => {
      const rooms = await groups.listRooms(hub);
      if (rooms.some((room) => plain(room.name) === plain(name))) return;
      await call(groupsRouter.create, { name, botIds: bots.map(botIdFor) }, { context });
    });

  for (const { id, firstTask } of plan.bots)
    if (firstTask)
      add("tasks", `task@${id}`, `bots.${id}.firstTask`, [id], () =>
        createCompanyCard(
          context,
          {
            ...firstTask,
            botId: botIdFor(id),
            goalMode: false,
            // A first task belongs to the new Bot even when its creation reply never arrived.
            idempotencyKey: `template-first-${botIdFor(id)}`,
          },
          standingOf(context),
        ),
      );
  return parts;
}

/** The person who applies the plan, as the organization names them; nobody for a run without one. */
const ownerKey = ({ session, bot }: Context): string | null => {
  const person = session?.user ?? bot?.person;
  return person ? `person:${person.id}` : null;
};

async function addGoal(
  { db, hermes, actor }: ApplyContext,
  wanted: Plan["goals"][number],
  log: (line: string) => void,
): Promise<void> {
  const desk = goalDesk({ db, hermes }, { log });
  const active = await db.select().from(goal).where(isNull(goal.archivedAt));
  const { title, target, unit, kind, sourceFile, projects } = wanted;
  const goalId =
    active.find((row) => plain(row.title) === plain(title))?.id ??
    (await desk.saveGoal(actor, { title, target, unit, sourceFile, kind }));
  const there = await db
    .select({ title: project.title })
    .from(project)
    .where(and(eq(project.goalId, goalId), isNull(project.archivedAt)));
  for (const each of projects)
    if (!there.some((row) => plain(row.title) === plain(each)))
      await desk.saveProject(actor, { goalId, title: each });
}

/** Bots in an order where each one's lead comes before it. */
export function leadsFirst(bots: readonly PlanBot[]): PlanBot[] {
  const left = new Map(bots.map((bot) => [bot.id, bot]));
  const sorted: PlanBot[] = [];
  const take = (bot: PlanBot) => {
    if (!left.delete(bot.id)) return;
    const lead = left.get(bot.reportsTo);
    if (lead) take(lead);
    sorted.push(bot);
  };
  for (const bot of bots) take(bot);
  return sorted;
}

export interface ApplyListener {
  /** The stages this run has work for, in order, before the first one starts. */
  steps?: (steps: readonly { stage: ApplyStage; bot: string | null }[]) => void;
  /** A stage starts; a Bot's own stage names it. */
  stage?: (stage: ApplyStage, bot: string | null) => void;
  /** A Bot takes one of its making steps. */
  making?: (bot: string, step: Parameters<MakeStepper>[0]) => void;
  made?: (bot: string, saved: BotSaved) => void;
  /** Kept after every part, so a server that stops goes on from here. */
  done?: (done: readonly string[]) => Promise<void>;
  problem?: (problem: ApplyProblem) => void;
}

/**
 * Brings the parts of `plan` that are not in `done` into the company. A part that fails is told and
 * the rest goes on; applying again tries it once more.
 */
export async function applyPlan(
  { context, catalog }: { context: ApplyContext; catalog: TemplateCatalog },
  {
    plan,
    whole = plan,
    done: already = [],
    homes = {},
    log = () => undefined,
  }: {
    /** What stands now (`startingPlan`), and the plan with everyone added later. */
    plan: Plan;
    whole?: Plan;
    done?: readonly string[];
    homes?: Record<string, string>;
    log?: (line: string) => void;
  },
  listener: ApplyListener = {},
): Promise<{ done: string[]; problems: ApplyProblem[] }> {
  const hub = await context.hermes();
  const { workspace } = hub;
  if (!workspace) throw new Error("This company has no working folder");
  const listed = await discoverBots(hub);
  const main = primaryProfile(listed)?.botId;
  if (!main) throw new Error("Cannot identify the main Bot");
  const { roles } = await planTargets(context, plan, already, homes);
  const here = new Map<string, string>();
  const missing = new Set<string>();
  const destinations = new Map<string, string>();

  const bots = leadsFirst(plan.bots);
  const done = new Set(already);
  for (const { id, home, botId, issue } of roles) {
    if (issue) {
      missing.add(id);
      continue;
    }
    destinations.set(id, home);
    done.add(homeKey(id, home));
    if (botId) {
      here.set(id, botId);
      done.add(bindingKey(id, botId));
    }
  }
  if (done.size !== already.length) await listener.done?.([...done]);

  // A Bot the company had before this plan keeps its work, so it gets no first task.
  const toMake = (id: string) => {
    const botId = here.get(id);
    return !missing.has(id) && (!botId || done.has(begunKey(botId)));
  };
  const isNew = (id: string) => {
    const botId = here.get(id);
    return toMake(id) || (botId !== undefined && done.has(madeKey(botId)));
  };
  const parts = partsOf({ ...plan, bots }, whole, {
    context,
    catalog,
    hub,
    workspace,
    main,
    bindings: here,
    log,
  }).filter((part) => part.stage !== "tasks" || part.needs.every(isNew));
  const partsIn = (stage: ApplyStage, bot: string | null) =>
    parts.filter(
      (part) =>
        part.stage === stage && !done.has(part.key) && (!bot || part.part === `bots.${bot}`),
    );
  const steps = APPLY_STAGES.flatMap((stage): { stage: ApplyStage; bot: string | null }[] =>
    stage === "bot"
      ? bots
          .filter(({ id }) => toMake(id) || partsIn(stage, id).length > 0)
          .map(({ id }) => ({ stage, bot: id }))
      : partsIn(stage, null).length > 0
        ? [{ stage, bot: null }]
        : [],
  );
  listener.steps?.(steps);

  const problems: ApplyProblem[] = [];
  const failed = (part: string, error: unknown) => {
    const problem = { part, message: said(error) };
    problems.push(problem);
    listener.problem?.(problem);
  };
  for (const { id } of bots)
    if (missing.has(id))
      failed(
        `bots.${id}`,
        `Cannot place this role: ${roles.find((role) => role.id === id)?.issue}.`,
      );

  // One Bot at a time: Hermes takes about a minute for a new profile and times out on several.
  for (const step of steps) {
    listener.stage?.(step.stage, step.bot);
    const bot = bots.find((each) => each.id === step.bot);
    if (bot && toMake(bot.id)) {
      try {
        const making = (at: Parameters<MakeStepper>[0]) => listener.making?.(bot.id, at);
        const home = destinations.get(bot.id);
        if (!home) throw new Error("No verified destination for this role.");
        const saved = await makeBot(
          context,
          { ...botFields(plan, bot), profileName: bot.id, home },
          making,
          {
            resumeId: here.get(bot.id),
            created: async (botId) => {
              here.set(bot.id, botId);
              done.add(bindingKey(bot.id, botId));
              done.add(begunKey(botId));
              await listener.done?.([...done]);
            },
          },
        );
        listener.made?.(bot.id, saved);
        done.delete(begunKey(saved.bot.id));
        done.add(madeKey(saved.bot.id));
        await listener.done?.([...done]);
      } catch (error) {
        missing.add(bot.id);
        failed(`bots.${bot.id}`, error);
        continue;
      }
    }
    for (const { key, part, needs, run } of partsIn(step.stage, step.bot)) {
      if (needs.some((id) => missing.has(id))) continue;
      try {
        await run();
        done.add(key);
        await listener.done?.([...done]);
      } catch (error) {
        failed(part, error);
      }
    }
  }
  return { done: [...done], problems };
}
