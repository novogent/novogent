import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { appRecord } from "@novogent/db/schema/apps";
import { and, asc, eq, gt } from "drizzle-orm";

import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { appRecordProblem, type AppRecord } from "../schemas/apps";
import type { AppViewer } from "./audience";
import { collectionOf, holdsRow, listed, RecordRefused, type CollectionView } from "./collections";
import { appDesk, type AppCollection } from "./desk";
import { peopleNamed } from "./people";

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

type RecordRow = typeof appRecord.$inferSelect;

/** Where a record is kept: its collection, the access it was written under and whose it is. */
export interface RecordPlace extends AppCollection {
  id: string;
}

const recordOf = (row: RecordRow, names: Map<string, string>): AppRecord => ({
  id: row.id,
  data: row.data,
  revision: row.revision,
  createdAt: row.createdAt.getTime(),
  at: row.at.getTime(),
  by: { kind: row.actorKind, id: row.actorId },
  person: row.personId ? { id: row.personId, name: names.get(row.personId) ?? null } : null,
});

// A collection's name holds no "@", so a person's own record never reads as a shared one.
const subjectOf = ({ app, collection, access, personId, id }: RecordPlace) =>
  access === "shared"
    ? `${app}/${collection}/${id}`
    : `${app}/${collection}@${access}:${encodeURIComponent(personId)}/${id}`;

/** The place a change log entry names, back from its subject id. */
export function recordPlace(subjectId: string): RecordPlace {
  const [app = "", kept = "", ...rest] = subjectId.split("/");
  const id = rest.join("/");
  const [, collection = kept, access, personId = ""] =
    /^([^@]*)@(private|managed):(.*)$/.exec(kept) ?? [];
  return access === "private" || access === "managed"
    ? { app, collection, access, personId: decodeURIComponent(personId), id }
    : { app, collection, access: "shared", personId: "", id };
}

const at = (place: RecordPlace) =>
  and(
    eq(appRecord.app, place.app),
    eq(appRecord.collection, place.collection),
    eq(appRecord.access, place.access),
    eq(appRecord.personId, place.personId),
    eq(appRecord.id, place.id),
  );

async function rowAt(
  tx: Pick<Database, "select">,
  place: RecordPlace,
): Promise<RecordRow | undefined> {
  const [row] = await tx.select().from(appRecord).where(at(place)).limit(1);
  return row;
}

/**
 * The place of record `id` as the viewer names it: their own, or in a managed collection the
 * person's who has that id, since an id there is one person's alone. `held` says it is another's
 * and not the viewer's to read.
 */
async function placeOf(
  tx: Pick<Database, "select">,
  view: CollectionView,
  { app, collection, id }: { app: string; collection: string; id: string },
): Promise<RecordPlace & { held: boolean }> {
  const own = { app, collection, access: view.access, personId: view.own, id, held: false };
  if (view.access !== "managed") return own;
  const [row] = await tx
    .select({ access: appRecord.access, personId: appRecord.personId })
    .from(appRecord)
    .where(
      and(
        eq(appRecord.app, app),
        eq(appRecord.collection, collection),
        eq(appRecord.access, "managed"),
        eq(appRecord.id, id),
      ),
    )
    .limit(1);
  return row ? { ...own, personId: row.personId, held: !holdsRow(view, row) } : own;
}

/**
 * Writes a record, or removes it when `data` is undefined, with its audit entry inside the
 * caller's transaction. Returns the record as it stands, null after a removal.
 */
export async function writeRecordIn(
  tx: Tx,
  actor: Actor,
  place: RecordPlace,
  data: unknown,
  { undoes = null, now = Date.now() }: { undoes?: string | null; now?: number } = {},
): Promise<RecordRow | null> {
  const previous = await rowAt(tx, place);
  if (data === undefined && !previous) return null;
  const moment = await entryMoment(tx, now);
  const { app, collection, access, personId, id } = place;
  let row: RecordRow | null = null;
  if (data === undefined) await tx.delete(appRecord).where(at(place));
  else if (previous) {
    [row = null] = await tx
      .update(appRecord)
      .set({
        data,
        revision: previous.revision + 1,
        at: moment,
        actorKind: actor.kind,
        actorId: actor.id,
      })
      .where(at(place))
      .returning();
  } else
    [row = null] = await tx
      .insert(appRecord)
      .values({
        app,
        collection,
        access,
        personId,
        id,
        data,
        createdAt: moment,
        at: moment,
        actorKind: actor.kind,
        actorId: actor.id,
      })
      .returning();
  await recordChange(tx, {
    actor,
    at: moment,
    subject: "appRecord",
    subjectId: subjectOf(place),
    before: previous ? { data: previous.data } : null,
    after: data === undefined ? null : { data },
    undoes,
  });
  return row;
}

/** The records of an app's collections, read and written as `viewer`, in person or through a Bot. */
export class RecordDesk {
  constructor(
    private readonly db: Database,
    private readonly viewer: AppViewer,
    private readonly clock: () => number = Date.now,
  ) {}

  private view({ app, collection }: { app: string; collection: string }) {
    return collectionOf(this.db, this.viewer, app, collection);
  }

  /** A page of a collection's records in id order, starting after `after`. */
  async list(input: {
    app: string;
    collection: string;
    person?: string;
    after?: string;
    limit: number;
  }): Promise<{ records: AppRecord[]; next: string | null }> {
    const view = await this.view(input);
    const personId = listed(view, input.person);
    const rows = await this.db
      .select()
      .from(appRecord)
      .where(
        and(
          eq(appRecord.app, input.app),
          eq(appRecord.collection, input.collection),
          eq(appRecord.access, view.access),
          ...(personId === null ? [] : [eq(appRecord.personId, personId)]),
          ...(input.after ? [gt(appRecord.id, input.after)] : []),
        ),
      )
      .orderBy(asc(appRecord.id))
      .limit(input.limit + 1);
    const page = rows.slice(0, input.limit);
    const names = await peopleNamed(
      this.db,
      page.map((row) => row.personId),
    );
    return {
      records: page.map((row) => recordOf(row, names)),
      next: rows.length > input.limit ? (page.at(-1)?.id ?? null) : null,
    };
  }

  async get(input: { app: string; collection: string; id: string }): Promise<AppRecord> {
    const { held, ...place } = await placeOf(this.db, await this.view(input), input);
    const row = held ? undefined : await rowAt(this.db, place);
    if (!row) throw new RecordNotFound(input.id);
    return recordOf(row, await peopleNamed(this.db, [row.personId]));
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
    const view = await this.view(input);
    const problem = appRecordProblem(view.schema, input.data);
    if (problem) throw new RecordRefused(problem);
    const id = input.id ?? randomBytes(9).toString("base64url");
    const row = await this.db.transaction(
      async (tx) => {
        const { held, ...place } = await placeOf(tx, view, { ...input, id });
        if (held) throw new RecordRefused("That id is taken; leave it out to get a new one.");
        if (input.revision !== undefined) {
          const current = await rowAt(tx, place);
          const at = current?.revision ?? 0;
          if (at !== input.revision) throw new RecordMoved(current ? at : null);
        }
        return writeRecordIn(tx, actor, place, input.data, { now: this.clock() });
      },
      { behavior: "immediate" },
    );
    if (!row) throw new RecordNotFound(id);
    appDesk(this.db).recordChanged(row);
    return recordOf(row, await peopleNamed(this.db, [row.personId]));
  }

  /** Removes a record; the change log keeps it, so an undo brings it back. */
  async remove(actor: Actor, input: { app: string; collection: string; id: string }) {
    const view = await this.view(input);
    const removed = await this.db.transaction(
      async (tx) => {
        const { held, ...place } = await placeOf(tx, view, input);
        if (held || !(await rowAt(tx, place))) throw new RecordNotFound(input.id);
        await writeRecordIn(tx, actor, place, undefined, { now: this.clock() });
        return place;
      },
      { behavior: "immediate" },
    );
    appDesk(this.db).recordChanged(removed);
  }
}
