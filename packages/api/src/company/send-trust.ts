import type { Database } from "@novogent/db";
import { decision } from "@novogent/db/schema/company";
import { sendTrustLeft } from "@novogent/db/schema/sends";
import { and, eq, gt, gte, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";

import type { Access } from "../access/access";
import { worksWith } from "../access/filters";
import { FROM_NOW_ON } from "../schemas/company";
import {
  TRUST_LEFT_DAYS,
  type SendCount,
  type SendSuggestion,
  type SendTrust,
} from "../schemas/send-trust";
import { autonomyOf } from "./autonomy";
import { readPolicy } from "./policy";
import { standingSend } from "./standing-permissions";

// What people did with held drafts, counted by Bot and way of sending, and the one change the
// counts speak for (ADR-024). Nothing here changes what a Bot may send: an owner's yes is a
// permission like any other, recorded as a decision and ended the same way.

const DAY_MS = 86_400_000;
/** How far back a draft counts. */
const WINDOW_MS = 90 * DAY_MS;
/** What a suggestion to let a Bot send alone needs: this many drafts, over this long, this good. */
const ALLOW = { decided: 20, days: 14, share: 0.95 };
/** What a suggestion to hold a way again needs, of the drafts that still waited since. */
const HOLD = { decided: 10, share: 0.8 };

type Outcome = "unchanged" | "changed" | "cancelled" | "waiting";
interface Draft {
  botId: string;
  way: string;
  outcome: Outcome;
  /** A permission from now on would have let it out: it came from work somebody here stands behind. */
  covered: boolean;
  at: number;
}

const waysSchema = z.array(z.string());
const field = (path: string) => sql<unknown>`json_extract(${decision.data}, ${path})`;

function outcomeOf(row: { status: string; choice: string | null; note: string | null }): Outcome {
  if (row.status === "pending") return "waiting";
  if (row.choice === "send" || row.choice === FROM_NOW_ON) return "unchanged";
  return row.note ? "changed" : "cancelled";
}

/** Every draft people decided or still have to, once for each way of sending it holds. */
async function draftsOf(db: Database, now: number): Promise<Draft[]> {
  const rows = await db
    .select({
      botId: decision.botId,
      status: decision.status,
      choice: decision.choice,
      note: decision.note,
      at: decision.settledAt,
      createdAt: decision.createdAt,
      ways: field("$.ways"),
      covered: field("$.covered"),
    })
    .from(decision)
    .where(
      and(
        eq(decision.kind, "draft"),
        or(
          eq(decision.status, "pending"),
          and(
            gte(decision.settledAt, new Date(now - WINDOW_MS)),
            // A person decided it, by hand or through a Bot; a send nobody was asked about is none.
            or(eq(decision.settledByKind, "person"), sql`${field("$.settledFor")} is not null`),
          ),
        ),
        // The copies of one message are one decision, and an owner's yes to a suggestion is no draft.
        sql`${field("$.copyOf")} is null`,
        sql`${field("$.suggested")} is null`,
      ),
    );
  return rows.flatMap((row) => {
    const ways =
      typeof row.ways === "string" ? waysSchema.safeParse(JSON.parse(row.ways)).data : undefined;
    const { botId } = row;
    if (!botId) return [];
    return (ways ?? []).map((way) => ({
      botId,
      way,
      outcome: outcomeOf(row),
      covered: row.covered === 1,
      at: (row.at ?? row.createdAt).getTime(),
    }));
  });
}

/** When the Bot's latest permission for a way was taken back; what went before counts no more. */
async function takenBackAt(db: Database, botId: string, way: string): Promise<number> {
  const given = await db
    .select({ id: decision.id, ways: field("$.ways") })
    .from(decision)
    .where(
      and(eq(decision.botId, botId), eq(decision.kind, "draft"), eq(decision.choice, FROM_NOW_ON)),
    );
  const ids = given.flatMap(({ id, ways }) =>
    typeof ways === "string" && (waysSchema.safeParse(JSON.parse(ways)).data ?? []).includes(way)
      ? [id]
      : [],
  );
  if (ids.length === 0) return 0;
  const [last] = await db
    .select({ at: sql<number | null>`max(${decision.createdAt})` })
    .from(decision)
    .where(and(eq(decision.botId, botId), inArray(decision.reverses, ids)));
  return last?.at ?? 0;
}

const tally = (drafts: readonly Draft[]) => {
  const decided = drafts.filter(({ outcome }) => outcome !== "waiting");
  return {
    of: decided.length,
    unchanged: decided.filter(({ outcome }) => outcome === "unchanged").length,
    since: Math.min(...decided.map(({ at }) => at)),
  };
};

async function suggestionFor(
  db: Database,
  drafts: readonly Draft[],
  now: number,
): Promise<SendSuggestion | null> {
  const [first] = drafts;
  if (!first) return null;
  const { botId, way } = first;
  const under = await standingSend(db, botId, [way]);
  if (under !== null) {
    const [given] = await db
      .select({ at: decision.settledAt })
      .from(decision)
      .where(eq(decision.id, under));
    const from = given?.at?.getTime() ?? now;
    const { of, unchanged } = tally(drafts.filter(({ at }) => at > from));
    return of >= HOLD.decided && unchanged / of < HOLD.share
      ? { kind: "hold", botId, way, unchanged, of }
      : null;
  }
  const from = await takenBackAt(db, botId, way);
  const { of, unchanged, since } = tally(drafts.filter((each) => each.covered && each.at > from));
  return of >= ALLOW.decided && now - since >= ALLOW.days * DAY_MS && unchanged / of >= ALLOW.share
    ? { kind: "allow", botId, way, unchanged, of }
    : null;
}

/** The counts of every Bot the owner here works with, and the changes they speak for. */
export async function readSendTrust(
  db: Database,
  access: Access,
  now = Date.now(),
): Promise<SendTrust> {
  const groups = new Map<string, Draft[]>();
  for (const draft of await draftsOf(db, now)) {
    if (!worksWith(access, draft.botId)) continue;
    const key = JSON.stringify([draft.botId, draft.way]);
    groups.set(key, [...(groups.get(key) ?? []), draft]);
  }
  const counts: SendCount[] = [];
  const suggestions: SendSuggestion[] = [];
  const holding = (await readPolicy(db)).policy.holdSends;
  const left = await db
    .select()
    .from(sendTrustLeft)
    .where(gt(sendTrustLeft.until, new Date(now)));
  for (const drafts of groups.values()) {
    const [first] = drafts;
    if (!first) continue;
    const { botId, way } = first;
    const count = (outcome: Outcome) => drafts.filter((each) => each.outcome === outcome).length;
    counts.push({
      botId,
      way,
      unchanged: count("unchanged"),
      changed: count("changed"),
      cancelled: count("cancelled"),
      waiting: count("waiting"),
    });
    // Whoever may not manage the Bot cannot give it a permission that would hold.
    if (!access.may(botId, "manage")) continue;
    if (left.some((each) => each.botId === botId && each.way === way)) continue;
    const suggestion = await suggestionFor(db, drafts, now);
    // Where nothing is held, there is nothing to let go.
    if (suggestion?.kind === "allow" && !holding && (await autonomyOf(db, botId)) !== "guided")
      continue;
    if (suggestion) suggestions.push(suggestion);
  }
  const decided = (each: SendCount) => each.unchanged + each.changed + each.cancelled;
  return { counts: counts.toSorted((a, b) => decided(b) - decided(a)), suggestions };
}

/** Keeps the suggestions for a Bot's way of sending away for the stated time. */
export async function leaveSendTrust(
  db: Database,
  { botId, way }: Pick<SendSuggestion, "botId" | "way">,
  now = Date.now(),
): Promise<void> {
  const until = new Date(now + TRUST_LEFT_DAYS * DAY_MS);
  await db
    .insert(sendTrustLeft)
    .values({ botId, way, until })
    .onConflictDoUpdate({ target: [sendTrustLeft.botId, sendTrustLeft.way], set: { until } });
}
