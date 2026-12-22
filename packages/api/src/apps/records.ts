import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { appRecord } from "@novogent/db/schema/apps";
import { and, asc, eq, gt } from "drizzle-orm";

import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { appRecordProblem, type AppRecord } from "../schemas/apps";
import { appDesk, AppNotFound } from "./desk";

// An app's records (ADR-028): what people keep through an app and Bots read and change through the
// same procedures. Every write is an audit entry holding the record before it, so the change log
// undoes it like any company change (ADR-004).

/** A record that is not there, in an app that is. */
export class RecordNotFound extends Error {
  override name = "RecordNotFound";
}

/** A write made against a revision the record has moved on from, or a new record whose id is taken. */
export class RecordMoved extends Error {
  override name = "RecordMoved";
  constructor(readonly revision: number | null) {
    super(
      revision === null
        ? "The record does not exist any more."
        : `The record is at revision ${revision} now; read it again and write over that.`,
    );
  }
}

/** Data a collection's schema refuses, or a record too large. */
export class RecordRefused extends Error {
  override name = "RecordRefused";
}

type RecordRow = typeof appRecord.$inferSelect;

const recordOf = (row: RecordRow): AppRecord => ({
  id: row.id,
  data: row.data,
  revision: row.revision,
  createdAt: row.createdAt.getTime(),
  at: row.at.getTime(),
  by: { kind: row.actorKind, id: row.actorId },
});

const subjectOf = (app: string, collection: string, id: string) => `${app}/${collection}/${id}`;

/** The place a change log entry names, back from its subject id. */
export function recordPlace(subjectId: string): { app: string; collection: string; id: string } {
  const [app = "", collection = "", ...rest] = subjectId.split("/");
  return { app, collection, id: rest.join("/") };
}

async function rowAt(
  tx: Pick<Database, "select">,
  app: string,
  collection: string,
  id: string,
): Promise<RecordRow | undefined> {
  const [row] = await tx
    .select()
    .from(appRecord)
    .where(and(eq(appRecord.app, app), eq(appRecord.collection, collection), eq(appRecord.id, id)))
    .limit(1);
  return row;
}

/**
 * Writes a record, or removes it when `data` is undefined, with its audit entry inside the
 * caller's transaction. Returns the record as it stands, null after a removal.
 */
export async function writeRecordIn(
  tx: Tx,
  actor: Actor,
  place: { app: string; collection: string; id: string },
  data: unknown,
  { undoes = null, now = Date.now() }: { undoes?: string | null; now?: number } = {},
): Promise<RecordRow | null> {
  const previous = await rowAt(tx, place.app, place.collection, place.id);
  if (data === undefined && !previous) return null;
  const at = await entryMoment(tx, now);
  let row: RecordRow | null = null;
  if (data === undefined)
    await tx
      .delete(appRecord)
      .where(
        and(
          eq(appRecord.app, place.app),
          eq(appRecord.collection, place.collection),
          eq(appRecord.id, place.id),
        ),
      );
  else if (previous) {
    [row = null] = await tx
      .update(appRecord)
      .set({
        data,
        revision: previous.revision + 1,
        at,
        actorKind: actor.kind,
        actorId: actor.id,
      })
      .where(
        and(
          eq(appRecord.app, place.app),
          eq(appRecord.collection, place.collection),
          eq(appRecord.id, place.id),
        ),
      )
      .returning();
  } else
    [row = null] = await tx
      .insert(appRecord)
      .values({ ...place, data, createdAt: at, at, actorKind: actor.kind, actorId: actor.id })
      .returning();
  await recordChange(tx, {
    actor,
    at,
    subject: "appRecord",
    subjectId: subjectOf(place.app, place.collection, place.id),
    before: previous ? { data: previous.data } : null,
    after: data === undefined ? null : { data },
    undoes,
  });
  return row;
}

/** The records of one app's collections, read and written as a person or a Bot. */
export class RecordDesk {
  constructor(
    private readonly db: Database,
    private readonly clock: () => number = Date.now,
  ) {}

  /** The collection's schema, refusing an app that is not published or a collection it lacks. */
  private async schemaOf(app: string, collection: string) {
    const version = await appDesk(this.db).current(app);
    if (!version) throw new AppNotFound(app);
    const declared = version.collections[collection];
    if (!declared)
      throw new RecordRefused(
        `${app} keeps no collection named ${collection}; its manifest names ${Object.keys(version.collections).join(", ") || "none"}.`,
      );
    return declared.schema;
  }

  /** A page of a collection's records in id order, starting after `after`. */
  async list(input: {
    app: string;
    collection: string;
    after?: string;
    limit: number;
  }): Promise<{ records: AppRecord[]; next: string | null }> {
    await this.schemaOf(input.app, input.collection);
    const rows = await this.db
      .select()
      .from(appRecord)
      .where(
        and(
          eq(appRecord.app, input.app),
          eq(appRecord.collection, input.collection),
          ...(input.after ? [gt(appRecord.id, input.after)] : []),
        ),
      )
      .orderBy(asc(appRecord.id))
      .limit(input.limit + 1);
    const page = rows.slice(0, input.limit);
    return {
      records: page.map(recordOf),
      next: rows.length > input.limit ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async get(input: { app: string; collection: string; id: string }): Promise<AppRecord> {
    await this.schemaOf(input.app, input.collection);
    const row = await rowAt(this.db, input.app, input.collection, input.id);
    if (!row) throw new RecordNotFound(input.id);
    return recordOf(row);
  }

  /**
   * Writes a record, made with a fresh id when it has none. With `revision`, the write is refused
   * when the record moved on since that revision (0: when it already exists).
   */
  async put(
    actor: Actor,
    input: { app: string; collection: string; id?: string; data: unknown; revision?: number },
  ): Promise<AppRecord> {
    if (input.data === undefined) throw new RecordRefused("A record needs data.");
    const problem = appRecordProblem(await this.schemaOf(input.app, input.collection), input.data);
    if (problem) throw new RecordRefused(problem);
    const id = input.id ?? randomBytes(9).toString("base64url");
    const place = { app: input.app, collection: input.collection, id };
    const row = await this.db.transaction(
      async (tx) => {
        if (input.revision !== undefined) {
          const current = await rowAt(tx, place.app, place.collection, place.id);
          const at = current?.revision ?? 0;
          if (at !== input.revision) throw new RecordMoved(current ? at : null);
        }
        return writeRecordIn(tx, actor, place, input.data, { now: this.clock() });
      },
      { behavior: "immediate" },
    );
    if (!row) throw new RecordNotFound(id);
    appDesk(this.db).recordChanged(place);
    return recordOf(row);
  }

  /** Removes a record; the change log keeps it, so an undo brings it back. */
  async remove(actor: Actor, input: { app: string; collection: string; id: string }) {
    await this.schemaOf(input.app, input.collection);
    await this.db.transaction(
      async (tx) => {
        if (!(await rowAt(tx, input.app, input.collection, input.id)))
          throw new RecordNotFound(input.id);
        await writeRecordIn(tx, actor, input, undefined, { now: this.clock() });
      },
      { behavior: "immediate" },
    );
    appDesk(this.db).recordChanged(input);
  }
}
