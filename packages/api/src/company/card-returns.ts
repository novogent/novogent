import { cardVerdict, type RestartedCard } from "@novogent/db/schema/checks";
import { eq } from "drizzle-orm";

import type { Asker } from "../access/authority";
import { seesCard } from "../access/filters";
import type { CallerActor } from "../index";
import type { CardView, Restarts } from "../schemas/board";
import { activeBinding } from "./bindings";
import { CardRefused, stepBefore } from "./board";
import { addVerdict, lastVerdict, verdictsOf } from "./checks";
import {
  boardValue,
  boundBy,
  companyCard,
  handTo,
  nativeCard,
  onBoard,
  refreshed,
  registerCard,
  update as updateCard,
  withCompanyCard,
  type Reader,
} from "./company-board";
import { countSends } from "./earlier-sends";
import type { CompanySource } from "./installations";

// Finished work sent back (ADR-024). Hermes reopens the card and, with it, every later card that is
// next, running, in review or done. It names those only in their own history afterwards, so the
// server reads them first, for the person to see and for the way back.

type Home = Parameters<Parameters<typeof withCompanyCard>[2]>[0];

/** Where Hermes takes a later card from when one it waits for is reopened. */
const RESTARTS: ReadonlySet<string> = new Set(["ready", "review", "running", "done"]);

/** Hermes's own ids of the cards after `native`, each after every card it waits for. */
async function laterIds(source: CompanySource, home: Home, native: string): Promise<string[]> {
  const children = new Map<string, readonly string[]>();
  let wave = [native];
  while (wave.length > 0) {
    const read = await Promise.all(
      wave.map(async (id) => {
        const { id: card } = await registerCard(source, home, id);
        return [id, (await nativeCard(source, card)).detail.links.children] as const;
      }),
    );
    for (const [id, next] of read) children.set(id, next);
    wave = [...new Set(read.flatMap(([, next]) => next))].filter((id) => !children.has(id));
  }
  const ordered: string[] = [];
  const placed = new Set<string>();
  const place = (id: string) => {
    if (placed.has(id)) return;
    placed.add(id);
    for (const child of children.get(id) ?? []) place(child);
    ordered.unshift(id);
  };
  place(native);
  return ordered.slice(1);
}

/** The later cards that start over when this one is sent back, in the order they depend on it. */
async function restarting(source: CompanySource, home: Home, native: string): Promise<CardView[]> {
  const ids = await laterIds(source, home, native);
  const cards = await Promise.all(
    ids.map(async (id) => companyCard(source, (await registerCard(source, home, id)).id)),
  );
  return cards.filter(({ status }) => RESTARTS.has(status));
}

/** What sending a finished card back would start over, as far as the caller may see it. */
export async function restartsOf(source: Reader, id: string): Promise<Restarts> {
  const { home, detail } = await nativeCard(source, id);
  const cards = await restarting(source, home, detail.task.id);
  const seen = cards.filter((card) => seesCard(source.access, card));
  return {
    cards: seen.map(({ id: card, title, status }) => ({ id: card, title, status })),
    hidden: cards.length - seen.length,
    sends: await countSends(source.db, { kind: "card", id }),
  };
}

/**
 * Sends finished work back to the Bot that did it, with what is wrong as a comment it reads first.
 * Every later card starts over with it.
 */
export function sendBack(
  source: CompanySource,
  { id, reason }: { id: string; reason: string },
  { actor, name, asker }: { actor: CallerActor; name: string; asker: Asker },
): Promise<CardView> {
  return withCompanyCard(source, id, async (home, native) => {
    const before = await companyCard(source, id);
    if (before.status !== "done") throw new CardRefused(id);
    // A list that cannot be read holds nothing up: the person was told so before sending.
    const later = await restarting(source, home, native).catch(() => null);
    await handTo(source, home, { id, cardId: native }, asker);
    if (before.maker) {
      // A Bot that left cannot take its work back, so the card goes to nobody until it is given out.
      const maker = await activeBinding(source.db, before.maker).then(
        () => before.maker,
        () => undefined,
      );
      await updateCard(source, home, native, { assign: !!maker }, maker);
    }
    const said = await onBoard(source, home, {
      op: "comment",
      id: native,
      body: reason,
      author: name,
    });
    if (said.op === "comment") boardValue(said.outcome);
    await updateCard(source, home, native, { status: "ready" });
    await addVerdict(source.db, {
      cardId: id,
      makerBotId: before.maker ?? before.botId,
      byKind: actor.kind,
      byId: actor.id,
      round: 0,
      passed: false,
      lines: [],
      restarted:
        later?.map(({ id: card, status }): RestartedCard => ({ id: card, status })) ?? null,
    });
    return refreshed(source, id, home, true);
  });
}

/** Puts a card back to done with the result it had. Hermes ends the run of a Bot already on it. */
async function finishAgain(
  source: CompanySource,
  home: Home,
  card: CardView,
  name: string,
): Promise<void> {
  const { task } = (await nativeCard(source, card.id)).detail;
  const step = stepBefore(card.status, "done");
  if (step) await updateCard(source, home, task.id, { status: step });
  await updateCard(source, home, task.id, {
    status: "done",
    result: card.result,
    summary: `Put back to done on the board by ${name}.`,
  });
}

/**
 * Finishes again the cards that started over with the one they wait for, in the order they wait for
 * each other: Hermes finishes no card before the ones it waits for. Answers how many went on.
 */
async function finishLater(
  source: CompanySource,
  home: Home,
  ids: readonly string[],
  name: string,
): Promise<number> {
  let left = 0;
  for (const id of ids)
    try {
      const card = await companyCard(source, id);
      if (card.status === "done") continue;
      if (card.status !== "todo" && card.status !== "ready") throw new CardRefused(id);
      await finishAgain(source, home, card, name);
    } catch {
      left += 1;
    }
  return left;
}

/**
 * Brings a finished card back from the archive as it was. Hermes only reopens a card, and every
 * later one that is done or under way starts over with it: the finished ones are finished again, and
 * while a Bot works on or checks one the card stays put away, because its run would be stopped.
 */
export function bringBack(
  source: CompanySource,
  id: string,
  name: string,
): Promise<{ card: CardView; left: number }> {
  return withCompanyCard(source, id, async (home, native) => {
    const now = await companyCard(source, id);
    if (now.status !== "archived") throw new CardRefused(id);
    const later = await restarting(source, home, native);
    if (later.some(({ status }) => status === "running" || status === "review"))
      throw new CardRefused(id);
    await finishAgain(source, home, now, name);
    const done = later.filter(({ status }) => status === "done").map((card) => card.id);
    const left = await finishLater(source, home, done, name);
    return { card: await refreshed(source, id, home, true), left };
  });
}

/**
 * Takes a return back: the card and the later ones that were done stand as done again, with the
 * results they had. Work that was stopped stays stopped. `left` counts the cards that went on; null
 * when the later cards could not be read at the time, so nobody knows which started over.
 */
export function undoSendBack(
  source: CompanySource,
  id: string,
  name: string,
  /** The Bots behind the call; none for a person's own. */
  bots: readonly string[] = [],
): Promise<{ card: CardView; left: number | null }> {
  return withCompanyCard(source, id, async (home) => {
    const last = lastVerdict(await verdictsOf(source.db, id));
    const now = await companyCard(source, id);
    if (!last || last.round !== 0 || now.status === "done" || now.status === "archived")
      throw new CardRefused(id);
    // Work sent back is judged again by its check, not by the Bot that did it.
    if (now.check && (await boundBy(source, now, bots))) throw new CardRefused(id);
    await finishAgain(source, home, now, name);
    await source.db
      .update(cardVerdict)
      .set({ undoneAt: new Date() })
      .where(eq(cardVerdict.id, last.id));
    if (!last.restarted) return { card: await companyCard(source, id), left: null };
    const done = last.restarted.filter(({ status }) => status === "done").map((card) => card.id);
    const left = await finishLater(source, home, done, name);
    return { card: await companyCard(source, id), left };
  });
}
