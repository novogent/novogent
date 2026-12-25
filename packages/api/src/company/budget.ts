import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import {
  budgetEvent,
  budgetReading,
  budgetRule,
  COMPANY_BUDGET,
  PLAN_RESERVE,
  type PlanStop,
  type StoredUsage,
} from "@novogent/db/schema/budget";
import { botBinding } from "@novogent/db/schema/installations";
import { auditEntry, decision } from "@novogent/db/schema/company";
import { workHold } from "@novogent/db/schema/waiting";
import type { botModels } from "@novogent/hermes";
import { and, asc, desc, eq, gte, inArray, isNotNull, ne } from "drizzle-orm";

import { activeBinding, BindingError } from "./bindings";
import { controlBudget, type BotPlan, type BudgetAction } from "./budget-actions";
import { readPolicy } from "./policy";
import { companyDirectory, type CompanySource } from "./installations";
import {
  cents,
  companyTotal,
  currentSpend,
  meteredSpend,
  readings,
  type MeteredSpend,
} from "./meter";
import { latestPause, recordPause, rootPauses, type PauseTarget, type RootState } from "./pause";
import {
  askOwners,
  closePleas,
  EVERY_BOT,
  keepMissed,
  leaveMissed,
  missedRuns,
  openPleas,
  type MissedRun,
} from "./pleas";
import { pausedTeamOf, pausedTeams, pauseRule, writeTeamPauseIn } from "./team-pause";
import { companySpend } from "./usage";
import { withToolSpend } from "./tool-charges";
import { refreshWorkUsage } from "./work-usage";
import { notifierFor } from "../push/notifier";
import {
  budgetValuesSchema,
  type BudgetMonth,
  type BudgetScope,
  type BudgetState,
  type BudgetStopper,
  type BudgetValues,
} from "../schemas/budget";
import type { NoteFact } from "../schemas/notifications";
import type { MissedRoutines, WorkPlea } from "../schemas/pleas";
import { CompanyDesk } from "./desk";
import { heldByPlan } from "./plan-marks";
import { cardStands } from "./standing-work";
import { profileName } from "./identity";
import { leadsOf, parseMember, reportingLines } from "./organization";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import {
  baselineFor,
  monthBefore,
  monthOf,
  monthSpend,
  monthStart,
  storedSpend,
  type MonthSpend,
  type UsageReading,
} from "./spend";

// Budgets (ADR-024): the server reads each Bot's spend from Hermes, tells people at a budget's
// warning share, and stops a Bot at its limit with Hermes's own stop and the plugin's gate. A stop
// lasts until the limit rises above the month's spend, a person resumes the Bot, the month turns
// or, for a team's, the Bot leaves the team; lifting it releases exactly what it parked and paused.
// A team is read from the organization chart on every pass, so it is always the chart as it stands.
//
// A subscription has no price, so no budget in dollars measures it. The operating policy's plan
// reserve stops a Bot whose own model runs on a subscription once no more than that share is left,
// with the same stop, until the subscription starts again or a person resumes the Bot.
//
// A team an owner paused stops its Bots the same way, until the pause ends, the Bot leaves the team
// or a person resumes that one Bot.

/** How often spend is read while some budget exists, and otherwise, to keep month baselines close. */
const WATCH_MS = 20_000;
const IDLE_MS = 15 * 60_000;
/** How often each Bot's plan is read while the policy keeps a share back. */
const PLAN_MS = 60_000;
const PLANS_AT_ONCE = 4;
/** How long a person's resume holds when the service does not say when its plan starts again. */
const PLAN_RESUME_MS = 24 * 60 * 60_000;

/** A procedure's refusal of work that would start a Bot's turn while the company is paused. */
export const PAUSED_ERROR = { PAUSED: { status: 409 } } as const;

/** A budget's rule id: the company's, `bot:<Bot ID>` or `team:<member key>`. */
export const ruleIdOf = ({ botId, team }: BudgetScope) =>
  team !== null ? `team:${team}` : botId === null ? COMPANY_BUDGET : `bot:${botId}`;

/** Whose budget a rule id names; the team, for a stop of its pause. */
export function scopeOfRule(ruleId: string): BudgetScope {
  const paused = pausedTeamOf(ruleId);
  if (paused !== null) return { botId: null, team: paused };
  if (ruleId.startsWith("team:")) return { botId: null, team: ruleId.slice(5) };
  if (ruleId.startsWith("bot:")) return { botId: ruleId.slice(4), team: null };
  return { botId: null, team: null };
}

function stopperOf(ruleId: string): BudgetStopper {
  if (pausedTeamOf(ruleId) !== null) return "teamPause";
  if (ruleId.startsWith("team:")) return "team";
  if (ruleId === COMPANY_BUDGET) return "company";
  return ruleId === PLAN_RESERVE ? "plan" : "bot";
}
const NARROWEST: Record<BudgetStopper, number> = {
  bot: 0,
  team: 1,
  teamPause: 2,
  company: 3,
  plan: 4,
};

/** Whether the Bot belongs to the team `lead` leads in the chart: it is the lead or reports to it. */
const inTeam = (lines: ReadonlyMap<string, string | null>, botId: string, lead: string) =>
  `bot:${botId}` === lead || leadsOf(lines, `bot:${botId}`).includes(lead);

const PARK_REASON = "Waiting until the assigned Bot may work again.";
const dollars = (amount: number) => `$${(amount / 100).toFixed(2)}`;
const newId = () => randomBytes(12).toString("base64url");

type BudgetTarget = { home: object; binding: string };

export interface BudgetHermes {
  connection(botId: string): Promise<BudgetTarget | null>;
  bots(): Promise<string[]>;
  usage(botId: string): Promise<botModels.BotUsage>;
  /** The service the Bot's own model runs on and what is left of its plan. */
  plan(botId: string): Promise<BotPlan | null>;
  stop(botId: string, reason: string): Promise<{ sentinel: boolean }>;
  resume(botId: string): Promise<void>;
  /**
   * Ends the work the Bot has running: the turns of its Bot Chat and topics, its routine runs and
   * the workers on its cards, which go back to `ready`.
   */
  endWork(botId: string, reason: string): Promise<void>;
  /** The Bot's Kanban cards that have not started: `todo` and `ready`. */
  waitingCards(botId: string): Promise<string[]>;
  park(botId: string, cardId: string, reason: string): Promise<boolean>;
  /** Moves a parked card back to `ready` when it is still parked. */
  release(botId: string, cardId: string): Promise<void>;
  enabledRoutines(botId: string): Promise<string[]>;
  /** Turned on again, a routine goes on at its next time and never makes up for one it missed. */
  setRoutine(botId: string, id: string, enabled: boolean): Promise<void>;
  /** The routines whose time has passed, with those of `held` that the stop turned off. */
  missed(botId: string, held: readonly string[]): Promise<MissedRun[]>;
  /** Keeps Hermes from making up for a missed run by itself once the stop ends. */
  leaveOut(botId: string, id: string): Promise<void>;
  botName(botId: string): Promise<string | null>;
  pauses(desired: boolean | null, scope?: PauseTarget): Promise<RootState[]>;
}

/** The Bots a rule covers among `bots`: every one, the rule's Bot, or the team's. */
export function coveredBy(
  rule: { botId: string | null; team: string | null },
  bots: readonly string[],
  lines: ReadonlyMap<string, string | null>,
): string[] {
  const { team } = rule;
  if (team !== null) return bots.filter((id) => inTeam(lines, id, team));
  return rule.botId === null ? [...bots] : bots.filter((id) => id === rule.botId);
}

/** Whether a budget limits the Bot: its own, a team's it belongs to or the company's. */
export async function hasBudget(db: Database, botId: string): Promise<boolean> {
  const rules = (await db.select({ id: budgetRule.id }).from(budgetRule)).map(({ id }) =>
    scopeOfRule(id),
  );
  if (rules.length === 0) return false;
  const lines = await reportingLines(db);
  return rules.some((rule) => coveredBy(rule, [botId], lines).length > 0);
}

/** A single budget pass reads all homes once. Every effect verifies its target again. */
export function budgetHermes(context: CompanySource): BudgetHermes {
  let readings: ReturnType<typeof companySpend> | undefined;
  const snapshots = () => (readings ??= companySpend(context));
  const run = async (botId: string, action: BudgetAction) => {
    const remote = await context.installations?.remoteBinding(botId, context.candidate);
    if (remote) return remote.home.budget(remote.bot, action);
    const hub = await context.hermes(botId);
    return controlBudget(hub, profileName(hub, botId), action);
  };
  return {
    connection: async (botId) => {
      const binding = await activeBinding(context.db, botId);
      const home = binding.primary
        ? await context.hermes()
        : context.installations?.destination(binding.installationId, context.candidate);
      if (!home || ("signal" in home && home.signal.aborted)) return null;
      return { home, binding: binding.bindingId };
    },
    bots: async () => [...(await snapshots()).keys()],
    usage: async (botId) => {
      const usage = (await snapshots()).get(botId);
      if (!usage) throw new BindingError("unreachable");
      return usage;
    },
    plan: async (botId) => {
      const result = await run(botId, { op: "plan" });
      if (result.op !== "plan") throw new BindingError("mismatch");
      return result.plan;
    },
    stop: async (botId, reason) => {
      const result = await run(botId, { op: "stop", reason });
      if (result.op !== "stop") throw new BindingError("mismatch");
      return { sentinel: result.sentinel };
    },
    resume: async (botId) => {
      await run(botId, { op: "resume" });
    },
    endWork: async (botId, reason) => {
      const result = await run(botId, { op: "interrupt", reason });
      if (result.op !== "interrupt" || !result.complete) throw new BindingError("unreachable");
    },
    waitingCards: async (botId) => {
      const result = await run(botId, { op: "waiting" });
      if (result.op !== "waiting") throw new BindingError("mismatch");
      return result.cards;
    },
    park: async (botId, card, reason) => {
      const result = await run(botId, { op: "park", card, reason });
      if (result.op !== "park") throw new BindingError("mismatch");
      return result.parked;
    },
    release: async (botId, card) => {
      // Parked twice: the person it runs for may have lost the right to give this work meanwhile.
      const { installationId } = await activeBinding(context.db, botId);
      const at = { installationId, cardId: card };
      if (!(await cardStands(context.db, at, botId))) return;
      // Its plan was stopped while it was parked, and only the plan's own Resume starts it again.
      if (await heldByPlan(context.db, at)) return;
      await run(botId, { op: "release", card });
    },
    enabledRoutines: async (botId) => {
      const result = await run(botId, { op: "routines" });
      if (result.op !== "routines") throw new BindingError("mismatch");
      return result.ids;
    },
    setRoutine: async (botId, routine, enabled) => {
      await run(botId, { op: "enable", routine, enabled });
    },
    missed: async (botId, held) => {
      const result = await run(botId, { op: "missed", held: [...held] });
      if (result.op !== "missed") throw new BindingError("mismatch");
      return result.runs;
    },
    leaveOut: async (botId, routine) => {
      await run(botId, { op: "leaveOut", routine });
    },
    botName: async (botId) =>
      (await companyDirectory(context)).bots.find((bot) => bot.id === botId)?.name ?? null,
    pauses: (desired, scope) => rootPauses(context, desired, scope),
  };
}

const planView = (plan: PlanStop | null) =>
  plan && { name: plan.name, left: plan.left, keep: plan.keep, resetsAt: plan.resetsAt };

/** What the Bot and its cards read about its stop. */
function stopReason({ ruleId, spentCents, limitCents, month, data }: EventRow): string {
  if (data?.plan) {
    const { name, left, keep, resetsAt } = data.plan;
    const until = resetsAt ? ` It starts again at ${new Date(resetsAt).toISOString()}.` : "";
    return `Its ${name} subscription has ${left}% left, and the company keeps ${keep}% back.${until}`;
  }
  if (pausedTeamOf(ruleId) !== null) return "An owner paused its team.";
  const scope = scopeOfRule(ruleId);
  const whose = scope.team !== null ? "its team's" : scope.botId === null ? "the company's" : "its";
  return `It spent ${dollars(spentCents)} of ${whose} ${dollars(limitCents)} budget for ${month}.`;
}

type EventRow = typeof budgetEvent.$inferSelect;
type RuleRow = typeof budgetRule.$inferSelect;

/** The stops still in force: a rule's `stopped` on a Bot with no later `resumed` or `lifted`. */
export async function activeStops(
  db: Pick<Database, "select">,
  botId?: string,
): Promise<EventRow[]> {
  const rows = await db
    .select()
    .from(budgetEvent)
    .where(
      and(
        inArray(budgetEvent.kind, ["stopped", "resumed", "lifted"]),
        botId === undefined ? undefined : eq(budgetEvent.botId, botId),
      ),
    )
    .orderBy(asc(budgetEvent.at), asc(budgetEvent.id));
  const latest = new Map<string, EventRow>();
  for (const row of rows) latest.set(`${row.ruleId}\u0000${row.botId ?? ""}`, row);
  return [...latest.values()].filter((row) => row.kind === "stopped");
}

/**
 * An escalation, a budget and an AI account that is out can hold the same card, even across a
 * reassignment on its board.
 */
export async function cardHeld(
  db: Pick<Database, "select">,
  botId: string,
  cardId: string,
  exceptDecision?: string,
): Promise<boolean> {
  const waiting = await db
    .select({ botId: decision.botId })
    .from(decision)
    .where(
      and(
        eq(decision.cardId, cardId),
        eq(decision.status, "pending"),
        exceptDecision ? ne(decision.id, exceptDecision) : undefined,
      ),
    );
  const stopped = (await activeStops(db)).filter((stop) => stop.data?.cards?.includes(cardId));
  const parked = await db
    .select({ botId: workHold.botId })
    .from(workHold)
    .where(and(eq(workHold.kind, "card"), eq(workHold.workId, cardId), eq(workHold.state, "held")));
  const owners = [...waiting, ...stopped, ...parked].flatMap((row) =>
    row.botId ? [row.botId] : [],
  );
  if (!owners.length) return false;
  if (owners.includes(botId)) return true;
  const { installationId } = await activeBinding(db, botId);
  const [held] = await db
    .select({ id: botBinding.id })
    .from(botBinding)
    .where(and(eq(botBinding.installationId, installationId), inArray(botBinding.botId, owners)))
    .limit(1);
  return !!held;
}

/**
 * The server's side of budgets for one installation. Rules, events and readings live in the
 * database, so a restarted server keeps its stops and reads on from its baselines.
 */
export class BudgetDesk extends CompanyDesk {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running: Promise<void> | null = null;
  private queued: Promise<void> | null = null;
  private stopped = true;
  private missing = new Set<string>();
  private lastMetered = 0;
  private readonly plans = new Map<string, { at: number; plan: BotPlan | null }>();
  private readonly receipts = new Map<
    string,
    BudgetTarget & {
      action: "stop" | "resume";
      status: "applied" | "failed";
      workEnded: boolean | null;
    }
  >();
  private tail = Promise.resolve();

  private exclusive<T>(run: () => Promise<T>) {
    const work = this.tail.then(run);
    this.tail = work.then(
      () => undefined,
      () => undefined,
    );
    return work;
  }
  /** The company-wide pause as last seen, so a change tells open screens once. */
  private pauseSeen: string | undefined;

  constructor(
    private readonly db: Database,
    private readonly hermes: () => Promise<BudgetHermes>,
    private readonly options: {
      log?: (line: string) => void;
      now?: () => number;
      /** Where notes go; the installation's notifier when left out. */
      tell?: (fact: Extract<NoteFact, { kind: "budget" }>) => Promise<void>;
      /** Brings the record of what each piece of work cost up to date; it never rejects. */
      recordWork?: () => Promise<void>;
    } = {},
  ) {
    super(options.now);
  }

  async start(): Promise<void> {
    this.stopped = false;
    await this.check();
  }

  stop(): void {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  /**
   * Reads every Bot's spend and applies the rules, one pass at a time. A check asked for during a
   * pass runs one more pass after it, since the running one may have read the rules before.
   */
  check(): Promise<void> {
    if (!this.running) {
      this.running = this.exclusive(() => this.pass()).finally(() => {
        this.running = null;
      });
      return this.running;
    }
    this.queued ??= this.running.then(() => {
      this.queued = null;
      return this.check();
    });
    return this.queued;
  }

  /** A reconnect cannot trust a previous link's budget receipts, even on the same machine. */
  prepare(hermes: BudgetHermes, ids: string[]) {
    return this.exclusive(async () => {
      const first = ids[0];
      if (!first) throw new BindingError("unreachable");
      await this.notePause(hermes);
      await this.read(hermes);
      const measured = new Set(await hermes.bots());
      if (ids.some((id) => !measured.has(id) || this.missing.has(id)))
        throw new BindingError("unreachable");
      await this.apply(hermes);
      const rows = await this.delivery(await activeStops(this.db), hermes);
      if (
        rows.some(
          (row) => ids.includes(row.botId) && (row.status !== "applied" || row.workEnded === false),
        )
      )
        throw new BindingError("unreachable");
      const [state] = await hermes.pauses(null, { botId: first });
      const decision = await latestPause(this.db);
      const desired = decision?.paused ? "paused" : "running";
      if (state !== desired && state !== "independent") throw new BindingError("unreachable");
    });
  }

  private async pass(): Promise<void> {
    try {
      const hermes = await this.hermes();
      await this.notePause(hermes);
      await this.read(hermes);
      await this.apply(hermes);
      // A budget never waits for the record, whose first reading goes back over a year.
      void this.options.recordWork?.();
    } catch (error) {
      this.options.log?.(`budget: spend was not read (${String(error)})`);
    } finally {
      await this.schedule();
    }
  }

  private async schedule(): Promise<void> {
    if (this.stopped) return;
    if (this.timer) clearTimeout(this.timer);
    const [rule] = await this.db.select({ id: budgetRule.id }).from(budgetRule).limit(1);
    const keeps = (await readPolicy(this.db)).policy.planReserve > 0;
    // A Bot that joins or leaves a paused team, and a card given to a stopped one, are seen by a pass.
    const pauses = (await pausedTeams(this.db)).length > 0;
    this.timer = setTimeout(() => void this.check(), rule || keeps || pauses ? WATCH_MS : IDLE_MS);
    this.timer.unref?.();
  }

  // ── Spend ─────────────────────────────────────────────────────────────────

  /** Takes a reading of every Bot and keeps the month's baseline. */
  private async read(hermes: BudgetHermes): Promise<void> {
    const at = this.now();
    const month = monthOf(at);
    const bots = await hermes.bots();
    const stored = new Map(
      (await this.db.select().from(budgetReading)).map((row) => [row.botId, row]),
    );
    let moved = false;
    const missing = new Set<string>();
    for (const botId of bots) {
      const usage = await hermes.usage(botId).catch(() => null);
      const row = readings(stored.get(botId));
      // A partial reply can omit billed days. It does not establish a lower charge.
      if (
        !usage ||
        (row?.month === month &&
          Object.entries(row.latest.byDay).some(
            ([day, cost]) =>
              day.startsWith(`${month}-`) && cost > 0 && usage.byDay[day] === undefined,
          ))
      ) {
        missing.add(botId);
        continue;
      }
      const now: UsageReading = { at, ...usage };
      const baseline = baselineFor(month, row, now);
      // The month that closes keeps its spend: the readings that measured it are replaced now.
      const closed =
        row && row.month !== month
          ? { month: row.month, spend: monthSpend(row.month, row.latest, row.baseline) }
          : null;
      // A subscription's calls move only `unpriced`, and auxiliary calls only `auxiliary`.
      const seen = (reading: UsageReading) =>
        JSON.stringify([reading.byDay, reading.unpriced, reading.auxiliary]);
      if (row && seen(row.latest) !== seen(now)) moved = true;
      await this.db
        .insert(budgetReading)
        .values({ botId, month, baseline, latest: now, previous: closed })
        .onConflictDoUpdate({
          target: budgetReading.botId,
          set: {
            month,
            baseline: baseline as StoredUsage,
            latest: now,
            ...(closed ? { previous: closed } : {}),
          },
        });
    }
    if (missing.size !== this.missing.size || [...missing].some((id) => !this.missing.has(id)))
      moved = true;
    this.missing = missing;
    if (moved) this.changed();
  }

  /** The budgets, spend and stops, as the Budget screen shows them, and the month before. */
  async state(): Promise<Omit<BudgetState, "canEdit">> {
    const month = monthOf(this.now());
    const [rules, { spends, metered }, stops, warnedRows, lines, pause] = await Promise.all([
      this.db.select().from(budgetRule).orderBy(asc(budgetRule.id)),
      currentSpend(this.db, month),
      activeStops(this.db),
      this.warnedIn(month),
      reportingLines(this.db),
      this.pauseView(),
    ]);
    const warned = new Set(warnedRows);
    const delivery = await this.delivery(stops);
    const confirmed = new Set(
      delivery
        .filter((row) => row.status === "applied" && row.action === "stop")
        .map((row) => row.botId),
    );
    return {
      month,
      missing: [...this.missing],
      delivery,
      ...pause,
      pausedTeams: (await pausedTeams(this.db)).map(({ team, pausedAt }) => ({
        team,
        since: pausedAt.getTime(),
      })),
      rules: rules.map((rule) => ({
        botId: rule.botId,
        team: rule.team,
        limitCents: rule.limitCents,
        warnPercent: rule.warnPercent,
        updatedAt: rule.updatedAt.getTime(),
      })),
      ...(await this.spendView(
        spends,
        metered,
        stops.filter((row) => row.botId && confirmed.has(row.botId)),
        lines,
        rules,
      )),
      warned: rules
        .filter((rule) => warned.has(rule.id))
        .map((rule) => ({ botId: rule.botId, team: rule.team })),
      previous: await this.previousMonth(month, lines),
    };
  }

  /** The budgets that told people they neared their limit in `month`, by rule id. */
  private async warnedIn(month: string): Promise<string[]> {
    const rows = await this.db
      .select({ ruleId: budgetEvent.ruleId })
      .from(budgetEvent)
      .where(and(eq(budgetEvent.month, month), eq(budgetEvent.kind, "warned")));
    return rows.map((row) => row.ruleId);
  }

  /**
   * The month before `month`, closed: each Bot's spend in it, the budgets as they stood when it
   * ended, and the Bots they stopped in it. Null when no Bot's spend of that month was kept.
   */
  private async previousMonth(
    month: string,
    lines: ReadonlyMap<string, string | null>,
  ): Promise<BudgetMonth | null> {
    const before = monthBefore(month);
    const spends = new Map<string, MonthSpend>();
    for (const stored of await this.db.select().from(budgetReading)) {
      const row = readings(stored);
      // A Bot not read since the month turned still holds that month's readings.
      if (row?.month === before) {
        spends.set(stored.botId, monthSpend(before, row.latest, row.baseline));
        continue;
      }
      const kept = storedSpend(stored.previous);
      if (stored.month === month && kept?.month === before) spends.set(stored.botId, kept.spend);
    }
    const metered = await meteredSpend(this.db, before);
    const all = await withToolSpend(this.db, before, spends);
    if (all.size === 0 && metered.memory + metered.apps === 0) return null;
    const [rules, stops, warnedRows] = await Promise.all([
      this.rulesAt(monthStart(month)),
      this.db
        .select({
          ruleId: budgetEvent.ruleId,
          botId: budgetEvent.botId,
          data: budgetEvent.data,
        })
        .from(budgetEvent)
        .where(and(eq(budgetEvent.month, before), eq(budgetEvent.kind, "stopped"))),
      this.warnedIn(before),
    ]);
    const warned = new Set(warnedRows);
    return {
      month: before,
      rules: rules.map((rule) => ({ ...rule.scope, ...rule.values })),
      ...(await this.spendView(
        all,
        metered,
        // The closed month says whom its budgets stopped.
        stops.filter((stop) => pausedTeamOf(stop.ruleId) === null),
        lines,
        rules.map((rule) => rule.scope),
      )),
      warned: rules.filter((rule) => warned.has(rule.id)).map((rule) => rule.scope),
    };
  }

  /**
   * The budgets as they stood at `at`: today's, each taken back through the changes made since.
   * Walking from the newest change, each one's `before` is the budget as it stood until then.
   */
  private async rulesAt(
    at: number,
  ): Promise<{ id: string; scope: BudgetScope; values: BudgetValues }[]> {
    const rules = new Map<string, BudgetValues | null>(
      (await this.db.select().from(budgetRule)).map((rule) => [
        rule.id,
        { limitCents: rule.limitCents, warnPercent: rule.warnPercent },
      ]),
    );
    const changes = await this.db
      .select({ subjectId: auditEntry.subjectId, before: auditEntry.before })
      .from(auditEntry)
      .where(and(eq(auditEntry.subject, "budget"), gte(auditEntry.at, new Date(at))))
      .orderBy(desc(auditEntry.at), desc(auditEntry.id));
    for (const change of changes) {
      const before = budgetValuesSchema.nullable().safeParse(change.before);
      rules.set(change.subjectId, before.success ? before.data : null);
    }
    return [...rules]
      .flatMap(([id, values]) => (values ? [{ id, scope: scopeOfRule(id), values }] : []))
      .sort((a, b) => a.id.localeCompare(b.id));
  }

  /**
   * The Bots' spend in a month with the narrowest budget that stopped each, and the teams' spend:
   * every member some Bot reports to, and every team a budget names.
   */
  private async spendView(
    spends: ReadonlyMap<string, MonthSpend>,
    metered: MeteredSpend,
    stops: readonly Pick<EventRow, "ruleId" | "botId" | "data">[],
    lines: ReadonlyMap<string, string | null>,
    rules: readonly { team: string | null }[],
  ): Promise<Pick<BudgetMonth, "bots" | "teams" | "spent" | "memorySpent" | "appsSpent">> {
    const stopper = new Map<
      string,
      { by: BudgetStopper; team: string | null; plan: PlanStop | null }
    >();
    for (const stop of stops) {
      if (!stop.botId) continue;
      const by = stopperOf(stop.ruleId);
      const held = stopper.get(stop.botId);
      if (held && NARROWEST[held.by] <= NARROWEST[by]) continue;
      stopper.set(stop.botId, {
        by,
        team: scopeOfRule(stop.ruleId).team,
        plan: by === "plan" ? (stop.data?.plan ?? null) : null,
      });
    }
    const bots = [...spends.entries()].map(([botId, spend]) => ({
      botId,
      spent: spend.total,
      byModel: Object.entries(spend.byModel)
        .map(([model, spent]) => ({ model, spent }))
        .sort((a, b) => b.spent - a.spent),
      unpriced: spend.unpriced,
      ...(spend.tools ? { tools: spend.tools } : {}),
      stoppedBy: stopper.get(botId)?.by ?? null,
      stopTeam: stopper.get(botId)?.team ?? null,
      stopPlan: planView(stopper.get(botId)?.plan ?? null),
    }));
    return {
      bots,
      teams: await this.teams(
        lines,
        bots,
        rules.flatMap((rule) => (rule.team === null ? [] : [rule.team])),
      ),
      memorySpent: metered.memory,
      appsSpent: metered.apps,
      spent: companyTotal(spends, metered),
    };
  }

  /** Every member some Bot reports to, with the Bots under them, and every team a budget names. */
  private async teams(
    lines: ReadonlyMap<string, string | null>,
    bots: readonly { botId: string; spent: number }[],
    budgeted: readonly string[],
  ): Promise<BudgetState["teams"]> {
    const leads = new Set(budgeted);
    for (const bot of bots) for (const lead of leadsOf(lines, `bot:${bot.botId}`)) leads.add(lead);
    const names = await this.memberNames([...leads]);
    return [...leads]
      .map((lead) => {
        const members = bots.filter((bot) => inTeam(lines, bot.botId, lead));
        return {
          lead,
          name: names.get(lead) ?? parseMember(lead).ref,
          bots: members.map((bot) => bot.botId),
          spent: members.reduce((sum, bot) => sum + bot.spent, 0),
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name) || a.lead.localeCompare(b.lead));
  }

  /** The names of members: a person's account name, a Bot's roster name when Hermes answers. */
  private async memberNames(keys: readonly string[]): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    const people = keys.filter((key) => key.startsWith("person:")).map((key) => key.slice(7));
    if (people.length > 0) {
      const rows = await this.db
        .select({ id: user.id, name: user.name })
        .from(user)
        .where(inArray(user.id, people));
      for (const row of rows) names.set(`person:${row.id}`, row.name);
    }
    const bots = keys.filter((key) => key.startsWith("bot:"));
    if (bots.length > 0) {
      const hermes = await this.hermes().catch(() => null);
      for (const key of bots) {
        const name = await hermes?.botName(key.slice(4)).catch(() => null);
        if (name) names.set(key, name);
      }
    }
    return names;
  }

  /** A release is effective only after the destination has reconciled its held work. */
  async canStart(botId: string) {
    return !(await this.isPaused(botId)) && !(await this.stoppedBy(botId));
  }

  /** Direct sends and plugin authority must agree while a release is still in transit. */
  async stoppedBy(botId: string): Promise<BudgetStopper | null> {
    const pending = await this.db
      .select({ ruleId: budgetEvent.ruleId })
      .from(budgetEvent)
      .where(
        and(
          eq(budgetEvent.botId, botId),
          inArray(budgetEvent.kind, ["resumed", "lifted"]),
          isNotNull(budgetEvent.data),
        ),
      );
    const by = [...(await activeStops(this.db, botId)), ...pending].map((stop) =>
      stopperOf(stop.ruleId),
    );
    return by.sort((a, b) => NARROWEST[a] - NARROWEST[b])[0] ?? null;
  }

  // ── The company-wide pause ────────────────────────────────────────────────

  /** A company decision blocks immediately. A separate local pause applies only to its own Bots. */
  async isPaused(botId?: string): Promise<boolean> {
    const decision = await latestPause(this.db);
    if (decision?.paused) return true;
    const roots = await (await this.hermes()).pauses(null, botId ? { botId } : "primary");
    return roots.length !== 1 || roots[0] !== "running";
  }

  /**
   * Whether a pause or a budget holds the Bot now, for work that can wait. A home that does not
   * answer throws: `isPaused` takes it for a pause, which would end a wait that only had to go on.
   */
  async isHeld(botId: string): Promise<boolean> {
    if ((await latestPause(this.db))?.paused || (await this.stoppedBy(botId))) return true;
    const [root] = await (await this.hermes()).pauses(null, { botId });
    if (!root || root === "pending" || root === "failed") throw new BindingError("unreachable");
    return root !== "running";
  }

  pauseAll(actor: Actor) {
    return this.decidePause(actor, true);
  }
  resumeAll(actor: Actor) {
    return this.decidePause(actor, false);
  }

  private async decidePause(actor: Actor, paused: boolean) {
    const changed = await recordPause(this.db, actor, paused, this.now());
    await this.notePause(await this.hermes());
    return changed;
  }

  private pauseTail = Promise.resolve();

  private notePause(hermes: BudgetHermes) {
    const deliver = this.pauseTail.then(async () => {
      const decision = await latestPause(this.db);
      // Hermes makes up for missed runs as soon as the pause ends, so they are taken out before.
      if (decision && !decision.paused && (await hermes.pauses(null)).includes("paused"))
        await Promise.all(
          (await hermes.bots()).map((botId) =>
            this.noteMissed(hermes, botId, []).catch(() =>
              this.options.log?.("budget: missed routines were not read"),
            ),
          ),
        );
      const observed = await hermes.pauses(decision?.paused ?? null);
      await this.settlePleas();
      const seen = JSON.stringify([decision?.id, observed]);
      if (this.pauseSeen !== seen) this.changed();
      this.pauseSeen = seen;
    });
    this.pauseTail = deliver.catch(() => undefined);
    return deliver;
  }

  // ── What a stop leaves for a person ───────────────────────────────────────

  /** Asks the owners to let the Bot work again; false when nothing holds it. */
  async askOwner(person: { id: string; name: string }, botId: string): Promise<boolean> {
    const everyBot = !!(await latestPause(this.db))?.paused;
    if (!everyBot && !(await this.stoppedBy(botId))) return false;
    const first = await askOwners(this.db, everyBot ? EVERY_BOT : botId, person.id, this.now());
    this.changed();
    if (!first) return true;
    try {
      const botName = everyBot
        ? ""
        : ((await (await this.hermes()).botName(botId).catch(() => null)) ?? "");
      await notifierFor(this.db).hear({
        kind: "note",
        fact: {
          kind: "plea",
          botId: everyBot ? "" : botId,
          botName,
          who: person.name,
          forOwner: true,
        },
      });
    } catch (error) {
      this.options.log?.(`budget: owners were not told (${String(error)})`);
    }
    return true;
  }

  /** What people ask the owners, for Bots something still holds. */
  async pleas(): Promise<WorkPlea[]> {
    const [held, gone] = await Promise.all([this.heldNow(), this.goneBots()]);
    return (await openPleas(this.db)).filter(
      ({ botId }) => held.has(botId ?? EVERY_BOT) && (botId === null || !gone.has(botId)),
    );
  }

  /** The Bots that were deleted, so nothing about them waits for a person. */
  private async goneBots(): Promise<Set<string>> {
    const rows = await this.db
      .select({ botId: botBinding.botId, retiredAt: botBinding.retiredAt })
      .from(botBinding);
    const here = new Set(rows.flatMap((row) => (row.retiredAt ? [] : [row.botId])));
    return new Set(rows.flatMap(({ botId }) => (here.has(botId) ? [] : [botId])));
  }

  /** The routines whose time passed during a stop that is over. */
  async missed(): Promise<MissedRoutines[]> {
    const [held, gone] = await Promise.all([this.heldNow(), this.goneBots()]);
    const byBot = new Map<string, MissedRoutines>();
    if (held.has(EVERY_BOT)) return [];
    for (const { botId, routineId, name, dueAt } of await missedRuns(this.db, this.now())) {
      if (held.has(botId) || gone.has(botId)) continue;
      const bot = byBot.get(botId) ?? { botId, routines: [] };
      bot.routines.push({ id: routineId, name, dueAt: dueAt.getTime() });
      byBot.set(botId, bot);
    }
    return [...byBot.values()];
  }

  async leaveMissed(botId: string, routineId?: string): Promise<boolean> {
    const left = await leaveMissed(this.db, botId, routineId);
    if (left) this.changed();
    return left;
  }

  /** The Bots a stop holds, and `EVERY_BOT` while the workspace is paused. */
  private async heldNow(): Promise<Set<string>> {
    const held = new Set((await activeStops(this.db)).flatMap(({ botId }) => botId ?? []));
    if ((await latestPause(this.db))?.paused) held.add(EVERY_BOT);
    return held;
  }

  private async settlePleas(): Promise<void> {
    if (await closePleas(this.db, await this.heldNow())) this.changed();
  }

  /** Lists what the Bot missed for a person to decide on, before Hermes could make up for it. */
  private async noteMissed(
    hermes: BudgetHermes,
    botId: string,
    held: readonly string[],
  ): Promise<void> {
    const runs = await hermes.missed(botId, held);
    await keepMissed(this.db, botId, runs, this.now());
    for (const { id } of runs) if (!held.includes(id)) await hermes.leaveOut(botId, id);
  }

  private async pauseView(): Promise<Pick<BudgetState, "paused" | "pauseDelivery">> {
    const event = await latestPause(this.db);
    const roots = await (await this.hermes()).pauses(null);
    const wanted = event?.paused ? "paused" : "running";
    const pauseDelivery = {
      total: roots.length,
      confirmed: roots.filter((state) => state === wanted).length,
      independent: roots.filter((state) => state === "independent").length,
      failed: roots.filter((state) => state === "failed").length,
      pending: roots.filter(
        (state) => state === "pending" || state === (wanted === "paused" ? "running" : "paused"),
      ).length,
    };
    if (!event?.paused) return { paused: null, pauseDelivery };
    const kind = event.actorKind,
      id = event.actorId;
    const key = `${kind}:${id}`;
    const name = id ? (await this.memberNames([key])).get(key) : null;
    return {
      paused: {
        since: event.at.getTime(),
        by: id && kind !== "system" ? { kind, id, name: name ?? id } : null,
      },
      pauseDelivery,
    };
  }

  // ── Rules ─────────────────────────────────────────────────────────────────

  /** Sets or removes a budget, as an audit entry with its undo, and applies it at once. */
  async setRule(actor: Actor, scope: BudgetScope, next: BudgetValues | null): Promise<void> {
    const entry = await this.db.transaction(
      (tx) => writeRuleIn(tx, actor, scope, next, { now: this.now() }),
      { behavior: "immediate" },
    );
    if (entry) await this.applyNow();
  }

  /** Applies the budgets at once after a change made elsewhere, such as an undo. */
  async applyNow(): Promise<void> {
    this.changed();
    await this.check();
  }

  /** Pauses a team or lets it work again; false when it already stood so. */
  async pauseTeam(actor: Actor, team: string, paused: boolean): Promise<boolean> {
    const changed = await this.db.transaction(
      (tx) => writeTeamPauseIn(tx, actor, team, paused, { now: this.now() }),
      { behavior: "immediate" },
    );
    if (changed) await this.applyTeamPauses();
    return changed;
  }

  /** Applies the teams' pauses at once, without a new reading of what the Bots spent. */
  applyTeamPauses(): Promise<void> {
    this.changed();
    return this.exclusive(async () => {
      const hermes = await this.hermes();
      await this.stopPausedTeams(await hermes.bots(), await reportingLines(this.db));
      await this.reconcile(hermes);
      await this.schedule();
    });
  }

  private async stopPausedTeams(
    bots: readonly string[],
    lines: ReadonlyMap<string, string | null>,
  ): Promise<void> {
    const system: Actor = { kind: "system", id: null };
    const paused = new Map((await pausedTeams(this.db)).map((row) => [row.team, row.pausedAt]));
    const held = new Set<string>();
    for (const stop of await activeStops(this.db)) {
      const team = pausedTeamOf(stop.ruleId);
      if (team === null || stop.botId === null) continue;
      // A Bot its computer does not list now keeps its stop.
      const covered = !bots.includes(stop.botId) || inTeam(lines, stop.botId, team);
      if (paused.has(team) && covered) held.add(`${team} ${stop.botId}`);
      else await this.lift(stop, "lifted", system);
    }
    for (const [team, pausedAt] of paused) {
      const rule = { id: pauseRule(team), limitCents: 0 };
      const resumed = await this.db
        .select({ botId: budgetEvent.botId })
        .from(budgetEvent)
        .where(
          and(
            eq(budgetEvent.ruleId, rule.id),
            eq(budgetEvent.kind, "resumed"),
            gte(budgetEvent.at, pausedAt),
          ),
        );
      for (const botId of coveredBy({ botId: null, team }, bots, lines)) {
        if (held.has(`${team} ${botId}`) || resumed.some((row) => row.botId === botId)) continue;
        await this.record(rule, botId, monthOf(this.now()), "stopped", 0, system);
      }
    }
  }

  /** Lets a stopped Bot run for the rest of the month, whatever its budgets say. */
  async resume(actor: Actor, botId: string): Promise<boolean> {
    return this.exclusive(async () => {
      const stops = await activeStops(this.db, botId);
      if (stops.length === 0) return false;
      const hermes = await this.hermes();
      for (const stop of stops) await this.lift(stop, "resumed", actor);
      await this.reconcile(hermes);
      return true;
    });
  }

  // ── Applying the rules ────────────────────────────────────────────────────

  private async apply(hermes: BudgetHermes): Promise<void> {
    const at = this.now();
    const month = monthOf(at);
    const rules = await this.db.select().from(budgetRule);
    const { spends, total, metered } = await currentSpend(this.db, month);
    // Neither they nor priced tool calls come with a Bot's reading, whose change is told by itself.
    const tools = [...spends.values()].reduce((sum, spend) => sum + (spend.tools ?? 0), 0);
    const meteredTotal = metered.memory + metered.apps + tools;
    if (meteredTotal !== this.lastMetered) this.changed();
    this.lastMetered = meteredTotal;
    const bots = await hermes.bots();
    const lines = await reportingLines(this.db);
    const system: Actor = { kind: "system", id: null };
    // A month boundary alone cannot prove that the new month is under budget.
    for (const stop of await activeStops(this.db)) {
      if (stop.ruleId === PLAN_RESERVE || pausedTeamOf(stop.ruleId) !== null) continue;
      if (!rules.some((rule) => rule.id === stop.ruleId)) await this.lift(stop, "lifted", system);
    }
    await this.stopPausedTeams(bots, lines);
    await this.applyReserve(hermes, bots, month);
    for (const rule of rules) {
      const covered = coveredBy(rule, bots, lines);
      const complete = covered.every((id) => !this.missing.has(id));
      const spent = cents(
        rule.id === COMPANY_BUDGET
          ? total
          : covered.reduce((sum, id) => sum + (spends.get(id)?.total ?? 0), 0),
      );
      const events = await this.db
        .select()
        .from(budgetEvent)
        .where(and(eq(budgetEvent.ruleId, rule.id), eq(budgetEvent.month, month)))
        .orderBy(desc(budgetEvent.at));
      const sinceRule = events.filter((event) => event.at.getTime() >= rule.updatedAt.getTime());
      const warnAt = Math.ceil((rule.limitCents * rule.warnPercent) / 100);
      if (
        spent >= warnAt &&
        spent < rule.limitCents &&
        !sinceRule.some((e) => e.kind === "warned")
      ) {
        await this.record(rule, null, month, "warned", spent, system);
        await this.tell(hermes, rule, "warned", spent);
      }
      const ruleStops = (await activeStops(this.db)).filter((stop) => stop.ruleId === rule.id);
      // A Bot that left the team runs again; a Bot Hermes no longer lists keeps its stop's record.
      const left = ruleStops.filter(
        (stop) => stop.botId !== null && bots.includes(stop.botId) && !covered.includes(stop.botId),
      );
      for (const stop of left) await this.lift(stop, "lifted", system);
      const stops = ruleStops.filter((stop) => !left.includes(stop));
      if (spent >= rule.limitCents) {
        let stoppedAny = false;
        for (const botId of covered) {
          if (stops.some((stop) => stop.botId === botId)) continue;
          const resumed = sinceRule.some((e) => e.kind === "resumed" && e.botId === botId);
          if (resumed) continue;
          await this.record(rule, botId, month, "stopped", spent, system);
          stoppedAny = true;
        }
        if (stoppedAny) await this.tell(hermes, rule, "stopped", spent);
      } else if (complete) {
        for (const stop of stops) await this.lift(stop, "lifted", system);
      }
    }
    await this.reconcile(hermes);
  }

  /**
   * Stops each Bot whose own model runs on a subscription with no more than the policy's reserve
   * left, and lifts the stop once more is left, the plan starts again, the Bot moves to another
   * service or the policy keeps nothing back. A plan that cannot be read starts and lifts nothing.
   */
  private async applyReserve(hermes: BudgetHermes, bots: string[], month: string): Promise<void> {
    const system: Actor = { kind: "system", id: null };
    const keep = (await readPolicy(this.db)).policy.planReserve;
    const held = (await activeStops(this.db)).filter((stop) => stop.ruleId === PLAN_RESERVE);
    if (keep === 0) {
      this.plans.clear();
      for (const stop of held) await this.lift(stop, "lifted", system);
      return;
    }
    const now = this.now();
    const due = bots.filter((id) => now - (this.plans.get(id)?.at ?? 0) >= PLAN_MS);
    for (let at = 0; at < due.length; at += PLANS_AT_ONCE)
      await Promise.all(
        due.slice(at, at + PLANS_AT_ONCE).map(async (id) => {
          this.plans.set(id, { at: now, plan: await hermes.plan(id).catch(() => null) });
        }),
      );
    const low = new Map<string, PlanStop>();
    for (const botId of bots) {
      const plan = this.plans.get(botId)?.plan ?? null;
      // A window that has started again since it was read says nothing about what is left now.
      const left = plan?.resetsAt && plan.resetsAt <= now ? null : (plan?.left ?? null);
      const stop = held.find((row) => row.botId === botId);
      const over = plan !== null && left !== null && left <= keep;
      if (stop) {
        const before = stop.data?.plan;
        const renewed = !!before?.resetsAt && before.resetsAt <= now;
        const moved = plan !== null && plan.service !== before?.service;
        if (!over && (left !== null || moved || renewed)) await this.lift(stop, "lifted", system);
        continue;
      }
      if (!over || (await this.resumedOnPlan(botId, plan.service, now))) continue;
      const stopped = { ...plan, left, keep };
      await this.record({ id: PLAN_RESERVE, limitCents: 0 }, botId, month, "stopped", 0, system, {
        plan: stopped,
      });
      low.set(plan.service, stopped);
    }
    for (const plan of low.values()) await this.tellPlan(plan);
  }

  /** Whether a person let the Bot go on with this plan, which holds until the plan starts again. */
  private async resumedOnPlan(botId: string, service: string, now: number): Promise<boolean> {
    const [latest, stop] = await this.db
      .select()
      .from(budgetEvent)
      .where(and(eq(budgetEvent.ruleId, PLAN_RESERVE), eq(budgetEvent.botId, botId)))
      .orderBy(desc(budgetEvent.at))
      .limit(2);
    if (latest?.kind !== "resumed" || stop?.data?.plan?.service !== service) return false;
    return now < (stop.data.plan.resetsAt ?? latest.at.getTime() + PLAN_RESUME_MS);
  }

  private async tellPlan({ name, left }: PlanStop): Promise<void> {
    await this.hear({
      kind: "budget",
      botId: "",
      botName: "",
      team: "",
      teamName: "",
      event: "stopped",
      spentCents: 0,
      limitCents: 0,
      plan: { name, left },
    });
  }

  /** A non-null payload on a lift is the durable instruction to release what was parked. */
  private async effects(stops: EventRow[]) {
    const releases = await this.db
      .select()
      .from(budgetEvent)
      .where(and(inArray(budgetEvent.kind, ["resumed", "lifted"]), isNotNull(budgetEvent.data)));
    const byBot = new Map<string, EventRow[]>();
    for (const row of [...stops, ...releases]) {
      if (!row.botId) continue;
      const entries = byBot.get(row.botId) ?? [];
      entries.push(row);
      byBot.set(row.botId, entries);
    }
    return byBot;
  }

  private async delivery(
    stops: EventRow[],
    source?: BudgetHermes,
  ): Promise<BudgetState["delivery"]> {
    const hermes = source ?? (await this.hermes());
    const rows: BudgetState["delivery"] = [];
    for (const [botId, entries] of await this.effects(stops)) {
      const action = entries.some((row) => row.kind === "stopped") ? "stop" : "resume";
      const target = await hermes.connection(botId).catch(() => null);
      const ack = this.receipts.get(botId);
      const matches =
        target &&
        ack &&
        target.home === ack.home &&
        target.binding === ack.binding &&
        ack.action === action;
      rows.push({
        botId,
        action,
        status: matches ? ack.status : "pending",
        workEnded: matches ? ack.workEnded : null,
      });
    }
    return rows;
  }

  private async reconcile(hermes: BudgetHermes) {
    const effects = await this.effects(await activeStops(this.db));
    for (const id of this.receipts.keys()) if (!effects.has(id)) this.receipts.delete(id);
    for (const [botId, entries] of effects) {
      const current = entries.find((row) => row.kind === "stopped");
      const action = current ? "stop" : "resume";
      const previous = this.receipts.get(botId);
      const target = await hermes.connection(botId).catch(() => null);
      if (!target) {
        if (this.receipts.delete(botId)) this.changed();
        continue;
      }
      const confirmed =
        previous?.home === target.home &&
        previous.binding === target.binding &&
        previous.status === "applied" &&
        previous.action === action;
      const cards = new Set(entries.flatMap((row) => row.data?.cards ?? []));
      const routines = new Set(entries.flatMap((row) => row.data?.routines ?? []));
      let workEnded = confirmed ? previous.workEnded : null;
      let status: "applied" | "failed" = "failed";
      try {
        if (current) {
          const reason = stopReason(current);
          const save = () =>
            this.db
              .update(budgetEvent)
              .set({ data: { ...current.data, cards: [...cards], routines: [...routines] } })
              .where(eq(budgetEvent.id, current.id));
          const { sentinel } = await hermes.stop(botId, reason);
          if (!confirmed || workEnded !== true)
            workEnded = await hermes.endWork(botId, reason).then(
              () => true,
              () => false,
            );
          if (!sentinel) {
            for (const id of await hermes.enabledRoutines(botId)) {
              routines.add(id);
              await save();
              await hermes.setRoutine(botId, id, false);
            }
          }
          for (const card of await hermes.waitingCards(botId)) {
            cards.add(card);
            await save();
            if (!(await hermes.park(botId, card, `${PARK_REASON} ${reason}`))) {
              cards.delete(card);
              await save();
            }
          }
          if (entries.length > 1) await save();
        } else {
          await this.noteMissed(hermes, botId, [...routines]);
          await hermes.resume(botId);
          for (const id of routines) await hermes.setRoutine(botId, id, true);
          for (const card of cards)
            if (!(await cardHeld(this.db, botId, card))) await hermes.release(botId, card);
        }
        const after = await hermes.connection(botId);
        if (!after || after.binding !== target.binding || after.home !== target.home)
          throw new BindingError("changed");
        const done = entries.filter((row) => row.kind !== "stopped").map((row) => row.id);
        if (done.length)
          await this.db
            .update(budgetEvent)
            .set({ data: null })
            .where(inArray(budgetEvent.id, done));
        status = "applied";
      } catch {
        this.options.log?.(`budget: ${action} is not confirmed`);
      }
      this.receipts.set(botId, { ...target, action, status, workEnded });
      if (!confirmed || previous?.workEnded !== workEnded || previous?.status !== status)
        this.changed();
    }
    await this.settlePleas();
  }

  /**
   * A new event's moment: now, or just after the latest event, so events keep their order. Which
   * stops are in force is read from that order, and one pass can lift and stop in one millisecond.
   */
  private async moment(): Promise<Date> {
    const [latest] = await this.db
      .select({ at: budgetEvent.at })
      .from(budgetEvent)
      .orderBy(desc(budgetEvent.at))
      .limit(1);
    return new Date(Math.max(this.now(), (latest?.at.getTime() ?? 0) + 1));
  }

  private async record(
    rule: Pick<RuleRow, "id" | "limitCents">,
    botId: string | null,
    month: string,
    kind: EventRow["kind"],
    spent: number,
    actor: Actor,
    data: EventRow["data"] = null,
  ): Promise<EventRow> {
    const [row] = await this.db
      .insert(budgetEvent)
      .values({
        id: newId(),
        ruleId: rule.id,
        botId,
        month,
        kind,
        spentCents: spent,
        limitCents: rule.limitCents,
        actorKind: actor.kind,
        actorId: actor.id,
        data,
        at: await this.moment(),
      })
      .returning();
    if (!row) throw new Error("The budget event was not recorded");
    this.changed();
    return row;
  }

  /** Record the desired state before contacting a home. A later pass finishes an interrupted release. */
  private async lift(stop: EventRow, kind: "resumed" | "lifted", actor: Actor): Promise<void> {
    const [rule] = await this.db.select().from(budgetRule).where(eq(budgetRule.id, stop.ruleId));
    await this.db.insert(budgetEvent).values({
      id: newId(),
      ruleId: stop.ruleId,
      botId: stop.botId,
      month: kind === "resumed" ? monthOf(this.now()) : stop.month,
      kind,
      spentCents: stop.spentCents,
      limitCents: rule?.limitCents ?? stop.limitCents,
      data: stop.data ?? {},
      actorKind: actor.kind,
      actorId: actor.id,
      at: await this.moment(),
    });
    this.changed();
  }

  private async tell(
    hermes: BudgetHermes,
    rule: RuleRow,
    kind: "warned" | "stopped",
    spent: number,
  ): Promise<void> {
    const botName = rule.botId
      ? ((await hermes.botName(rule.botId).catch(() => null)) ?? rule.botId)
      : "";
    const teamName = rule.team
      ? ((await this.memberNames([rule.team])).get(rule.team) ?? parseMember(rule.team).ref)
      : "";
    await this.hear({
      kind: "budget",
      botId: rule.botId ?? "",
      botName,
      team: rule.team ?? "",
      teamName,
      event: kind,
      spentCents: spent,
      limitCents: rule.limitCents,
      plan: null,
    });
  }

  private async hear(fact: Extract<NoteFact, { kind: "budget" }>): Promise<void> {
    try {
      if (this.options.tell) await this.options.tell(fact);
      else await notifierFor(this.db).hear({ kind: "note", fact });
    } catch (error) {
      this.options.log?.(`budget: people were not told (${String(error)})`);
    }
  }
}

/**
 * Writes a budget, or removes it with `next` null, and its audit entry, inside `tx`. `undoes`
 * names the entry an undo reverses, which then names the undo back. A change that changes nothing
 * writes nothing and returns null; otherwise the entry's id.
 */
export async function writeRuleIn(
  tx: Tx,
  actor: Actor,
  scope: BudgetScope,
  next: BudgetValues | null,
  {
    undoes = null,
    now = Date.now(),
    partOf = null,
  }: { undoes?: string | null; now?: number; partOf?: string | null } = {},
): Promise<string | null> {
  const id = ruleIdOf(scope);
  const { botId, team } = scope;
  const [current] = await tx.select().from(budgetRule).where(eq(budgetRule.id, id)).limit(1);
  const before: BudgetValues | null = current
    ? { limitCents: current.limitCents, warnPercent: current.warnPercent }
    : null;
  if (JSON.stringify(before) === JSON.stringify(next)) return null;
  const at = await entryMoment(tx, now);
  const person = actor.kind === "person" ? actor.id : null;
  if (next) {
    await tx
      .insert(budgetRule)
      .values({ id, botId, team, ...next, updatedAt: at, updatedBy: person })
      .onConflictDoUpdate({
        target: budgetRule.id,
        set: { ...next, updatedAt: at, updatedBy: person },
      });
  } else {
    await tx.delete(budgetRule).where(eq(budgetRule.id, id));
  }
  return recordChange(tx, {
    actor,
    at,
    subject: "budget",
    subjectId: id,
    before,
    after: next,
    undoes,
    partOf,
  });
}

const desks = new WeakMap<Database, BudgetDesk>();

/** The budget desk of the installation that owns `db`, made on first use. */
export function budgetDesk(
  context: CompanySource,
  options: { log?: (line: string) => void } = {},
): BudgetDesk {
  const { db } = context;
  let desk = desks.get(db);
  if (!desk) {
    desk = new BudgetDesk(db, async () => budgetHermes(context), {
      ...options,
      recordWork: () => refreshWorkUsage(context, undefined, { fresh: IDLE_MS }),
    });
    desks.set(db, desk);
  }
  return desk;
}
