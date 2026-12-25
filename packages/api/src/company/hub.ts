import { kanban } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import type { Access } from "../access/access";
import { authorityOf, keepingMark } from "../access/authority";
import { seesCard } from "../access/filters";
import type { Person } from "../context";
import type { BlockedCard, HubBoard } from "../schemas/hub";
import { BindingError } from "./bindings";
import { CardGone, CardRefused } from "./board";
import {
  boardRouteSnapshot,
  boardValue,
  companyCard,
  handTo,
  leaveCheck,
  onBoard,
  registerCard,
  withCompanyCard,
} from "./company-board";
import { cardPerson } from "./decisions";
import { directoryOf, historicalOwners } from "./identity";
import { companyHomes, type CompanySource } from "./installations";
import { cardStands } from "./standing-work";

const ms = (seconds: number | null | undefined) =>
  typeof seconds === "number" ? seconds * 1000 : null;

const kindOf = (stuck: kanban.Stuck, value: string | null | undefined): BlockedCard["kind"] => {
  if (stuck !== "asked") return stuck;
  return value === "needs_input" || value === "capability" || value === "transient"
    ? value
    : "other";
};

async function readHome(
  source: CompanySource,
  home: Awaited<ReturnType<typeof companyHomes>>[number],
): Promise<HubBoard> {
  const [asks, active] = await Promise.all([
    onBoard(source, home, { op: "blockedOnPerson" }).catch(() => null),
    onBoard(source, home, { op: "activeWorkers" }).catch(() => null),
  ]);
  const blocked =
    asks?.op === "blockedOnPerson" && "value" in asks.outcome ? asks.outcome.value : null;
  const workers =
    active?.op === "activeWorkers" && "value" in active.outcome ? active.outcome.value : null;
  const names = new Set<string>();
  for (const { card, later } of blocked ?? [])
    for (const { assignee } of [card, ...(later ?? [])]) if (assignee) names.add(assignee);
  for (const worker of workers ?? []) {
    const name = worker.task_assignee ?? worker.profile;
    if (name) names.add(name);
  }
  const owner = await historicalOwners(
    { directory: directoryOf(source.db), installationId: home.id },
    names,
  );
  const assigned = (
    name: string | null | undefined,
    at: number | null | undefined,
    left: string | null,
  ): Pick<BlockedCard, "botId" | "leftBy"> => {
    const botId = name ? (owner(name, ms(at)) ?? null) : null;
    if (botId) return { botId };
    return name ? { botId, leftBy: null } : { botId, ...(left ? { leftBy: left } : {}) };
  };
  const board: HubBoard = {
    blocked: [],
    working: [],
    boardRead: blocked !== null && workers !== null,
  };
  const { hidden, pending, index } = await boardRouteSnapshot(source);
  const reference = async (id: string) => {
    const key = home.id + "/" + id;
    if (hidden.has(key)) return null;
    const route = index.get(key) ?? (await registerCard(source, home, id).catch(() => null));
    if (!route) board.boardRead = false;
    return route;
  };
  for (const { card, stuck, reason, since, later } of blocked ?? []) {
    if (card.idempotency_key && pending.has(card.idempotency_key)) continue;
    const route = await reference(card.id);
    if (!route) continue;
    const waiting: NonNullable<BlockedCard["later"]> = [];
    for (const each of later ?? []) {
      const own = await reference(each.id);
      if (own)
        waiting.push({
          id: own.id,
          title: each.title,
          ...assigned(each.assignee, each.createdAt, own.leftBy),
        });
    }
    board.blocked.push({
      id: route.id,
      title: card.title,
      ...assigned(card.assignee, since, route.leftBy),
      kind: kindOf(stuck, card.block_kind),
      reason,
      since: ms(since),
      ...(waiting.length > 0 ? { later: waiting } : {}),
    });
  }
  for (const worker of workers ?? []) {
    const route = await reference(worker.task_id);
    if (!route) continue;
    board.working.push({
      id: route.id,
      title: worker.task_title ?? "",
      ...assigned(worker.task_assignee ?? worker.profile, worker.started_at, route.leftBy),
      startedAt: ms(worker.started_at),
    });
  }
  return board;
}

/**
 * A missing home or worker feed leaves the remaining cards visible. The question most work waits for
 * comes first, then the newest.
 */
export async function readBoard(source: CompanySource): Promise<HubBoard> {
  const homes = await companyHomes(source.db);
  const parts = await Promise.all(homes.map((home) => readHome(source, home).catch(() => null)));
  return {
    blocked: parts
      .flatMap((part) => part?.blocked ?? [])
      .sort(
        (a, b) =>
          (b.later?.length ?? 0) - (a.later?.length ?? 0) || (b.since ?? 0) - (a.since ?? 0),
      ),
    working: parts.flatMap((part) => part?.working ?? []),
    boardRead: parts.length > 0 && parts.every((part) => part?.boardRead),
  };
}

/**
 * Answers a card waiting on a person: the answer becomes a comment in the person's name, which the
 * card's worker reads when it wakes, and Hermes sends the card back to where it left off. A failed
 * card is tried again with or without words; any other needs them. The card goes on for the person
 * it ran for, so an owner's answer lends it no owner's rights. Answers come one at a time, so the
 * first one counts, and one to a question the card no longer asks (`since`) is refused.
 */
export async function answerCard(
  source: CompanySource & { access: Access },
  input: { id: string; text: string; since?: number | undefined },
  author: Person,
): Promise<{ id: string }> {
  return withCompanyCard(source, input.id, async (home, id) => {
    const view = await companyCard(source, input.id);
    if (!seesCard(source.access, view)) throw new CardGone(input.id);
    const read = await onBoard(source, home, { op: "readCardDetail", id });
    if (read.op !== "readCardDetail") throw new BindingError("mismatch");
    const detail = boardValue(read.outcome);
    if (!detail) throw new CardGone(input.id);
    const card = detail.task;
    if (card.id !== id) throw new BindingError("mismatch");
    const wait = kanban.waitsOnPerson(card, detail.events);
    if (!wait || (input.since !== undefined && ms(wait.since) !== input.since))
      throw new CardRefused(input.id);
    if (!input.text && wait.stuck !== "failed") throw new ORPCError("BAD_REQUEST");
    const { botId } = view;
    // Its own code, because the card still waits: whoever answers moves it on the board to take it over.
    if (botId && !(await cardStands(source.db, { installationId: home.id, cardId: id }, botId)))
      throw new ORPCError("CARD_WITHDRAWN", {
        status: 409,
        message:
          "The person this task is for may no longer give its Bot work. Move it to Up next on the board to take it over.",
      });
    if (input.text) {
      // The worker reads the words as its instructions, so they may narrow whose rights it has.
      const runsFor = (await authorityOf(source.db, { kind: "card", cardId: input.id })) ?? null;
      const next = botId ? await cardPerson(source, botId, runsFor, author.id) : runsFor;
      if (next !== runsFor) {
        const asker = await keepingMark(source.db, { kind: "card", cardId: input.id }, next);
        await handTo(source, home, { id: input.id, cardId: id }, asker);
      }
      const comment = await onBoard(source, home, {
        op: "comment",
        id,
        body: input.text,
        author: author.name,
      });
      if (comment.op !== "comment") throw new BindingError("mismatch");
      boardValue(comment.outcome);
    }
    // Hermes holds a ready card until it forgets what the attempt failed on, and it forgets that
    // only when it releases a parked one.
    if (card.status === "ready") {
      const park = await onBoard(source, home, { op: "schedule", id, reason: "Trying again" });
      if (park.op !== "schedule") throw new BindingError("mismatch");
      boardValue(park.outcome);
    }
    const release = await onBoard(source, home, { op: "makeReady", id });
    if (release.op !== "makeReady") throw new BindingError("mismatch");
    const released = boardValue(release.outcome);
    if (!released) throw new CardGone(input.id);
    if (released.id !== id) throw new BindingError("mismatch");
    if (released.status === "review") await leaveCheck(source, home, input.id, id);
    return { id: input.id };
  });
}
