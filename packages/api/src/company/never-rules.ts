import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor } from "@novogent/db/audit";
import { neverRule } from "@novogent/db/schema/never-rules";
import { neverRules, skills } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { count, eq } from "drizzle-orm";

import {
  cleanAddress,
  NEVER_RULES_MAX,
  type NeverExample,
  type NeverRuleValues,
} from "../schemas/never-rules";
import { toolNameOf, toolPrefixOf } from "../waiting/causes";
import { latestEntry, NotUndoable } from "./audit";
import { publishCompany } from "./delivery";
import { holdsPromptFiles, writePromptFile } from "./files";
import type { CompanySource } from "./installations";
import { NEVER_RULE, neverFile, neverValues, readNeverRules } from "./never-file";

// Changes to what Bots never do. Hermes's plugin refuses the calls (hermes-plugin/never.py), so a
// change counts once its file is written on every computer the Bots work on.

export class NeverRulesFull extends Error {
  override name = "NeverRulesFull";
}

/** Writes the rules where the Bots' calls are checked; false when a computer did not take them. */
export function publishNeverRules(source: CompanySource): Promise<boolean> {
  // In turn, so an older reading of the rules never lands last.
  return skills.inTurn("company:never", async () => {
    try {
      const hub = await source.hermes();
      if (!holdsPromptFiles(hub)) return false;
      await writePromptFile(hub, "never.json", neverFile(await readNeverRules(source.db)));
      const applied = await publishCompany(source);
      return applied.written && applied.everyBot;
    } catch {
      return false;
    }
  });
}

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

async function put(
  tx: Tx,
  actor: Actor,
  id: string,
  next: ReturnType<typeof neverValues>,
  undoes: string | null,
): Promise<boolean> {
  const [row] = await tx.select().from(neverRule).where(eq(neverRule.id, id));
  if (!row && !next) return false;
  const at = await entryMoment(tx);
  if (next) await tx.insert(neverRule).values({ id, ...next, createdAt: new Date(next.createdAt) });
  else await tx.delete(neverRule).where(eq(neverRule.id, id));
  await recordChange(tx, {
    actor,
    at,
    subject: NEVER_RULE,
    subjectId: id,
    before: row ? { ...row, createdAt: row.createdAt.getTime() } : null,
    after: next,
    undoes,
  });
  return true;
}

/** Adds a rule; whether it holds everywhere already comes back. A Bot may add one, too. */
export async function addNeverRule(
  source: CompanySource,
  actor: Actor,
  values: NeverRuleValues,
): Promise<boolean> {
  const addresses = [...new Set(values.addresses.flatMap((each) => cleanAddress(each) ?? []))];
  await source.db.transaction(async (tx) => {
    const [stored] = await tx.select({ rules: count() }).from(neverRule);
    if ((stored?.rules ?? 0) >= NEVER_RULES_MAX) throw new NeverRulesFull();
    const id = randomBytes(12).toString("base64url");
    const createdBy = actor.kind === "person" ? actor.id : null;
    await put(tx, actor, id, { ...values, addresses, createdAt: Date.now(), createdBy }, null);
  });
  return publishNeverRules(source);
}

const onlyAPerson = () =>
  new ORPCError("FORBIDDEN", {
    message:
      "Only a person takes away what Bots never do. They do it on the operating policy page, /company/policy.",
  });

/** Takes a rule away; null when there is none of that id. */
export async function removeNeverRule(
  source: CompanySource,
  actor: Actor,
  id: string,
): Promise<boolean | null> {
  if (actor.kind === "bot") throw onlyAPerson();
  const gone = await source.db.transaction((tx) => put(tx, actor, id, null, null));
  return gone ? publishNeverRules(source) : null;
}

/** Undoes that a rule was added or taken away; false when `entry` is another kind of change. */
export async function undoNeverRule(
  source: CompanySource,
  actor: Actor,
  entry: string,
): Promise<boolean> {
  const change = await latestEntry(source.db, entry, NEVER_RULE);
  if (!change) return false;
  const [before, after] = [neverValues(change.before), neverValues(change.after)];
  if (!before && !after) throw new NotUndoable(entry);
  if (actor.kind === "bot" && after) throw onlyAPerson();
  await source.db.transaction((tx) => put(tx, actor, change.subjectId, before, entry));
  await publishNeverRules(source);
  return true;
}

/** Asks the check itself whether it would refuse a call like this one. */
export async function tryNeverRule(source: CompanySource, example: NeverExample) {
  const prefix = example.connection ? toolPrefixOf(example.connection) : "mcp__any__";
  const tool =
    example.what === "send"
      ? `${prefix}send_message`
      : example.what === "remove"
        ? `${prefix}delete`
        : toolNameOf(example.connection ?? "any", example.tool ?? "");
  return neverRules.tryCall(await source.hermes(), {
    bot: example.bot,
    tool,
    args: example.to ? { to: example.to } : {},
  });
}
