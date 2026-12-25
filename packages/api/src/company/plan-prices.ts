import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
import { planPrice } from "@novogent/db/schema/tool-prices";
import { asc, eq } from "drizzle-orm";

import { planPriceSchema, type PlanPrice } from "../schemas/plan-prices";
import { latestEntry, NotUndoable } from "./audit";

type Reader = Pick<Database, "select">;
type Price = Omit<PlanPrice, "service">;

/** The audit subject of a plan's monthly price; the record is the service. */
export const PLAN_PRICE = "planPrice";

export const planPriceValues = (value: unknown): Price | null =>
  planPriceSchema
    .omit({ service: true })
    .nullable()
    .catch(null)
    .parse(value ?? null);

export const readPlanPrices = (db: Reader): Promise<PlanPrice[]> =>
  db
    .select({
      service: planPrice.service,
      name: planPrice.name,
      amount: planPrice.amount,
      currency: planPrice.currency,
    })
    .from(planPrice)
    .orderBy(asc(planPrice.name));

/** Sets what a plan costs each month, or takes it away with null, as an audit entry. */
export async function setPlanPrice(
  db: Database,
  actor: Actor,
  service: string,
  price: Price | null,
  undoes: string | null = null,
): Promise<void> {
  await db.transaction(async (tx) => {
    const [row] = await tx.select().from(planPrice).where(eq(planPrice.service, service));
    const before = row ? { name: row.name, amount: row.amount, currency: row.currency } : null;
    if (before?.amount === price?.amount && before?.currency === price?.currency) return;
    const at = await entryMoment(tx, Date.now());
    if (price) {
      const set = {
        ...price,
        updatedAt: at,
        updatedBy: actor.kind === "person" ? actor.id : null,
      };
      await tx
        .insert(planPrice)
        .values({ service, ...set })
        .onConflictDoUpdate({ target: planPrice.service, set });
    } else await tx.delete(planPrice).where(eq(planPrice.service, service));
    await recordChange(tx, {
      actor,
      at,
      subject: PLAN_PRICE,
      subjectId: service,
      before,
      after: price,
      undoes,
    });
  });
}

/** Puts back the price a change replaced, when `id` is such an entry; only the latest can be. */
export async function undoPlanPrice(db: Database, actor: Actor, id: string): Promise<boolean> {
  const entry = await latestEntry(db, id, PLAN_PRICE);
  if (!entry) return false;
  if (entry.undoes !== null) throw new NotUndoable(id);
  await setPlanPrice(db, actor, entry.subjectId, planPriceValues(entry.before), id);
  return true;
}
