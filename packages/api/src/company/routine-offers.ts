import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { routineOffer } from "@novogent/db/schema/routine-help";
import { and, desc, eq, isNull } from "drizzle-orm";
import type { z } from "zod";

import type { offerRoutineSchema } from "../schemas/routine-offers";
import { CompanyDesk, ToolRefusal } from "./desk";

// Routines Bots suggest (ADR-024). A suggestion does nothing by itself: a person presses, and the
// routine then runs with their rights. A refused one stays on record, so it never comes back.

export type OfferRow = typeof routineOffer.$inferSelect;

/** Whom a suggestion is for: the person in whose chat it came up, or null for the whole company. */
const sameReader = (forUser: string | null) =>
  forUser === null ? isNull(routineOffer.forUser) : eq(routineOffer.forUser, forUser);

const plain = (text: string) => text.trim().toLowerCase().replace(/\s+/g, " ");

export class OfferDesk extends CompanyDesk {
  constructor(
    private readonly db: Database,
    options: { now?: () => number } = {},
  ) {
    super(options.now);
  }

  /** Keeps a suggestion; one that waits for its answer keeps the next back. */
  async offer(
    botId: string,
    forUser: string | null,
    given: z.infer<typeof offerRoutineSchema>,
  ): Promise<OfferRow> {
    const before = await this.db.select().from(routineOffer).where(sameReader(forUser));
    if (before.some(({ state }) => state === "open"))
      throw new ToolRefusal(
        "A suggested routine still waits for an answer, so this one was not shown. Do not suggest it in words either; bring it up once that one is answered.",
      );
    const refused = before.some(
      (row) =>
        row.state === "declined" &&
        (plain(row.name) === plain(given.name) ||
          plain(row.instruction) === plain(given.instruction)),
    );
    if (refused)
      throw new ToolRefusal(
        "This routine was suggested before and refused. Leave it out for good.",
      );
    const { name, why, instruction, when, accounts, sends } = given;
    const [row] = await this.db
      .insert(routineOffer)
      .values({
        id: randomBytes(12).toString("base64url"),
        botId,
        forUser,
        name,
        why,
        instruction,
        when,
        timezone: given.timezone ?? null,
        accounts,
        sends,
        createdAt: new Date(this.now()),
      })
      .returning();
    if (!row) throw new Error("The suggestion was not saved.");
    this.changed();
    return row;
  }

  /** The suggestions `seen` lets through, the newest first. */
  async all(seen: (row: OfferRow) => boolean): Promise<OfferRow[]> {
    const rows = await this.db.select().from(routineOffer).orderBy(desc(routineOffer.createdAt));
    return rows.filter(seen);
  }

  async one(id: string): Promise<OfferRow | null> {
    const [row] = await this.db.select().from(routineOffer).where(eq(routineOffer.id, id));
    return row ?? null;
  }

  /** Moves a suggestion from one state to the other; false when somebody else answered it first. */
  async settle(
    id: string,
    from: OfferRow["state"],
    to: OfferRow["state"],
    by: string | null,
  ): Promise<boolean> {
    const moved = await this.db
      .update(routineOffer)
      .set({
        state: to,
        decidedBy: to === "open" ? null : by,
        decidedAt: to === "open" ? null : new Date(this.now()),
      })
      .where(and(eq(routineOffer.id, id), eq(routineOffer.state, from)))
      .returning({ id: routineOffer.id });
    if (moved.length > 0) this.changed();
    return moved.length > 0;
  }

  async madeInto(id: string, routineId: string): Promise<void> {
    await this.db.update(routineOffer).set({ routineId }).where(eq(routineOffer.id, id));
  }
}

const desks = new WeakMap<Database, OfferDesk>();

export function offerDesk(db: Database): OfferDesk {
  let desk = desks.get(db);
  if (!desk) {
    desk = new OfferDesk(db);
    desks.set(db, desk);
  }
  return desk;
}
