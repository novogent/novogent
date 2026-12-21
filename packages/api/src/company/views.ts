import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { chatView } from "@novogent/db/schema/views";
import { and, asc, desc, eq, inArray, lte } from "drizzle-orm";

import type {
  SaveViewInput,
  ViewHistory,
  ViewSummary,
  ViewValues,
  ViewVersion,
} from "../schemas/views";
import { CompanyDesk } from "./desk";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";

// Views (ADR-025): pages a Bot registers once, so every Bot draws a reply's data the same way. A
// reply carries only its data, in a ```view <name> fence, so it draws as written whatever changes
// later. Bots find the views through `views.list`, not their prompt: Hermes's budget for plugin
// prompt sections is already spent, and a list there would rebuild every Bot's prompt on a change.

/** A view the caller names that is not registered, or was removed. */
export class ViewNotFound extends Error {
  override name = "ViewNotFound";
}

type ViewRow = typeof chatView.$inferSelect;
/** What a save writes; a removal writes the previous version's content marked removed. */
type ViewContent = Pick<ViewRow, "title" | "use" | "template" | "schema" | "sample">;

const newId = () => `view-${randomBytes(8).toString("hex")}`;

const sameContent = (a: ViewContent, b: ViewContent) =>
  a.title === b.title &&
  a.use === b.use &&
  a.template === b.template &&
  JSON.stringify(a.schema) === JSON.stringify(b.schema) &&
  JSON.stringify(a.sample) === JSON.stringify(b.sample);

const valuesOf = (row: ViewRow | undefined): ViewValues | null =>
  row && !row.removed ? { version: row.id, title: row.title } : null;

const versionOf = (row: ViewRow): ViewVersion => ({
  id: row.id,
  name: row.name,
  title: row.title,
  use: row.use,
  template: row.template,
  schema: row.schema,
  sample: row.sample,
  at: row.at.getTime(),
});

async function latestRow(tx: Pick<Database, "select">, name: string): Promise<ViewRow | undefined> {
  const [row] = await tx
    .select()
    .from(chatView)
    .where(eq(chatView.name, name))
    .orderBy(desc(chatView.at), desc(chatView.id))
    .limit(1);
  return row;
}

/**
 * Writes a view's next version, or its removal when `next` is null, with its audit entry inside
 * the caller's transaction. Returns the entry, or null when nothing changed.
 */
export async function writeViewIn(
  tx: Tx,
  actor: Actor,
  name: string,
  next: ViewContent | null,
  { undoes = null, now = Date.now() }: { undoes?: string | null; now?: number } = {},
): Promise<string | null> {
  const previous = await latestRow(tx, name);
  const before = valuesOf(previous);
  if (next === null && !before) return null;
  if (next && before && previous && sameContent(previous, next)) return null;
  const content = next ?? previous;
  if (!content) return null;
  const at = await entryMoment(tx, now);
  const id = newId();
  await tx.insert(chatView).values({
    id,
    name,
    at,
    removed: next === null,
    title: content.title,
    use: content.use,
    template: content.template,
    schema: content.schema,
    sample: content.sample,
    actorKind: actor.kind,
    actorId: actor.id,
  });
  return recordChange(tx, {
    actor,
    at,
    subject: "view",
    subjectId: name,
    before,
    after: next === null ? null : { version: id, title: next.title },
    undoes,
  });
}

/**
 * Puts back the view a change replaced, inside the caller's transaction: the version it named, as
 * a new version, or its removal when the view did not exist before.
 */
export async function restoreViewIn(
  tx: Tx,
  actor: Actor,
  name: string,
  before: ViewValues | null,
  undoes: string,
): Promise<void> {
  if (!before) {
    await writeViewIn(tx, actor, name, null, { undoes });
    return;
  }
  const [row] = await tx.select().from(chatView).where(eq(chatView.id, before.version)).limit(1);
  if (!row) throw new ViewNotFound(name);
  await writeViewIn(tx, actor, name, row, { undoes });
}

/** The views a reply can draw: their versions, the current ones, and saving and removing them. */
export class ViewDesk extends CompanyDesk {
  constructor(
    private readonly db: Database,
    options: { now?: () => number } = {},
  ) {
    super(options.now);
  }

  /** Every registered view as it stands, by name. */
  async list(): Promise<ViewSummary[]> {
    const rows = await this.db
      .select()
      .from(chatView)
      .orderBy(asc(chatView.name), desc(chatView.at), desc(chatView.id));
    const current = new Map<string, ViewRow>();
    for (const row of rows) if (!current.has(row.name)) current.set(row.name, row);
    const live = [...current.values()].filter((row) => !row.removed);
    const people = live.flatMap((row) =>
      row.actorKind === "person" && row.actorId ? [row.actorId] : [],
    );
    const names = new Map(
      people.length === 0
        ? []
        : (
            await this.db
              .select({ id: user.id, name: user.name })
              .from(user)
              .where(inArray(user.id, people))
          ).map((row) => [row.id, row.name]),
    );
    return live.map((row) => ({
      name: row.name,
      title: row.title,
      use: row.use,
      schema: row.schema,
      version: row.id,
      at: row.at.getTime(),
      by: {
        kind: row.actorKind,
        id: row.actorId,
        name:
          row.actorKind === "bot"
            ? row.actorId
            : row.actorId
              ? (names.get(row.actorId) ?? null)
              : null,
      },
    }));
  }

  /** When each version of `name` took over, oldest first; empty for a view never registered. */
  async history(name: string): Promise<ViewHistory> {
    const rows = await this.db
      .select({ id: chatView.id, at: chatView.at, removed: chatView.removed })
      .from(chatView)
      .where(eq(chatView.name, name))
      .orderBy(asc(chatView.at), asc(chatView.id));
    return rows.map((row) => ({ id: row.id, at: row.at.getTime(), removed: row.removed }));
  }

  /** One version with its page; null for an id no version has, or a removal. */
  async version(id: string): Promise<ViewVersion | null> {
    const [row] = await this.db.select().from(chatView).where(eq(chatView.id, id)).limit(1);
    return row && !row.removed ? versionOf(row) : null;
  }

  /** The version of `name` a reply written at `at` draws with: null when none was live then. */
  async versionAt(name: string, at: number): Promise<ViewVersion | null> {
    const [row] = await this.db
      .select()
      .from(chatView)
      .where(and(eq(chatView.name, name), lte(chatView.at, new Date(at))))
      .orderBy(desc(chatView.at), desc(chatView.id))
      .limit(1);
    return row && !row.removed ? versionOf(row) : null;
  }

  /** Registers a view, or changes the one with its name; returns it as it now stands. */
  async save(actor: Actor, input: SaveViewInput): Promise<ViewSummary> {
    await this.db.transaction(
      async (tx) => {
        await writeViewIn(
          tx,
          actor,
          input.name,
          {
            title: input.title,
            use: input.use,
            template: input.template,
            schema: input.schema,
            sample: input.sample,
          },
          { now: this.now() },
        );
      },
      { behavior: "immediate" },
    );
    this.settled();
    const saved = (await this.list()).find((view) => view.name === input.name);
    if (!saved) throw new ViewNotFound(input.name);
    return saved;
  }

  /** Takes a view away from new replies; the replies drawn with it keep their page. */
  async remove(actor: Actor, name: string): Promise<void> {
    await this.db.transaction(
      async (tx) => {
        if (!(await writeViewIn(tx, actor, name, null, { now: this.now() })))
          throw new ViewNotFound(name);
      },
      { behavior: "immediate" },
    );
    this.settled();
  }

  /** Tells open screens that a view changed. */
  settled(): void {
    this.changed();
  }
}

const desks = new WeakMap<Database, ViewDesk>();

/** The one view desk of a database, so its listeners are shared. */
export function viewDesk(db: Database): ViewDesk {
  let desk = desks.get(db);
  if (!desk) {
    desk = new ViewDesk(db);
    desks.set(db, desk);
  }
  return desk;
}
