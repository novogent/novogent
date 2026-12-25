import { readRights } from "@novogent/auth/bot-access";
import { readShared, readSharedOne } from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import { routineSetting } from "@novogent/db/schema/routines";
import { groups, routines as hermesRoutines, type HermesHub } from "@novogent/hermes";
import { and, eq, isNotNull } from "drizzle-orm";

import type { Access } from "../access/access";
import { authorityOf } from "../access/authority";
import { runRoutineAction } from "../company/ability-dispatch";
import { budgetDesk } from "../company/budget";
import type { CompanySource } from "../company/installations";
import { noSuchGroup } from "../company/rooms";
import { takesPart } from "../company/shared";
import { toRun } from "../routers/routines";
import type { Routine } from "../schemas/routines";

// A routine's result in a group (ADR-024). Hermes could deliver it there itself, but it knows a
// group's Bots and not its people, so the server looks at who is in it before each result.

/** How often a finished run is looked for. */
const LOOK_EVERY_MS = 60_000;
/** Runs read at each look; a routine that ran more often meanwhile posts its newest ones. */
const RUNS = 5;

type GroupMiss = NonNullable<Routine["group"]>["miss"];

/** The groups the caller and the Bot are both in, by name. */
export async function postGroups(
  source: { access: Access } & Pick<CompanySource, "db" | "hermes">,
  botId: string,
): Promise<{ id: string; name: string }[]> {
  // A Hermes that keeps no groups now still sets up a routine without one.
  const rooms = await source
    .hermes()
    .then((hub) => groups.listRooms(hub))
    .catch(() => []);
  const known = await readShared(
    source.db,
    rooms.map(({ room_id }) => room_id),
  );
  return rooms.flatMap(({ room_id: id, name }) => {
    const group = known.get(id);
    const both = group?.botIds.includes(botId) && takesPart(source.access, group);
    return both ? [{ id, name }] : [];
  });
}

/** Refuses a group the caller or the Bot is not in, in words that do not tell the two apart. */
export async function requirePostGroup(
  { db, access }: { access: Access } & Pick<CompanySource, "db">,
  botId: string,
  groupId: string,
): Promise<void> {
  const group = await readSharedOne(db, groupId);
  if (group?.kind !== "group" || !group.botIds.includes(botId) || !takesPart(access, group))
    throw noSuchGroup();
}

/** Sets the group a routine's coming results go to; null for none. */
export async function saveGroup(
  db: Database,
  botId: string,
  routineId: string,
  groupId: string | null,
  now = Date.now(),
): Promise<void> {
  const set = { groupId, groupSeenAt: groupId ? new Date(now) : null, groupMiss: null };
  await db
    .insert(routineSetting)
    .values({ botId, routineId, result: "card", ...set })
    .onConflictDoUpdate({ target: [routineSetting.botId, routineSetting.routineId], set });
}

/** Who left the group since, the person the routine runs for or its Bot; null when both are in it. */
export async function groupMissOf(
  db: Database,
  { botId, routineId, groupId }: { botId: string; routineId: string; groupId: string },
): Promise<GroupMiss> {
  const group = await readSharedOne(db, groupId);
  if (group?.kind !== "group") return "gone";
  if (!group.botIds.includes(botId)) return "bot";
  const userId = await authorityOf(db, { kind: "routine", botId, routineId });
  if (!userId || !group.people.some(({ id }) => id === userId)) return "person";
  const rights = await readRights(db, userId);
  return group.botIds.every((id) => rights.get(id)?.share) ? null : "person";
}

/** Posts what the routine brought since the last look, oldest first, to those still in the group. */
export async function postResults(
  source: CompanySource,
  hub: HermesHub,
  row: typeof routineSetting.$inferSelect,
) {
  const { db } = source;
  const { botId, routineId, groupId } = row;
  if (!groupId) return;
  const read = await runRoutineAction(source, botId, { op: "runs", routineId, limit: RUNS });
  if (read.op !== "runs") return;
  const fresh = read.value
    .map(toRun)
    .flatMap((run) => (run.endedAt === null ? [] : [{ ...run, endedAt: run.endedAt }]))
    .filter(({ endedAt }) => endedAt > (row.groupSeenAt?.getTime() ?? 0))
    .toSorted((a, b) => a.endedAt - b.endedAt);
  if (fresh.length === 0) return;
  const found = await runRoutineAction(source, botId, { op: "get", routineId });
  if (found.op !== "get") return;
  const name = hermesRoutines.routineName(found.value.job);
  for (const run of fresh) {
    const seen = { groupSeenAt: new Date(run.endedAt) };
    const mine = and(
      eq(routineSetting.botId, botId),
      eq(routineSetting.routineId, routineId),
      // Another group may have been picked meanwhile.
      eq(routineSetting.groupId, groupId),
    );
    // A quiet run has nothing to say, and a failure is for whoever set the routine.
    if (!run.output || (run.outcome !== "ok" && run.outcome !== "undelivered")) {
      await db.update(routineSetting).set(seen).where(mine);
      continue;
    }
    let miss = await groupMissOf(db, { botId, routineId, groupId });
    if (!miss) {
      const said = { room: groupId, routine: routineId, run: run.id, name, text: run.output };
      if (!(await groups.postRoutineResult(hub, said))) miss = "gone";
    }
    await db
      .update(routineSetting)
      // A result kept in the list alone would reach nobody now, so it shows in the Bot's chat.
      .set({ ...seen, groupMiss: miss, ...(miss ? { result: "card" as const } : {}) })
      .where(mine);
  }
}

/** The look for finished runs whose results go to a group, at most once a minute. */
export function followGroupPosts(source: CompanySource, log: (line: string) => void) {
  let next = 0;
  return async (now = Date.now()) => {
    if (now < next) return;
    next = now + LOOK_EVERY_MS;
    const rows = await source.db
      .select()
      .from(routineSetting)
      .where(isNotNull(routineSetting.groupId));
    // A result starts the Bots it mentions, so it waits while all work is paused.
    if (rows.length === 0 || (await budgetDesk(source).isPaused())) return;
    const hub = await source.hermes();
    for (const row of rows)
      await postResults(source, hub, row).catch((error: unknown) =>
        log(`company: the routine ${row.routineId} did not reach its group (${String(error)})`),
      );
  };
}
