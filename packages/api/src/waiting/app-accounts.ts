import type { Database } from "@novogent/db";
import { botAction } from "@novogent/db/schema/actions";
import { hostedAccount, hostedRead } from "@novogent/db/schema/waiting";
import { and, eq, gt, inArray, max, sql } from "drizzle-orm";

import type { HostedAccount } from "../schemas/hosted-apps";
import { START_APPS } from "../schemas/routine-starts";
import type { Routine } from "../schemas/routines";
import { APP_TOOLS, appSource } from "./causes";

// The accounts of the everyday apps, which Hermes reaches through its maker's servers. To ask how
// they stand is a request to that service, so it leaves only while one is known to work (ADR-005).

const MINUTE_MS = 60_000;
/** How often the accounts of a Hermes home are asked for while no routine needs one. */
const ASK_EVERY_MS = 60 * MINUTE_MS;
/** A routine that uses one is asked for this long before its run, unless an answer is this young. */
const BEFORE_RUN_MS = 5 * MINUTE_MS;
const FRESH_MS = 15 * MINUTE_MS;
/** For this long after a sign-in an answer may still tell of the time before it. */
const SETTLE_MS = 2 * MINUTE_MS;
/** An empty list counts as removed accounts only when a later look, this long after, says it too. */
const EMPTY_MS = 24 * 60 * MINUTE_MS;

export type AccountStand = Pick<HostedAccount, "id" | "app" | "state">;
type AccountRow = typeof hostedAccount.$inferSelect;
type ReadRow = typeof hostedRead.$inferSelect;

/** What a routine reads: what its good runs used (`known`), and the app that starts it. */
export function routineSources(
  { startsWhen }: Pick<Routine, "startsWhen">,
  known: readonly string[] = [],
): string[] {
  if (!startsWhen) return [...known];
  const app = startsWhen.kind === "item" ? startsWhen.app : START_APPS[startsWhen.kind];
  return app.startsWith("mcp:") ? [...known] : [...known, appSource(app)];
}

/** Whether the routine's next run is near. One that an app starts looks often, so only trouble counts. */
const comesSoon = ({ status, waits, startsWhen, startTrouble, nextRunAt }: Routine, now: number) =>
  status === "on" &&
  !waits &&
  (startsWhen
    ? startTrouble?.cause === "signIn"
    : nextRunAt !== null && nextRunAt > now && nextRunAt - now <= BEFORE_RUN_MS);

/**
 * Whether to ask for a home's accounts now. `askedAt` is the last try, `usedAt` when a Bot there
 * last used an app with success, which shows that an account works that is not known yet.
 */
export function asksNow({
  now,
  rows,
  read,
  askedAt,
  usedAt,
  routines,
}: {
  now: number;
  rows: readonly AccountRow[];
  read: ReadRow | undefined;
  askedAt: number;
  usedAt: number;
  routines: readonly { routine: Routine; sources: readonly string[] }[];
}): boolean {
  const works = new Set(rows.flatMap(({ app, state }) => (state === "ok" ? [appSource(app)] : [])));
  const known = works.size > 0 && !read?.emptySince;
  if (!known && usedAt <= (read?.at.getTime() ?? 0)) return false;
  if (now - askedAt >= ASK_EVERY_MS) return true;
  return (
    now - askedAt >= FRESH_MS &&
    routines.some(
      ({ routine, sources }) =>
        comesSoon(routine, now) &&
        routineSources(routine, sources).some((source) => works.has(source)),
    )
  );
}

/**
 * Whether one of the apps in `sources` counts as signed in only because the accounts of the home
 * were not read since `at`. False where nobody asks for them by itself.
 */
export async function waitsForAnswer(
  db: Database,
  installationId: string,
  sources: readonly string[],
  at: number,
): Promise<boolean> {
  const [read] = await db
    .select()
    .from(hostedRead)
    .where(eq(hostedRead.installationId, installationId));
  if (!read || read.emptySince || read.at.getTime() > at) return false;
  const rows = await db.select().from(hostedAccount).where(accountsIn(installationId));
  return rows.some(({ app, state }) => state === "ok" && sources.includes(appSource(app)));
}

/** When each Bot last used an app with success since `from`. */
export async function appUse(db: Database, from: number): Promise<Map<string, number>> {
  const rows = await db
    .select({ botId: botAction.botId, at: max(botAction.at) })
    .from(botAction)
    .where(
      and(
        gt(botAction.at, new Date(from)),
        eq(botAction.outcome, "ok"),
        sql`${botAction.tool} glob ${`${APP_TOOLS}*`}`,
      ),
    )
    .groupBy(botAction.botId);
  return new Map(rows.map(({ botId, at }) => [botId, at?.getTime() ?? 0]));
}

const accountsIn = (installationId: string) => eq(hostedAccount.installationId, installationId);

/** Keeps an answer for a whole Hermes home. `names`: what a person calls each app, where read. */
export async function noteAccounts(
  db: Database,
  installationId: string,
  accounts: readonly AccountStand[],
  now: number,
  names: ReadonlyMap<string, string> = new Map(),
): Promise<void> {
  const at = new Date(now);
  const rows = await db.select().from(hostedAccount).where(accountsIn(installationId));
  const [read] = await db
    .select()
    .from(hostedRead)
    .where(eq(hostedRead.installationId, installationId));
  const emptySince = accounts.length === 0 && rows.length > 0 ? (read?.emptySince ?? at) : null;
  // Hermes lists none as well when it could not renew its own sign-in, which says nothing of them.
  if (emptySince === null || now - emptySince.getTime() >= EMPTY_MS) {
    const settling = (row: AccountRow) =>
      row.state === "ok" && now - row.since.getTime() < SETTLE_MS;
    const missing = rows.filter((row) => !accounts.some((account) => account.id === row.id));
    const gone = missing.filter((row) => !settling(row));
    for (const { id, app, state } of accounts) {
      const known = rows.find((row) => row.id === id);
      const name = names.get(app) ?? rows.find((row) => row.app === app && row.name)?.name ?? null;
      if (!known) {
        if (state !== "active") continue;
        // A new sign-in may give the account a new id; it is still the same person's.
        const connectedBy = missing.find((row) => row.app === app)?.connectedBy ?? null;
        await db
          .insert(hostedAccount)
          .values({ installationId, id, app, name, since: at, connectedBy })
          .onConflictDoNothing();
        continue;
      }
      const found =
        state === "waiting" || (state === "ended" && settling(known))
          ? known.state
          : state === "active"
            ? "ok"
            : "signIn";
      if (found === known.state && name === known.name) continue;
      await db
        .update(hostedAccount)
        .set({
          name,
          state: found,
          ...(found === known.state ? {} : { since: at }),
          // Somebody signed in to it elsewhere, perhaps with a login of their own.
          ...(known.state === "signIn" && found === "ok" ? { signedInBy: null } : {}),
        })
        .where(and(accountsIn(installationId), eq(hostedAccount.id, id)));
    }
    if (gone.length > 0)
      await db.delete(hostedAccount).where(
        and(
          accountsIn(installationId),
          inArray(
            hostedAccount.id,
            gone.map(({ id }) => id),
          ),
        ),
      );
  }
  const values = { at, emptySince: accounts.length === 0 ? emptySince : null };
  await db
    .insert(hostedRead)
    .values({ installationId, ...values })
    .onConflictDoUpdate({ target: hostedRead.installationId, set: values });
}

/**
 * Keeps that a person signed in to an account, in place of the one it `replaces`. `watched`: this
 * server saw that person alone begin the sign-in and saw it end.
 */
export async function noteSignedIn(
  db: Database,
  installationId: string,
  account: { id: string; app: string; replaces: string | null; userId: string; watched: boolean },
  now: number,
): Promise<void> {
  const { id, app, replaces, userId, watched } = account;
  const rows = await db.select().from(hostedAccount).where(accountsIn(installationId));
  const name = rows.find((row) => row.app === app && row.name)?.name ?? null;
  const before = rows.find((row) => row.id === id);
  const theirs = before?.signedInBy === userId;
  // Under its old id an account may have worked all along, which proves no new sign-in. The page may
  // also ask once more after the end was seen, and that takes nothing back.
  const own = id === replaces ? watched && theirs : watched || (theirs && before.state === "ok");
  const stands = {
    state: "ok" as const,
    since: new Date(now),
    connectedBy: userId,
    signedInBy: own ? userId : null,
  };
  await db
    .insert(hostedAccount)
    .values({ installationId, id, app, name, ...stands })
    .onConflictDoUpdate({ target: [hostedAccount.installationId, hostedAccount.id], set: stands });
  await db
    .update(hostedRead)
    .set({ emptySince: null })
    .where(eq(hostedRead.installationId, installationId));
  if (replaces && replaces !== id) await forgetAccount(db, installationId, replaces);
}

const forgetAccount = (db: Database, installationId: string, id: string) =>
  db.delete(hostedAccount).where(and(accountsIn(installationId), eq(hostedAccount.id, id)));

/** Keeps that a person removed an account. What a Bot did with the last one asks no more after it. */
export async function noteRemoved(
  db: Database,
  installationId: string,
  id: string,
  now: number,
): Promise<void> {
  await forgetAccount(db, installationId, id);
  const [left] = await db.select().from(hostedAccount).where(accountsIn(installationId)).limit(1);
  if (left) return;
  const values = { at: new Date(now), emptySince: null };
  await db
    .insert(hostedRead)
    .values({ installationId, ...values })
    .onConflictDoUpdate({ target: hostedRead.installationId, set: values });
}
