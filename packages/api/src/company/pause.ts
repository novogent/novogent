import type { Database } from "@novogent/db";
import { companyPauseEvent } from "@novogent/db/schema/budget";
import { budget } from "@novogent/hermes";
import { desc } from "drizzle-orm";

import { activeBinding, BindingError } from "./bindings";
import { companyHomes, type CompanySource } from "./installations";
import type { Actor } from "@novogent/db/audit";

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

export type PauseTarget = "primary" | { botId: string };
export type RootState = "paused" | "running" | "independent" | "pending" | "failed";

/** A read never changes a sentinel. Only a saved decision can be sent for reconciliation. */
export async function rootPauses(
  context: CompanySource,
  desired: boolean | null,
  scope?: PauseTarget,
): Promise<RootState[]> {
  const binding =
    scope && scope !== "primary" ? await activeBinding(context.db, scope.botId) : null;
  const primary =
    !binding || binding.primary
      ? await context
          .hermes(scope && scope !== "primary" ? scope.botId : undefined)
          .catch(() => null)
      : null;
  const homes = await companyHomes(context.db, context.candidate);
  const company = homes.find((home) => home.primary)?.id;
  if (!company) return ["pending"];
  const target = scope === "primary" ? company : binding?.installationId;
  const selected = target ? homes.filter((home) => home.id === target) : homes;
  if (!selected.length) throw new BindingError("unknown");
  return Promise.all(
    selected.map(async (home): Promise<RootState> => {
      const destination = home.primary
        ? primary
        : context.installations?.destination(home.id, context.candidate);
      if (!destination) return "pending";
      try {
        const observed =
          "reconcilePause" in destination
            ? await destination.reconcilePause(desired)
            : await budget.reconcilePause(destination, company, desired);
        if (
          !home.primary &&
          context.installations?.destination(home.id, context.candidate) !== destination
        )
          return "pending";
        return observed;
      } catch {
        return "failed";
      }
    }),
  );
}
