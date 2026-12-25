import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
import { toolCharge, toolPrice } from "@novogent/db/schema/tool-prices";
import { and, eq, like, sql } from "drizzle-orm";

import {
  toolPriceValuesSchema,
  type ToolPrices,
  type ToolPriceValues,
} from "../schemas/tool-prices";
import { runConnectionAction } from "./ability-dispatch";
import { latestEntry, NotUndoable } from "./audit";
import { BindingError } from "./bindings";
import type { CompanySource } from "./installations";
import { monthOf } from "./spend";

// What the tools of a connection that bills per use cost, as an owner says it (ADR-024). Hermes has
// no price for them, only a stop inside one chat; tool-charges.ts counts the calls.

type Reader = Pick<Database, "select">;
interface Ref {
  botId: string;
  connection: string;
}

const at = ({ botId, connection }: Ref) =>
  and(eq(toolPrice.botId, botId), eq(toolPrice.connection, connection));

async function valuesOf(db: Reader, ref: Ref): Promise<ToolPriceValues | null> {
  const [row] = await db.select().from(toolPrice).where(at(ref));
  if (!row) return null;
  const { unit, creditUsd, prices, chatLimit } = row;
  return { unit, creditUsd, prices, chatLimit };
}

export async function toolPricesOf(db: Reader, ref: Ref, now = Date.now()): Promise<ToolPrices> {
  const [spent] = await db
    .select({ cost: sql<number>`coalesce(sum(${toolCharge.cost}), 0)` })
    .from(toolCharge)
    .where(
      and(
        eq(toolCharge.botId, ref.botId),
        eq(toolCharge.connection, ref.connection),
        like(toolCharge.day, `${monthOf(now)}-%`),
      ),
    );
  return { values: await valuesOf(db, ref), spent: Number(spent?.cost ?? 0) };
}

/** The audit subject of a connection's prices; the record is `<bot>:<connection>`. */
export const TOOL_PRICE = "toolPrice";
export function pricedConnection(subjectId: string): Ref {
  const cut = subjectId.indexOf(":");
  return { botId: subjectId.slice(0, cut), connection: subjectId.slice(cut + 1) };
}
export const priceValues = (value: unknown) =>
  toolPriceValuesSchema
    .nullable()
    .catch(null)
    .parse(value ?? null);

/**
 * Sets what a connection's tools cost, or takes the prices away, as an audit entry with its undo.
 * Hermes takes its own stop inside one chat first, so none is recorded that Hermes does not hold.
 * Calls already made keep the price of their moment.
 */
export async function setToolPrices(
  source: CompanySource,
  actor: Actor,
  ref: Ref,
  values: ToolPriceValues | null,
  undoes: string | null = null,
): Promise<void> {
  const { db } = source;
  const next = values && Object.keys(values.prices).length > 0 ? values : null;
  const before = await valuesOf(db, ref);
  if (JSON.stringify(before) === JSON.stringify(next)) return;
  if (before?.chatLimit || next?.chatLimit) {
    const gone = Object.keys(before?.prices ?? {}).map((tool) => [tool, 0] as const);
    const reply = await runConnectionAction(source, ref.botId, {
      op: "chatLimit",
      connection: ref.connection,
      limit: next?.chatLimit ?? 0,
      unit: next?.unit === "credit" ? "credits" : "USD",
      // Hermes merges what it is sent, so a tool without a price now has to be named as free.
      costs: { ...Object.fromEntries(gone), ...next?.prices },
    });
    if (reply.op !== "chatLimit") throw new BindingError("mismatch");
  }
  await db.transaction(async (tx) => {
    const moment = await entryMoment(tx, Date.now());
    if (next) {
      const set = {
        ...next,
        updatedAt: moment,
        updatedBy: actor.kind === "person" ? actor.id : null,
      };
      await tx
        .insert(toolPrice)
        .values({ ...ref, ...set })
        .onConflictDoUpdate({ target: [toolPrice.botId, toolPrice.connection], set });
    } else await tx.delete(toolPrice).where(at(ref));
    await recordChange(tx, {
      actor,
      at: moment,
      subject: TOOL_PRICE,
      subjectId: `${ref.botId}:${ref.connection}`,
      before,
      after: next,
      undoes,
    });
  });
}

/** The prices a change replaced, when `id` is such an entry; only the latest one can be undone. */
export async function replacedToolPrices(
  db: Reader,
  id: string,
): Promise<(Ref & { values: ToolPriceValues | null }) | null> {
  const entry = await latestEntry(db, id, TOOL_PRICE);
  if (!entry) return null;
  if (entry.undoes !== null) throw new NotUndoable(id);
  return { ...pricedConnection(entry.subjectId), values: priceValues(entry.before) };
}

/** Forgets a removed connection's prices; what its calls cost stays with the Bot. */
export async function forgetToolPrices(db: Database, ref: Ref): Promise<void> {
  await db.delete(toolPrice).where(at(ref));
}
