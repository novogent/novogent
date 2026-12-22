import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { appUpload } from "@novogent/db/schema/apps";
import { and, asc, eq, gt, isNull, lt, sql } from "drizzle-orm";

import { APP_UPLOAD_LIMITS, type AppUpload } from "../schemas/apps";
import type { AppViewer } from "./audience";
import { collectionOf, holdsRow, listed, RecordRefused } from "./collections";
import { peopleNamed } from "./people";

// The files people put into an app (ADR-028): a receipt's photo, a contract, a voice note. A file
// belongs to one of the app's collections and is read by whoever has that collection's records. The
// bytes travel only through the bridge, never from an address, and a removed file is kept for a while
// so an undo brings it back.

/** The audit subject of a file put into an app; the record is the file's id. */
export const APP_UPLOAD = "appUpload";
/** How long a removed file can be brought back. */
const KEEP_REMOVED_MS = 30 * 24 * 60 * 60 * 1000;

/** A file that is not there, or not the viewer's to read. */
export class UploadNotFound extends Error {
  override name = "UploadNotFound";
}

/** The app keeps as much as it may. */
export class UploadsFull extends Error {
  override name = "UploadsFull";
}

// Everything but the bytes, which a list never loads.
const facts = {
  id: appUpload.id,
  app: appUpload.app,
  collection: appUpload.collection,
  access: appUpload.access,
  personId: appUpload.personId,
  name: appUpload.name,
  type: appUpload.type,
  size: appUpload.size,
  at: appUpload.at,
  removedAt: appUpload.removedAt,
};
type Facts = Pick<typeof appUpload.$inferSelect, keyof typeof facts>;

const uploadOf = (row: Facts, names: Map<string, string>): AppUpload => ({
  id: row.id,
  collection: row.collection,
  name: row.name,
  type: row.type,
  size: row.size,
  at: row.at.getTime(),
  person: row.personId ? { id: row.personId, name: names.get(row.personId) ?? null } : null,
});

/** A file's name with nothing a folder could read as a path. */
const plainName = (name: string) =>
  name
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f/\\]+/g, " ")
    .replace(/^[\s.]+/, "")
    .slice(0, 200)
    .trim() || "file";

/**
 * Takes a file away or brings it back with its audit entry, inside the caller's transaction. Returns
 * whether anything changed.
 */
export async function keepUploadIn(
  tx: Tx,
  actor: Actor,
  id: string,
  kept: boolean,
  { undoes = null, now = Date.now() }: { undoes?: string | null; now?: number } = {},
): Promise<boolean> {
  const [row] = await tx.select(facts).from(appUpload).where(eq(appUpload.id, id)).limit(1);
  if (!row || (row.removedAt === null) === kept) return false;
  const at = await entryMoment(tx, now);
  await tx
    .update(appUpload)
    .set({ removedAt: kept ? null : at })
    .where(eq(appUpload.id, id));
  const place = { app: row.app, collection: row.collection };
  await recordChange(tx, {
    actor,
    at,
    subject: APP_UPLOAD,
    subjectId: id,
    before: kept ? null : place,
    after: kept ? place : null,
    undoes,
  });
  return true;
}

/** The files of an app's collections, read and written as `viewer`. */
export class UploadDesk {
  constructor(
    private readonly db: Database,
    private readonly viewer: AppViewer,
    private readonly clock: () => number = Date.now,
  ) {}

  /** Keeps a file as the viewer's own, or everyone's in a shared collection. */
  async put(
    actor: Actor,
    input: { app: string; collection: string; file: File },
  ): Promise<AppUpload> {
    const view = await collectionOf(this.db, this.viewer, input.app, input.collection);
    const bytes = Buffer.from(await input.file.arrayBuffer());
    const row = await this.db.transaction(
      async (tx) => {
        const at = await entryMoment(tx, this.clock());
        await tx
          .delete(appUpload)
          .where(lt(appUpload.removedAt, new Date(at.getTime() - KEEP_REMOVED_MS)));
        const [held] = await tx
          .select({ bytes: sql<number>`coalesce(sum(${appUpload.size}), 0)` })
          .from(appUpload)
          .where(eq(appUpload.app, input.app));
        if ((held?.bytes ?? 0) + bytes.byteLength > APP_UPLOAD_LIMITS.totalBytes)
          throw new UploadsFull(
            `The app keeps at most ${APP_UPLOAD_LIMITS.totalBytes / 1024 ** 3} GB of files; one that was removed counts for 30 days.`,
          );
        const [made] = await tx
          .insert(appUpload)
          .values({
            id: randomBytes(12).toString("base64url"),
            app: input.app,
            collection: input.collection,
            access: view.access,
            personId: view.own,
            name: plainName(input.file.name),
            type: input.file.type.slice(0, 100) || "application/octet-stream",
            size: bytes.byteLength,
            at,
            bytes,
          })
          .returning(facts);
        if (!made) throw new UploadNotFound();
        await recordChange(tx, {
          actor,
          at,
          subject: APP_UPLOAD,
          subjectId: made.id,
          before: null,
          after: { app: made.app, collection: made.collection },
          undoes: null,
        });
        return made;
      },
      { behavior: "immediate" },
    );
    return uploadOf(row, await peopleNamed(this.db, [row.personId]));
  }

  /** A page of a collection's files in id order, starting after `after`. */
  async list(input: {
    app: string;
    collection: string;
    person?: string;
    after?: string;
    limit: number;
  }): Promise<{ files: AppUpload[]; next: string | null }> {
    const view = await collectionOf(this.db, this.viewer, input.app, input.collection);
    const personId = listed(view, input.person);
    const rows = await this.db
      .select(facts)
      .from(appUpload)
      .where(
        and(
          eq(appUpload.app, input.app),
          eq(appUpload.collection, input.collection),
          eq(appUpload.access, view.access),
          isNull(appUpload.removedAt),
          ...(personId === null ? [] : [eq(appUpload.personId, personId)]),
          ...(input.after ? [gt(appUpload.id, input.after)] : []),
        ),
      )
      .orderBy(asc(appUpload.id))
      .limit(input.limit + 1);
    const page = rows.slice(0, input.limit);
    const names = await peopleNamed(
      this.db,
      page.map((row) => row.personId),
    );
    return {
      files: page.map((row) => uploadOf(row, names)),
      next: rows.length > input.limit ? (page.at(-1)?.id ?? null) : null,
    };
  }

  /** The file's facts, when it is there and the viewer has it. */
  private async found(app: string, id: string): Promise<Facts> {
    const [row] = await this.db
      .select(facts)
      .from(appUpload)
      .where(and(eq(appUpload.id, id), eq(appUpload.app, app), isNull(appUpload.removedAt)))
      .limit(1);
    if (!row) throw new UploadNotFound();
    const view = await collectionOf(this.db, this.viewer, app, row.collection).catch(
      (error: unknown) => {
        // The version of today keeps no such collection, or not for this viewer.
        if (error instanceof RecordRefused) throw new UploadNotFound();
        throw error;
      },
    );
    if (!holdsRow(view, row)) throw new UploadNotFound();
    return row;
  }

  async open(input: { app: string; id: string }): Promise<File> {
    const row = await this.found(input.app, input.id);
    const [held] = await this.db
      .select({ bytes: appUpload.bytes })
      .from(appUpload)
      .where(eq(appUpload.id, row.id));
    if (!held) throw new UploadNotFound();
    return new File([new Uint8Array(held.bytes)], row.name, { type: row.type });
  }

  async remove(actor: Actor, input: { app: string; id: string }): Promise<void> {
    const row = await this.found(input.app, input.id);
    await this.db.transaction(
      (tx) => keepUploadIn(tx, actor, row.id, false, { now: this.clock() }),
      {
        behavior: "immediate",
      },
    );
  }
}
