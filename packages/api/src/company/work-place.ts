import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import { workPlace } from "@novogent/db/schema/company";
import type { HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";

import type { WorkPlace, WorkPlaceStops, WorkPlaceValue } from "../schemas/work-place";
import { activeBinding } from "./bindings";
import { holdsPromptFiles, writePromptFile } from "./files";

// Where Bots may work (ADR-031). The server refuses what it decides itself: another place for
// commands, a paired computer, a new pairing. Novogent's Hermes plugin reads the rule from
// `work-place.json` and refuses the calls Hermes makes (hermes-plugin/work_place.py).

type Reader = Pick<Database, "select">;

const ID = "company";
/** The rule's subject in the change log. */
export const WORK_PLACE = "workPlace";

const isOwn = (value: WorkPlaceValue) => value === "one";
/** The places for commands on the workspace's own computer; Hermes's plugin checks a container's. */
const OWN_PLACES: ReadonlySet<string> = new Set(["local", "docker"]);

export async function readWorkPlace(db: Reader): Promise<WorkPlace> {
  const [row] = await db
    .select({ rule: workPlace, by: user.name })
    .from(workPlace)
    .leftJoin(user, eq(user.id, workPlace.updatedBy))
    .where(eq(workPlace.id, ID))
    .limit(1);
  return {
    value: row?.rule.value ?? "people",
    updatedAt: row?.rule.updatedAt.getTime() ?? null,
    updatedBy: row?.by ?? null,
  };
}

/** Whether Bots work only on their own computer. */
export async function onlyOwnComputer(db: Reader): Promise<boolean> {
  return isOwn((await readWorkPlace(db)).value);
}

/** The file Novogent's Hermes plugin reads the rule from. */
export const workPlaceFile = (value: WorkPlaceValue): string => `${JSON.stringify({ value })}\n`;

const refusal = (message: string) =>
  new ORPCError("OWN_COMPUTER_ONLY", { status: 409, message: `${message} ${OWNERS_RULE}` });
const OWNERS_RULE =
  "This workspace's rule is that Bots work only on their own computer, and only an owner changes it, on the operating policy page.";

/** Refuses a place for commands that is not on the workspace's own computer while the rule stands. */
export async function requireOwnPlace(db: Reader, place: string): Promise<void> {
  if (!OWN_PLACES.has(place) && (await onlyOwnComputer(db)))
    throw refusal("Commands can't run there.");
}

/** Refuses another computer in the workspace while the rule stands. */
export async function requireNoOtherComputer(db: Reader): Promise<void> {
  if (await onlyOwnComputer(db)) throw refusal("Another computer can't join.");
}

/** Refuses work for a Bot on a paired computer while the rule stands. */
export async function requireOwnComputer(db: Reader, botId: string): Promise<void> {
  if (!(await onlyOwnComputer(db))) return;
  if (!(await activeBinding(db, botId)).primary)
    throw refusal("This Bot is on another computer and takes no work.");
}

/** The Hermes of the workspace's own computer could not be given the rule, so it was not changed. */
export class RuleNotDelivered extends Error {
  override name = "RuleNotDelivered";
}

/** `writePromptFile` skips a Hermes another server holds; the rule may not be skipped in silence. */
async function deliver(hub: HermesHub, value: WorkPlaceValue) {
  if (!holdsPromptFiles(hub)) throw new RuleNotDelivered("Another server holds this Hermes.");
  await writePromptFile(hub, "work-place.json", workPlaceFile(value));
}

async function store(
  db: Database,
  actor: Actor,
  value: WorkPlaceValue,
  { shown, undoes }: { shown?: WorkPlaceStops; undoes: string | null },
): Promise<void> {
  await db.transaction(
    async (tx) => {
      const { value: before } = await readWorkPlace(tx);
      if (before === value) return;
      const at = await entryMoment(tx);
      const row = { value, updatedAt: at, updatedBy: actor.kind === "person" ? actor.id : null };
      await tx
        .insert(workPlace)
        .values({ id: ID, ...row })
        .onConflictDoUpdate({ target: workPlace.id, set: row });
      await recordChange(tx, {
        actor,
        at,
        subject: WORK_PLACE,
        subjectId: ID,
        before: { value: before },
        after: { value, ...(shown ? { shown } : {}) },
        undoes,
      });
    },
    { behavior: "immediate" },
  );
}

/**
 * Turns the rule on. Hermes gets it first, so nobody reads "on" while its plugin has no rule to
 * keep; when the record cannot be written, Hermes gets the earlier rule back.
 */
export async function turnOnWorkPlace(
  { db, hermes }: { db: Database; hermes: () => Promise<HermesHub> },
  actor: Actor,
  shown: WorkPlaceStops,
): Promise<void> {
  const hub = await hermes().catch((cause: unknown) => {
    throw new RuleNotDelivered("Hermes does not answer.", { cause });
  });
  const { value: before } = await readWorkPlace(db);
  await deliver(hub, "one");
  try {
    await store(db, actor, "one", { shown, undoes: null });
  } catch (error) {
    await deliver(hub, before);
    throw error;
  }
}

/**
 * Turns the rule off, which starts and moves nothing. Until Hermes has it the plugin goes on
 * refusing; `false` says so, and the server writes the file again when it next takes the channel.
 */
export async function turnOffWorkPlace(
  { db, hermes }: { db: Database; hermes: () => Promise<HermesHub> },
  actor: Actor,
  undoes: string | null = null,
): Promise<boolean> {
  await store(db, actor, "people", { undoes });
  return hermes()
    .then((hub) => deliver(hub, "people"))
    .then(
      () => true,
      () => false,
    );
}
