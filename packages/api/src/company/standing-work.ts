import { followAccess, readAccess } from "@novogent/auth/bot-access";
import { solePerson } from "@novogent/auth/conversations";
import type { Database } from "@novogent/db";
import { workAuthority } from "@novogent/db/schema/access";
import { boardRoute } from "@novogent/db/schema/goals";
import { and, eq, isNotNull } from "drizzle-orm";

import { accessFor, type Access } from "../access/access";
import { authorityOf, workOfKey } from "../access/authority";
import type { BoardColumn } from "../schemas/board";
import { forgetWaits } from "../waiting/holds";
import { runRoutineAction } from "./ability-dispatch";
import { boardValue, companyBoard, onBoard } from "./company-board";
import { companyHomes, type CompanySource } from "./installations";
import { withdrawing } from "./withdrawn";

// Work that waits or repeats runs with the rights of the person who set it (ADR-029). When that
// person may no longer give the Bot work, Novogent parks the card and pauses the routine, because
// Hermes would go on starting them. Nothing here starts work again: somebody with the right does.

const PARKED =
  "The person this was for may no longer give its Bot work. Move it to Up next to go on.";
const SETTLE_MS = 250;
/** Hermes on another machine can be away; what could not be stopped there is tried again. */
const RETRY_MS = 5 * 60_000;
/**
 * `triage` starts nothing and `blocked` waits for a person, whose answer leaves the card with the one
 * it runs for and is refused while that one may not give its Bot work.
 */
const STARTS: ReadonlySet<BoardColumn> = new Set([
  "todo",
  "scheduled",
  "ready",
  "running",
  "review",
]);

const mayAssign = (access: Access, botId: string) =>
  access.person !== null && access.may(botId, "assign");

/** Stops the cards and routines whose person lost the right to give their Bot work. */
export async function stopWithdrawn(source: CompanySource): Promise<void> {
  const { db } = source;
  const recorded = await db.select().from(workAuthority).where(isNotNull(workAuthority.userId));
  const everyBot = (await readAccess(db, null)).size;
  const people = new Map<string, Access>();
  const cards = new Map<string, Access>();
  const failures: unknown[] = [];
  for (const { work: key, userId } of recorded) {
    const work = workOfKey(key);
    if (!work || !userId) continue;
    const access = people.get(userId) ?? (await accessFor(source, userId));
    people.set(userId, access);
    if (work.kind === "card" && access.bots("assign").size < everyBot)
      cards.set(work.cardId, access);
    if (work.kind !== "routine" || mayAssign(access, work.botId)) continue;
    try {
      const { botId, routineId } = work;
      // One that waits is off already, and the end of its wait would turn it on again.
      await forgetWaits(db, botId, routineId);
      const found = await runRoutineAction(source, botId, { op: "get", routineId });
      if (found.op === "get" && found.value.job.enabled !== false)
        await runRoutineAction(source, botId, { op: "setOn", routineId, on: false });
    } catch (error) {
      failures.push(error);
    }
  }
  if (cards.size > 0) {
    const homes = new Map((await companyHomes(db)).map((home) => [home.id, home]));
    const { columns, offline } = await companyBoard(source);
    if (offline.length > 0) failures.push(new Error("A board could not be read."));
    for (const { cards: listed, status } of columns)
      for (const card of listed) {
        const access = cards.get(card.id);
        if (status === "done" || !access || !card.botId || mayAssign(access, card.botId)) continue;
        try {
          const [route] = await db.select().from(boardRoute).where(eq(boardRoute.id, card.id));
          const home = route && homes.get(route.installationId);
          if (!home) continue;
          const at = { id: route.cardId };
          const ended = await onBoard(source, home, { op: "unfollow", ...at });
          if (ended.op === "unfollow") boardValue(ended.outcome);
          if (!STARTS.has(status)) continue;
          const parked = await onBoard(source, home, { op: "park", ...at, reason: PARKED });
          if (parked.op === "park") boardValue(parked.outcome);
        } catch (error) {
          failures.push(error);
        }
      }
  }
  if (failures.length > 0) throw new AggregateError(failures, "Some withdrawn work still stands.");
}

/**
 * Turns off Hermes's own splitting of unsorted cards once a second person is here: it gives the
 * parts to whichever Bot fits, and asks nobody whether the person may give that Bot work.
 */
async function keepWhole(source: CompanySource): Promise<void> {
  if ((await solePerson(source.db)) !== null) return;
  for (const home of await companyHomes(source.db)) {
    if (!home.target) continue;
    const kept = await onBoard(source, home, { op: "keepWhole" });
    if (kept.op === "keepWhole") boardValue(kept.outcome);
  }
}

/** Follows who may work with which Bot; the returned stop resolves once a running pass has ended. */
export function followStandingWork(
  source: CompanySource,
  log: (line: string) => void,
): () => Promise<void> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let passes: Promise<void> = Promise.resolve();
  let stopped = false;
  let said = "";
  const withdraw = withdrawing(source);
  const pass = async () => {
    const [messages, whole, withdrawn] = [
      await withdraw().catch(String),
      await keepWhole(source).catch(String),
      await stopWithdrawn(source).catch(String),
    ];
    const failed = [messages, whole, withdrawn].filter((error) => error !== undefined).join(" ");
    if (failed && failed !== said) log(`company: withdrawn work is not all stopped (${failed})`);
    said = failed;
    if (failed) after(RETRY_MS);
  };
  const after = (ms: number) => {
    if (stopped) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      passes = passes.then(pass);
    }, ms);
    timer.unref();
  };
  const release = followAccess(source.db, () => after(SETTLE_MS));
  after(SETTLE_MS);
  return async () => {
    stopped = true;
    release();
    if (timer) clearTimeout(timer);
    await passes;
  };
}

/** Whether the card's person may still give its Bot work; a card with nobody on record stands. */
export async function cardStands(
  db: Database,
  at: { installationId: string; cardId: string },
  botId: string,
): Promise<boolean> {
  const [row] = await db
    .select({ id: boardRoute.id })
    .from(boardRoute)
    .where(and(eq(boardRoute.installationId, at.installationId), eq(boardRoute.cardId, at.cardId)));
  const asker = row && (await authorityOf(db, { kind: "card", cardId: row.id }));
  return !asker || mayAssign(await accessFor({ db }, asker, botId), botId);
}
