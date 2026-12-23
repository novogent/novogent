import { readFile } from "node:fs/promises";

import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import { workPlace } from "@novogent/db/schema/company";
import { hermesInstallation } from "@novogent/db/schema/installations";
import { company, skills, type HermesHub } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import {
  workPlaceValueSchema,
  type WorkPlace,
  type WorkPlaceStops,
  type WorkPlaceValue,
} from "../schemas/work-place";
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

/** The workspace's own rule; `standingWorkPlace` adds what its Hermes holds. */
export async function readWorkPlace(db: Reader): Promise<Omit<WorkPlace, "others" | "onHermes">> {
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

const followers = new WeakMap<Database, Set<() => void>>();

/** Hears every change of the rule once it is recorded; returns the stop. */
export function followWorkPlace(db: Database, heard: () => void): () => void {
  const all = followers.get(db) ?? new Set();
  followers.set(db, all);
  all.add(heard);
  return () => void all.delete(heard);
}

/** Whether Bots work only on their own computer. */
export async function onlyOwnComputer(db: Reader): Promise<boolean> {
  return isOwn((await readWorkPlace(db)).value);
}

// Several Novogent installations can use one Hermes, each with a database of its own. The file lists
// every one that has the rule on, and a server adds or removes only itself, so none ends the rule of
// another by starting or by turning its own off.
const RULE_FILE = "work-place.json";
/** Stands for a rule whose installation the file does not say, one that cannot be read included. */
const UNTOLD = "unknown";
const ruleFile = z.object({
  value: workPlaceValueSchema,
  by: z.array(z.string().min(1)).min(1).catch([UNTOLD]),
});

/** The installations whose rule this Hermes holds; the plugin refuses while there is one. */
async function holdersOf(hub: HermesHub): Promise<string[]> {
  let text: string;
  try {
    text = await readFile(company.companyFilePath(hub, RULE_FILE), "utf8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    return [UNTOLD];
  }
  try {
    const { value, by } = ruleFile.parse(JSON.parse(text));
    return isOwn(value) ? by : [];
  } catch {
    return [UNTOLD];
  }
}

const writeHolders = (hub: HermesHub, by: string[]) =>
  writePromptFile(
    hub,
    RULE_FILE,
    `${JSON.stringify(by.length > 0 ? { value: "one", by } : { value: "people" })}\n`,
  );

/** This installation's name in the file; null before the database has met its Hermes. */
async function ownName(db: Reader): Promise<string | null> {
  const [row] = await db
    .select({ id: hermesInstallation.id })
    .from(hermesInstallation)
    .where(and(eq(hermesInstallation.primary, true), isNull(hermesInstallation.revokedAt)))
    .limit(1);
  return row?.id ?? null;
}

/** Whether Hermes has this installation's rule as its database has it. */
const matches = (holders: string[], value: WorkPlaceValue, own: string | null) =>
  isOwn(value) === (own !== null && holders.includes(own));

/** One change of the rule at a time, so that putting it back never crosses an owner's change. */
export const oneChange = <T>(change: () => Promise<T>): Promise<T> =>
  skills.inTurn("company:work-place", change);

/** The workspace's rule, whether Hermes has it, and whether another's holds the same Bots. */
export async function standingWorkPlace({
  db,
  hermes,
}: {
  db: Database;
  hermes: () => Promise<HermesHub>;
}): Promise<WorkPlace> {
  const [rule, own, holders] = await Promise.all([
    readWorkPlace(db),
    ownName(db),
    hermes()
      .then(holdersOf)
      .catch(() => null),
  ]);
  return {
    ...rule,
    onHermes: holders && matches(holders, rule.value, own),
    others: holders?.some((id) => id !== own) ?? false,
  };
}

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
async function deliver(db: Reader, hub: HermesHub, value: WorkPlaceValue) {
  if (!holdsPromptFiles(hub)) throw new RuleNotDelivered("Another server holds this Hermes.");
  const own = await ownName(db);
  if (isOwn(value) && !own) throw new RuleNotDelivered("This Hermes is not known yet.");
  const others = (await holdersOf(hub)).filter((id) => id !== own);
  await writeHolders(hub, isOwn(value) && own ? [...others, own] : others);
  return others.length > 0;
}

/**
 * Gives Hermes the workspace's rule as the database has it, when its server takes the channel. An
 * ended rule that never arrived is taken out; `true` says another installation's still stands.
 */
export const publishWorkPlace = (db: Reader, hub: HermesHub): Promise<boolean> =>
  oneChange(async () => deliver(db, hub, (await readWorkPlace(db)).value));

/**
 * Puts the workspace's rule back into Hermes when the file lost it or was changed by hand; `true`
 * says it did. Only for the server that holds the channel, which only this workspace's owners steer.
 */
export const keepWorkPlace = (db: Reader, hub: HermesHub): Promise<boolean> =>
  oneChange(async () => {
    const [{ value }, own, holders] = await Promise.all([
      readWorkPlace(db),
      ownName(db),
      holdersOf(hub),
    ]);
    if (!holdsPromptFiles(hub) || matches(holders, value, own)) return false;
    await deliver(db, hub, value);
    return true;
  });

async function store(
  db: Database,
  actor: Actor,
  value: WorkPlaceValue,
  {
    shown,
    undoes = null,
    lifted = false,
  }: { shown?: WorkPlaceStops; undoes?: string | null; lifted?: boolean },
): Promise<void> {
  await db.transaction(
    async (tx) => {
      const { value: own } = await readWorkPlace(tx);
      if (own === value && !lifted) return;
      const before = lifted ? "one" : own;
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
        after: { value, ...(shown ? { shown } : {}), ...(lifted ? { others: true } : {}) },
        undoes,
      });
    },
    { behavior: "immediate" },
  );
  for (const heard of followers.get(db) ?? []) heard();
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
  await deliver(db, hub, "one");
  try {
    await store(db, actor, "one", { shown });
  } catch (error) {
    await deliver(db, hub, before);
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
    .then((hub) => deliver(db, hub, "people"))
    .then(
      () => true,
      () => false,
    );
}

/**
 * Ends every rule this Hermes holds, other installations' included. Hermes gives them up first: the
 * file is their only trace here, so a later start could not finish what the record already says.
 */
export async function liftWorkPlace(
  { db, hermes }: { db: Database; hermes: () => Promise<HermesHub> },
  actor: Actor,
): Promise<void> {
  const hub = await hermes().catch((cause: unknown) => {
    throw new RuleNotDelivered("Hermes does not answer.", { cause });
  });
  if (!holdsPromptFiles(hub)) throw new RuleNotDelivered("Another server holds this Hermes.");
  const holders = await holdersOf(hub);
  await writeHolders(hub, []);
  try {
    await store(db, actor, "people", { lifted: holders.length > 0 });
  } catch (error) {
    await writeHolders(hub, holders);
    throw error;
  }
}
