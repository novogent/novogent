import { personalLook } from "@novogent/db/schema/routine-help";
import { workUsage } from "@novogent/db/schema/work-usage";
import type { teammates } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { inArray } from "drizzle-orm";

import type { Access } from "../access/access";
import { seesCard } from "../access/filters";
import type { BetweenBots, BotTalk } from "../schemas/between-bots";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import { runTeammateAction } from "./ability-dispatch";
import { teammateCalls } from "./actions";
import { CardGone } from "./board";
import { cardFor, companyCard } from "./company-board";
import { ownSessions } from "./conversations";
import { directoryParts, type CompanySource } from "./installations";
import { cardSessions } from "./work-cost";
import { refreshWorkUsage } from "./work-usage";

// What Bots asked each other, read from the asking Bot's session in Hermes each time and kept
// nowhere else. The record of a Bot's calls and of its card runs says only where to look (ADR-024).

type Reader = CompanySource & { access: Access };
type Card = BotTalk["card"];
/** A question by its call, or every question of a session when `call` is null. */
interface Place {
  botId: string;
  session: string;
  call: string | null;
  card: Card;
}

const PAGE = 20;
/** Calls read at once, and how often again while the reader may see too few of them. */
const CALLS_AT_ONCE = 40;
const ROUNDS_MAX = 5;
/** Longer than the tool waits for an answer, so a question still open then was cut off. */
const OPEN_MS = 10 * 60_000;
/** The route reads this many sessions, and a card's newest ones say how it stands. */
const SESSIONS_MAX = 100;

type Parts = Awaited<ReturnType<typeof directoryParts>>;
type Named = BotTalk["to"][number];

/** The Bots a question was put to, by the name the asking Bot wrote on its own computer. */
function askedBots(parts: Parts, botId: string, to: string): Named[] {
  const home = parts.find(({ bots }) => bots.some(({ id }) => id === botId))?.bots ?? [];
  const all = parts.flatMap(({ bots }) => bots);
  return to
    .split(",")
    .map((each) => each.trim().replace(/^@/, ""))
    .filter(Boolean)
    .map((written) => {
      const wanted = written.toLowerCase();
      const profile = wanted === "hermes" ? "default" : wanted;
      const named = all.filter(({ name }) => name.toLowerCase() === wanted);
      const bot = COMPANY_BOT_ID.test(wanted)
        ? all.find(({ id }) => id === wanted)
        : (home.find(({ profileName }) => profileName === profile) ??
          (named.length === 1 ? named[0] : undefined));
      return bot ? { botId: bot.id, name: bot.name } : { botId: null, name: written };
    });
}

/** A Bot the reader may not know of hides the question; one that is gone is named to an owner alone. */
const seesAsked = (access: Access, to: readonly Named[]): boolean =>
  to.length > 0 && to.every(({ botId }) => (botId === null ? access.owner : access.sees(botId)));

function stateOf({ state, at }: teammates.Asked, now: number): BotTalk["state"] {
  if (state !== "open") return state;
  return now - at < OPEN_MS ? "waiting" : "failed";
}

/** The words of the questions at `places`, newest first, without those the reader may not see. */
async function wordsAt(
  source: Reader,
  places: readonly Place[],
  now: number,
): Promise<Pick<BetweenBots, "talks" | "unread">> {
  const { access } = source;
  if (places.length === 0) return { talks: [], unread: [] };
  const byBot = new Map<string, Place[]>();
  for (const place of places) byBot.set(place.botId, [...(byBot.get(place.botId) ?? []), place]);
  const parts = await directoryParts(source);
  const unread: string[] = [];
  const read = await Promise.all(
    [...byBot].map(async ([botId, of]): Promise<BotTalk[]> => {
      const sessions = new Map<string, string[] | null>();
      for (const { session, call } of of)
        sessions.set(session, call === null ? null : [...(sessions.get(session) ?? []), call]);
      const reply = await runTeammateAction(source, botId, {
        op: "asked",
        sessions: [...sessions].map(([id, calls]) => ({ id, calls })),
      }).catch(() => null);
      if (reply?.op !== "asked") {
        unread.push(botId);
        return [];
      }
      return reply.asked.flatMap((asked) => {
        const place = of.find(
          ({ session, call }) =>
            session === asked.session && (call === null || call === asked.call),
        );
        const to = askedBots(parts, botId, asked.to);
        if (!place || !seesAsked(access, to)) return [];
        const { message, reply: words, at } = asked;
        const state = stateOf(asked, now);
        // Hermes keeps one call id for each question of a session, not across Bots.
        return [
          {
            id: `${botId}:${asked.call}`,
            botId,
            to,
            message,
            state,
            reply: words,
            at,
            card: place.card,
          },
        ];
      });
    }),
  );
  return { talks: read.flat().sort((a, b) => b.at - a.at), unread };
}

/** The questions asked while Bots worked on one card, for whoever may open it. */
async function talksOfCard(source: Reader, id: string, now: number): Promise<BetweenBots> {
  const { access } = source;
  const card = await cardFor(source, id).catch((error: unknown) => {
    throw error instanceof CardGone ? new ORPCError("NOT_FOUND") : error;
  });
  // A run can start and end within the usual age of a reading, and nothing asks again after its end.
  await refreshWorkUsage(source, card.botId ?? undefined, { fresh: 1000 });
  const places = [...(await cardSessions(source, id))].flatMap(([botId, sessions]) =>
    access.sees(botId)
      ? sessions
          .slice(0, SESSIONS_MAX)
          .map((session) => ({ botId, session, call: null, card: { id, title: card.title } }))
      : [],
  );
  return { ...(await wordsAt(source, places, now)), next: null };
}

type Call = Awaited<ReturnType<typeof teammateCalls>>["rows"][number];

/**
 * Whether a run was another person's look, whose words come from their mail. A run the record does
 * not name yet counts as one while its Bot has such a look.
 */
async function othersLooksAmong(
  source: Reader,
  rows: readonly Call[],
): Promise<(row: Call) => boolean> {
  const { access, db } = source;
  const looks = (await db.select().from(personalLook)).filter(
    ({ userId }) => userId !== access.person?.id,
  );
  const sessions = rows.flatMap(({ botId, session, card }) =>
    session && !card && looks.some((look) => look.botId === botId) ? [session] : [],
  );
  if (sessions.length === 0) return () => false;
  await refreshWorkUsage(source);
  const runs = await db.select().from(workUsage).where(inArray(workUsage.sessionId, sessions));
  return ({ botId, session }) => {
    const run = runs.find((each) => each.botId === botId && each.sessionId === session);
    return looks.some(
      (look) => look.botId === botId && (run === undefined || run.workId === look.routineId),
    );
  };
}

/** Which calls the reader may see: a card's by the card, a routine's by its Bot, a chat's own. */
function placesFor(source: Reader) {
  const { access } = source;
  const cards = new Map<string, Promise<Card>>();
  const cardOf = (id: string) => {
    const known =
      cards.get(id) ??
      companyCard(source, id).then(
        (card) => (seesCard(access, card) ? { id, title: card.title } : null),
        () => null,
      );
    cards.set(id, known);
    return known;
  };
  return async (rows: readonly Call[]): Promise<Place[]> => {
    const ofLook = await othersLooksAmong(source, rows);
    const chats = new Map<string, Set<string>>();
    for (const { botId, session, unattended } of rows)
      if (session && !unattended && access.person && access.may(botId, "message"))
        chats.set(botId, (chats.get(botId) ?? new Set()).add(session));
    const own = new Map<string, ReadonlySet<string>>();
    for (const [botId, sessions] of chats)
      if (access.person)
        own.set(botId, await ownSessions(source, botId, access.person.id, sessions));
    const places = await Promise.all(
      rows.map(async (row) => {
        const { botId, session, call, card: cardId, unattended } = row;
        if (!session || !call) return [];
        const place = { botId, session, call };
        if (cardId) {
          const card = await cardOf(cardId);
          return card ? [{ ...place, card }] : [];
        }
        const mine = unattended
          ? access.may(botId, "assign") && !ofLook(row)
          : own.get(botId)?.has(session);
        return mine ? [{ ...place, card: null }] : [];
      }),
    );
    return places.flat();
  };
}

/** What Bots asked each other in the last days, as far as the reader may see it, a page at a time. */
async function talksOfCompany(
  source: Reader,
  cursor: string | undefined,
  now: number,
): Promise<BetweenBots> {
  const bots = [...source.access.bots("see")];
  const allowed = placesFor(source);
  const places: Place[] = [];
  let next = cursor ?? null;
  for (let round = 0; round < ROUNDS_MAX; round += 1) {
    const page = await teammateCalls(
      source.db,
      { bots, limit: CALLS_AT_ONCE, ...(next ? { cursor: next } : {}) },
      now,
    );
    places.push(...(await allowed(page.rows)));
    next = page.next;
    if (!next || places.length >= PAGE) break;
  }
  return { ...(await wordsAt(source, places, now)), next };
}

export const betweenBots = (
  source: Reader,
  { cardId, cursor }: { cardId?: string | undefined; cursor?: string | undefined },
  now = Date.now(),
): Promise<BetweenBots> =>
  cardId ? talksOfCard(source, cardId, now) : talksOfCompany(source, cursor, now);
