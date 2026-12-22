import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import { grantEarlierAccounts } from "@novogent/auth/bot-access";
import { solePerson } from "@novogent/auth/conversations";
import type { Database } from "@novogent/db";
import { operatingPolicy } from "@novogent/db/schema/company";
import { botBinding } from "@novogent/db/schema/installations";
import { profileFolder } from "@novogent/hermes/install";
import { isNull } from "drizzle-orm";
import { z } from "zod";

import { recordNewAuthority, type Work } from "../access/authority";
import { REVIEW_PROMPT } from "../memory/review";
import { reviewOf } from "./reports";

// A company of the single-home builds kept nobody's name on a Bot, a routine or a card: every
// account used them all (ADR-029). The update that brings its records in settles both here, once,
// on its private copy and before any server opens it.

const cronSchema = z.object({
  jobs: z.array(z.object({ id: z.string().min(1), prompt: z.string().nullish() })),
});

/** The Bot's routines a person set, without Novogent's own reviews, which nobody is on record for. */
function routinesOf(root: string, profile: string): string[] {
  const file = join(profileFolder({ home: root }, profile), "cron", "jobs.json");
  if (!existsSync(file)) return [];
  return cronSchema
    .parse(JSON.parse(readFileSync(file, "utf8")))
    .jobs.filter((job) => job.prompt !== REVIEW_PROMPT && reviewOf(job) === null)
    .map(({ id }) => id);
}

/** Cards that can still start work. A card's ID on the company's own computer is Hermes's. */
function openCards(root: string): string[] {
  const file = join(root, "kanban.db");
  if (!existsSync(file)) return [];
  const board = new DatabaseSync(file, { readOnly: true });
  try {
    return board
      .prepare("SELECT id FROM tasks WHERE status NOT IN ('done', 'archived')")
      .all()
      .map(({ id }) => String(id));
  } finally {
    board.close();
  }
}

/** What the person who updates has to know: how many accounts, and how much work has nobody's name. */
export interface Adopted {
  people: number;
  unclaimed: number;
}

/**
 * Settles who may work with which Bot and whose rights the waiting work runs with, in a company just
 * transferred from the Hermes home at `root`. Only the one person who was ever here can have set the
 * routines and cards. With several, nothing says who did, so those keep nobody and only read until
 * somebody saves them again.
 */
export async function adoptCompany(db: Database, root: string): Promise<Adopted> {
  const { owner, people } = await grantEarlierAccounts(db);
  const bots = await db
    .select({ botId: botBinding.botId, profile: botBinding.profile })
    .from(botBinding)
    .where(isNull(botBinding.retiredAt));
  const [policy] = await db.select({ reviewBot: operatingPolicy.reviewBot }).from(operatingPolicy);
  if (owner && policy?.reviewBot)
    await recordNewAuthority(db, { kind: "reviews", botId: policy.reviewBot }, owner);
  const work: Work[] = [
    ...bots.flatMap(({ botId, profile }) =>
      routinesOf(root, profile).map(
        (routineId) => ({ kind: "routine", botId, routineId }) as const,
      ),
    ),
    ...openCards(root).map((cardId) => ({ kind: "card", cardId }) as const),
  ];
  const sole = await solePerson(db);
  if (sole === null) return { people, unclaimed: work.length };
  for (const each of work) await recordNewAuthority(db, each, sole);
  return { people, unclaimed: 0 };
}
