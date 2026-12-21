import type { Database } from "@novogent/db";
import { companyPauseEvent } from "@novogent/db/schema/budget";
import { budget } from "@novogent/hermes";
import { desc } from "drizzle-orm";

import { activeBinding, BindingError } from "./bindings";
import { companyHomes, type CompanySource } from "./installations";
import type { Actor } from "./policy";

export async function latestPause(db: Pick<Database, "select">) {
  const [event] = await db
    .select()
    .from(companyPauseEvent)
    .orderBy(desc(companyPauseEvent.id))
    .limit(1);
  return event;
}

export function recordPause(db: Database, actor: Actor, paused: boolean, at: number) {
  return db.transaction(
    async (tx) => {
      const current = await latestPause(tx);
      if ((current?.paused ?? false) === paused) return false;
      await tx
        .insert(companyPauseEvent)
        .values({ actorKind: actor.kind, actorId: actor.id, paused, at: new Date(at) });
      return true;
    },
    { behavior: "immediate" },
  );
}

export type RootState = "paused" | "running" | "independent" | "pending" | "failed";

/** A read never changes a sentinel. Only a saved decision can be sent for reconciliation. */
export async function rootPauses(
  context: CompanySource,
  desired: boolean | null,
  botId?: string,
): Promise<RootState[]> {
  const primary = await context.hermes().catch(() => null);
  const homes = await companyHomes(context.db);
  const company = homes.find((home) => home.primary)?.id;
  if (!company) return ["pending"];
  const target = botId ? (await activeBinding(context.db, botId)).installationId : null;
  const selected = target ? homes.filter((home) => home.id === target) : homes;
  if (!selected.length) throw new BindingError("unknown");
  return Promise.all(
    selected.map(async (home): Promise<RootState> => {
      const destination = home.primary ? primary : context.installations?.destination(home.id);
      if (!destination) return "pending";
      try {
        const observed =
          "reconcilePause" in destination
            ? await destination.reconcilePause(desired)
            : await budget.reconcilePause(destination, company, desired);
        if (!home.primary && context.installations?.destination(home.id) !== destination)
          return "pending";
        return observed;
      } catch {
        return "failed";
      }
    }),
  );
}
