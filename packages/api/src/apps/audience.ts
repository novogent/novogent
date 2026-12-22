import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import { appAccess, appReader } from "@novogent/db/schema/apps";
import { asc, eq, inArray } from "drizzle-orm";

import type { Access } from "../access/access";
import type { Context } from "../context";
import type { AppAudienceValues } from "../schemas/company";

// Who an app is open to (ADR-028, ADR-029). Every way to an app asks here: its procedures, its
// frame's files and what a screen follows. A menu that leaves an app out protects nothing.

type Reader = Pick<Database, "select">;

/** The audit subject of who an app is open to; the record is the app's name. */
export const APP_AUDIENCE = "appAudience";

/** Who asks for an app. */
export interface AppViewer {
  /** The person the call is for; null when nobody is known. */
  userId: string | null;
  /** An owner of the company, there in person or through a Bot they are talking to. */
  owner: boolean;
  /** Everyone in a shared conversation reads the answer, so only what everyone may open is told. */
  shared: boolean;
  /** The person is not there: a routine, a card or a shared conversation runs with their rights. */
  unattended?: boolean;
}

/** Who a call asks for apps as: a routine and a card open what the person they run for opens. */
export function viewerOf(context: Pick<Context, "bot"> & { access: Access }): AppViewer {
  const { access, bot } = context;
  return {
    userId: access.person?.id ?? bot?.work?.userId ?? null,
    owner: access.owner,
    shared: bot?.work?.shared === true,
    unattended: access.person === null,
  };
}

/** What an app nobody decided on has: it is open to nobody, and an owner may open it. */
const CLOSED: AppAudienceValues = { person: null, everyone: false, people: [] };

/** The audience of each app in `names`, or of every app without them. */
export async function readAudiences(
  db: Reader,
  names?: readonly string[],
): Promise<(name: string) => AppAudienceValues> {
  const [rows, readers] = await Promise.all([
    db
      .select()
      .from(appAccess)
      .where(names && inArray(appAccess.app, [...names])),
    db
      .select()
      .from(appReader)
      .where(names && inArray(appReader.app, [...names]))
      .orderBy(asc(appReader.userId)),
  ]);
  const people = Map.groupBy(readers, (row) => row.app);
  const known = new Map(
    rows.map(({ app, userId, everyone }) => [
      app,
      { person: userId, everyone, people: (people.get(app) ?? []).map((row) => row.userId) },
    ]),
  );
  return (name) => known.get(name) ?? CLOSED;
}

export const readAudience = async (db: Reader, name: string): Promise<AppAudienceValues> =>
  (await readAudiences(db, [name]))(name);

const holds = (audience: AppAudienceValues, { userId }: AppViewer) =>
  userId !== null && audience.person === userId;

/** Whether the viewer opens the app: its page, its records, its server part and its versions. */
export const opens = (audience: AppAudienceValues, viewer: AppViewer): boolean =>
  audience.everyone ||
  (!viewer.shared &&
    viewer.userId !== null &&
    (holds(audience, viewer) || audience.people.includes(viewer.userId)));

/**
 * Whether the viewer knows of the app: whoever opens it, and an owner, who manages an app closed to
 * them without reading it, as they manage a Bot.
 */
export const knows = (audience: AppAudienceValues, viewer: AppViewer): boolean =>
  opens(audience, viewer) || viewer.owner;

/** Whether the viewer decides who the app is open to: its person, or an owner. */
export const decides = (audience: AppAudienceValues, viewer: AppViewer): boolean =>
  viewer.owner || holds(audience, viewer);

/**
 * Whether the viewer publishes the app's next version or puts an earlier one back: its person, or an
 * owner who opens it. Whoever writes a version writes what runs on everybody else's screen, so being
 * let in to use an app is not enough.
 */
export const publishes = (audience: AppAudienceValues, viewer: AppViewer): boolean =>
  holds(audience, viewer) || (viewer.owner && opens(audience, viewer));

/** Whether the viewer may take the app away: its person, or an owner. */
export const removes = decides;

export const sameAudience = (a: AppAudienceValues, b: AppAudienceValues): boolean =>
  a.person === b.person &&
  a.everyone === b.everyone &&
  JSON.stringify([...a.people].sort()) === JSON.stringify([...b.people].sort());

/**
 * Writes who the app is open to with its audit entry, inside the caller's transaction. An account
 * that is gone is left out. Returns the entry, or null when nothing changed.
 */
export async function writeAudienceIn(
  tx: Tx,
  actor: Actor,
  app: string,
  next: AppAudienceValues,
  options: { undoes?: string | null; partOf?: string | null; now?: number } = {},
): Promise<string | null> {
  const before = await readAudience(tx, app);
  const named = [...new Set([...next.people, ...(next.person ? [next.person] : [])])];
  const found = named.length
    ? await tx.select({ id: user.id }).from(user).where(inArray(user.id, named))
    : [];
  const known = new Set(found.map((row) => row.id));
  const person = next.person && known.has(next.person) ? next.person : null;
  const people = [...new Set(next.people)].filter((id) => known.has(id) && id !== person).sort();
  const after = { person, everyone: next.everyone, people };
  if (sameAudience(before, after)) return null;
  const values = { userId: person, everyone: after.everyone };
  await tx
    .insert(appAccess)
    .values({ app, ...values })
    .onConflictDoUpdate({ target: appAccess.app, set: values });
  await tx.delete(appReader).where(eq(appReader.app, app));
  if (people.length > 0)
    await tx.insert(appReader).values(people.map((userId) => ({ app, userId })));
  return recordChange(tx, {
    actor,
    at: await entryMoment(tx, options.now),
    subject: APP_AUDIENCE,
    subjectId: app,
    before,
    after,
    undoes: options.undoes ?? null,
    partOf: options.partOf,
  });
}
