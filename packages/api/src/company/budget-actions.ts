import { accounts, budget, kanban, routines, type HermesHub } from "@novogent/hermes";
import { z } from "zod";

import { planOf } from "./account-actions";
import { BindingError } from "./bindings";

const reason = z.string().min(1).max(1024);
const card = z.string().regex(kanban.CARD_ID);
const routine = z.string().min(1).max(256);
/**
 * The service a Bot's own model runs on, with what is left of its plan in percent and when that
 * window starts again, in milliseconds. `left` is null when the service reports no plan.
 */
const botPlan = z.strictObject({
  service: z.string(),
  name: z.string(),
  left: z.number().nullable(),
  resetsAt: z.number().nullable(),
});
export type BotPlan = z.infer<typeof botPlan>;
export const budgetAction = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("stop"), reason }),
  z.strictObject({ op: z.literal("resume") }),
  z.strictObject({ op: z.literal("interrupt"), reason }),
  z.strictObject({ op: z.literal("waiting") }),
  z.strictObject({ op: z.literal("park"), card, reason }),
  z.strictObject({ op: z.literal("release"), card }),
  z.strictObject({ op: z.literal("routines") }),
  z.strictObject({ op: z.literal("enable"), routine, enabled: z.boolean() }),
  z.strictObject({ op: z.literal("missed"), held: z.array(routine) }),
  z.strictObject({ op: z.literal("leaveOut"), routine }),
  z.strictObject({ op: z.literal("plan") }),
]);
export type BudgetAction = z.infer<typeof budgetAction>;
export const budgetResult = z.discriminatedUnion("op", [
  z.strictObject({ op: z.literal("stop"), sentinel: z.boolean() }),
  z.strictObject({ op: z.literal("resume") }),
  z.strictObject({ op: z.literal("interrupt"), complete: z.boolean() }),
  z.strictObject({ op: z.literal("waiting"), cards: z.array(card) }),
  z.strictObject({ op: z.literal("park"), parked: z.boolean() }),
  z.strictObject({ op: z.literal("release") }),
  z.strictObject({ op: z.literal("routines"), ids: z.array(routine) }),
  z.strictObject({ op: z.literal("enable") }),
  z.strictObject({
    op: z.literal("missed"),
    runs: z.array(z.object({ id: routine, name: z.string(), dueAt: z.number() })),
  }),
  z.strictObject({ op: z.literal("leaveOut") }),
  z.strictObject({ op: z.literal("plan"), plan: botPlan.nullable() }),
]);

/** The verified installation and profile select the board and scheduler. Card IDs alone are local. */
export async function controlBudget(
  hub: HermesHub,
  profile: string,
  action: BudgetAction,
): Promise<z.infer<typeof budgetResult>> {
  const { op } = action;
  const jobs = new routines.HermesRoutines(hub.api);
  switch (op) {
    case "stop":
      return { op, ...(await budget.stopBot(hub, profile, action.reason)) };
    case "resume":
      await budget.resumeBot(hub, profile);
      return { op };
    case "interrupt": {
      const bot = hub.bot(profile);
      const [topics, cards] = await Promise.all([
        bot.listTopics().catch(() => null),
        kanban.listCards(hub.api).catch(() => null),
      ]);
      const results = await Promise.allSettled([
        bot.interrupt(),
        ...(topics ?? []).filter((topic) => topic.running).map((topic) => bot.interrupt(topic.id)),
        jobs.cancelRuns(profile),
        ...(cards ?? [])
          .filter((card) => card.assignee === profile && card.status === "running")
          .map((card) => kanban.reclaim(hub.api, card.id, action.reason)),
      ]);
      return {
        op,
        complete:
          topics !== null &&
          cards !== null &&
          results.every((result) => result.status === "fulfilled"),
      };
    }
    case "waiting":
      return {
        op,
        cards: (await kanban.listCards(hub.api))
          .filter((row) => row.assignee === profile && ["todo", "ready"].includes(row.status))
          .map((row) => row.id),
      };
    case "park": {
      const row = await kanban.readCard(hub.api, action.card);
      if (row?.assignee !== profile || !["todo", "ready"].includes(row.status))
        return { op, parked: false };
      return {
        op,
        parked:
          (await kanban.schedule(hub.api, action.card, action.reason))?.status === "scheduled",
      };
    }
    case "release": {
      const row = await kanban.readCard(hub.api, action.card);
      if (row?.status === "scheduled" && row.assignee === profile)
        await kanban.makeReady(hub.api, action.card);
      return { op };
    }
    case "routines":
      return {
        op,
        ids: (await jobs.list(profile)).filter((job) => job.enabled !== false).map((job) => job.id),
      };
    case "plan": {
      const row = await accounts.botProvider(hub, profile);
      if (!row) return { op, plan: null };
      // A window for one family of models does not stop the service, as on its plan line.
      const [tightest] = planOf(row.usage)
        .filter((window) => window.family === null)
        .sort((a, b) => a.left - b.left);
      return {
        op,
        plan: {
          service: row.slug,
          name: accounts.serviceName(row.slug, row.name),
          left: tightest?.left ?? null,
          resetsAt: tightest?.resetsAt?.getTime() ?? null,
        },
      };
    }
    // Those the stop turned off itself (`held`) count too; one a person turned off missed nothing.
    case "missed":
      return {
        op,
        runs: (await jobs.list(profile)).flatMap((job) => {
          const dueAt = routines.overdueSince(job, Date.now());
          return dueAt !== null && (job.enabled !== false || action.held.includes(job.id))
            ? [{ id: job.id, name: routines.routineName(job), dueAt }]
            : [];
        }),
      };
    case "leaveOut":
      await jobs.leaveOut(profile, action.routine);
      return { op };
    case "enable": {
      const found = await jobs.get(profile, action.routine);
      const overdue = action.enabled && routines.overdueSince(found, Date.now()) !== null;
      // Hermes turns on no job whose one time passed, so it stays off for a person to run.
      if (overdue && found.schedule?.kind === "once") return { op };
      const job = await jobs.setEnabled(profile, action.routine, action.enabled, overdue);
      if (job.id !== action.routine || (job.enabled !== false) !== action.enabled)
        throw new BindingError("mismatch");
      return { op };
    }
  }
}
