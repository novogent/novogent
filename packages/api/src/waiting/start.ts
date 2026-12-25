import type { Database } from "@novogent/db";

import {
  runConnectionAction,
  runHealthAction,
  runHostedAppAction,
  runRoutineAction,
} from "../company/ability-dispatch";
import { activeBinding, BindingError } from "../company/bindings";
import { budgetDesk, budgetHermes, cardHeld } from "../company/budget";
import { directoryParts, type CompanySource } from "../company/installations";
import { workLimitDesk } from "../company/work-limits";
import { notifierFor } from "../push/notifier";
import { listRoutines, toRun } from "../routers/routines";
import type { HostedApps } from "../schemas/hosted-apps";
import { RepairDesk, RoutineGone } from "./desk";

const desks = new WeakMap<Database, RepairDesk>();

/** The Bots of the installations that answer now. */
const reachable = async (source: CompanySource) =>
  (await directoryParts(source)).flatMap(({ current, bots }) => (current ? bots : []));

/** The company's one desk for what waits until a person repaired it. */
export function repairDesk(context: CompanySource): RepairDesk {
  const known = desks.get(context.db);
  if (known) return known;
  const { db, hermes, installations } = context;
  const source: CompanySource = { db, hermes, installations };
  const control = () => budgetHermes(source);
  const limits = workLimitDesk(source);
  const desk = new RepairDesk({
    db,
    routines: async () => (await listRoutines(source)).listing,
    bots: async () => (await reachable(source)).map((bot) => bot.id),
    installation: async (botId) => (await activeBinding(db, botId)).installationId,
    async latest(botId, routineId) {
      const reply = await runRoutineAction(source, botId, { op: "runs", routineId, limit: 5 });
      if (reply.op !== "runs") throw new BindingError("mismatch");
      for (const run of reply.value) {
        const { outcome } = toRun(run);
        if (outcome !== "missed") return { ...run, quiet: outcome === "quiet" };
      }
      return null;
    },
    async account(botId) {
      const reply = await runHealthAction(source, botId, { op: "account" });
      if (reply.op !== "account") throw new BindingError("mismatch");
      return reply.value;
    },
    async signInEnds(botId, services) {
      const reply = await runHealthAction(source, botId, { op: "signInEnds", services });
      if (reply.op !== "signInEnds") throw new BindingError("mismatch");
      return reply.value;
    },
    async tryAccount(botId, service, model) {
      const reply = await runHealthAction(source, botId, { op: "tryAccount", service, model });
      if (reply.op !== "tryAccount") throw new BindingError("mismatch");
      return reply.value;
    },
    async connections(botId) {
      const reply = await runConnectionAction(source, botId, { op: "states" });
      if (reply.op !== "states") throw new BindingError("mismatch");
      // One still connecting has shown neither that it works nor that it is down.
      return reply.states.map(({ name, state }) => ({
        name,
        state: state === "slow" ? "unknown" : state,
      }));
    },
    async tryConnection(botId, connection) {
      const reply = await runConnectionAction(source, botId, { op: "health", connection });
      if (reply.op !== "health") throw new BindingError("mismatch");
      return reply.health === "ok" ? "works" : "refused";
    },
    async appAccounts(botId) {
      return (await runHostedAppAction(source, botId, { op: "accounts" })).accounts;
    },
    async appSignIn(botId, { app, operationId, accountId }) {
      const sign = { op: "status" as const, app, operationId, accountId };
      return (await runHostedAppAction(source, botId, sign)).result;
    },
    allowance: () => limits.waiting(),
    refusedSince: (since) => limits.refusedSince(since),
    plan: (botId) => control().plan(botId),
    mayStart: (botId) => budgetDesk(source).canStart(botId),
    async setRoutine(botId, routineId, on, skipMissed) {
      const reply = await runRoutineAction(source, botId, {
        op: "setOn",
        routineId,
        on,
        ...(skipMissed ? { skipMissed: true as const } : {}),
      });
      if (reply.op === "error" && reply.code === "NOT_FOUND") throw new RoutineGone();
      if (reply.op !== "setOn") throw new BindingError("unreachable");
    },
    async runNow(botId, routineId) {
      const reply = await runRoutineAction(source, botId, { op: "runNow", routineId });
      if (reply.op !== "runNow") throw new BindingError("unreachable");
    },
    waitingCards: (botId) => control().waitingCards(botId),
    park: (botId, card, reason) => control().park(botId, card, reason),
    async release(botId, card) {
      if (!(await cardHeld(db, botId, card))) await control().release(botId, card);
    },
    tell: (eventId, fact) => void notifierFor(db).hear({ kind: "note", eventId, fact }),
    botName: async (botId) =>
      (await reachable(source)).find(({ id }) => id === botId)?.name ?? botId,
    // @allow-console
    log: (line) => console.error(line),
  });
  // What waits is held and released at once, not with the next look.
  limits.whenMoved(() => void desk.hurry().catch(() => undefined));
  desks.set(db, desk);
  return desk;
}

/** The everyday apps and their accounts, as a person's page asks for them; the desk hears the answer. */
export async function readHostedApps(
  source: CompanySource,
  botId: string,
  signal?: AbortSignal,
): Promise<HostedApps> {
  const { value } = await runHostedAppAction(source, botId, { op: "list" }, signal);
  if (value.available)
    void repairDesk(source)
      .appsRead(botId, value)
      .catch(() => undefined);
  return value;
}
